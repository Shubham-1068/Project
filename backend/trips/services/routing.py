import os
from math import atan2, cos, radians, sin
import requests
from shapely.geometry import LineString, Point

from trips.errors import UpstreamError
from trips.services.geometry import cumulative_geometry_miles, point_at_distance


class RoutingProvider:
    def get_routes(
        self,
        origin: dict,
        destination: dict,
        via: tuple[float, float] | None = None,
    ) -> list[dict]:
        raise NotImplementedError

    def geocode(self, query: str) -> list[dict]:
        raise NotImplementedError


class MapboxProvider(RoutingProvider):
    def __init__(self, token: str | None = None):
        self.token = token or os.getenv("MAPBOX_TOKEN")

    def get_routes(
        self,
        origin: dict,
        destination: dict,
        via: tuple[float, float] | None = None,
    ) -> list[dict]:
        if not self.token:
            raise UpstreamError("MAPBOX_TOKEN is not configured.")
        coordinates = [f"{origin['lon']},{origin['lat']}"]
        if via:
            coordinates.append(f"{via[1]},{via[0]}")
        coordinates.append(f"{destination['lon']},{destination['lat']}")
        url = "https://api.mapbox.com/directions/v5/mapbox/driving/" + ";".join(
            coordinates
        )
        params = {
            "alternatives": "false" if via else "true",
            "geometries": "geojson",
            "overview": "full",
            "annotations": "distance,duration",
            "access_token": self.token,
        }
        try:
            response = requests.get(url, params=params, timeout=10)
            response.raise_for_status()
        except requests.RequestException as exc:
            raise UpstreamError("Mapbox routing failed.") from exc
        payload = response.json()
        routes = []
        for route in payload.get("routes", []):
            route_coordinates = route["geometry"]["coordinates"]
            annotations = {"distance": [], "duration": []}
            has_annotations = True
            for leg in route.get("legs", []):
                annotation = leg.get("annotation")
                if not annotation or not all(
                    key in annotation for key in ("distance", "duration")
                ):
                    has_annotations = False
                    break
                annotations["distance"].extend(annotation["distance"])
                annotations["duration"].extend(annotation["duration"])
            if (
                not has_annotations
                or len(annotations["duration"]) != len(route_coordinates) - 1
            ):
                annotations = None
            routes.append(
                {
                    "distance_mi": route["distance"] / 1609.344,
                    "duration_min": route["duration"]
                    * float(os.getenv("DURATION_MULTIPLIER", "1.0"))
                    / 60,
                    "geometry": route_coordinates,
                    "annotations": annotations,
                }
            )
        return routes

    def geocode(self, query: str) -> list[dict]:
        if not self.token:
            raise UpstreamError("MAPBOX_TOKEN is not configured.")
        url = f"https://api.mapbox.com/geocoding/v5/mapbox.places/{requests.utils.quote(query)}.json"
        try:
            response = requests.get(
                url, params={"limit": 5, "access_token": self.token}, timeout=10
            )
            response.raise_for_status()
        except requests.RequestException as exc:
            raise UpstreamError("Mapbox geocoding failed.") from exc
        return [
            {
                "label": feature["place_name"],
                "lat": feature["center"][1],
                "lon": feature["center"][0],
            }
            for feature in response.json().get("features", [])
        ]


def _bearing(start: tuple[float, float], end: tuple[float, float]) -> float:
    lat1, lon1 = map(radians, start)
    lat2, lon2 = map(radians, end)
    return atan2(
        sin(lon2 - lon1) * cos(lat2),
        cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(lon2 - lon1),
    )


def _offset_point(
    lat: float, lon: float, bearing: float, distance_mi: float
) -> tuple[float, float]:
    angular_distance = distance_mi / 3958.7613
    lat1, lon1 = radians(lat), radians(lon)
    lat2 = sin(lat1) * cos(angular_distance) + cos(lat1) * sin(angular_distance) * cos(
        bearing
    )
    lon2 = lon1 + atan2(
        sin(bearing) * sin(angular_distance) * cos(lat1),
        cos(angular_distance) - sin(lat1) * sin(lat2),
    )
    return (lat2 * 180 / 3.141592653589793, lon2 * 180 / 3.141592653589793)


def _candidate_waypoints(route: dict) -> list[tuple[float, float]]:
    coordinates = route["geometry"]
    cumulative, length_mi = cumulative_geometry_miles(coordinates)
    midpoint_mi = length_mi / 2
    midpoint = point_at_distance(coordinates, midpoint_mi, cumulative)
    tangent_before = point_at_distance(coordinates, max(0, midpoint_mi - 1), cumulative)
    tangent_after = point_at_distance(
        coordinates, min(length_mi, midpoint_mi + 1), cumulative
    )
    bearing = _bearing(tangent_before, tangent_after)
    return [
        _offset_point(
            midpoint[0],
            midpoint[1],
            bearing + side * 3.141592653589793 / 2,
            length_mi * fraction,
        )
        for fraction in (0.15, 0.25)
        for side in (-1, 1)
    ]


def _is_duplicate(candidate: dict, accepted: list[dict]) -> bool:
    coordinates = candidate["geometry"]
    cumulative, length_mi = cumulative_geometry_miles(coordinates)
    samples = [
        point_at_distance(coordinates, length_mi * index / 49, cumulative)
        for index in range(50)
    ]
    for route in accepted:
        close_samples = 0
        for lat, lon in samples:
            latitude_scale = 111.32
            longitude_scale = latitude_scale * cos(radians(lat))
            line = LineString(
                [
                    (
                        (route_lon - lon) * longitude_scale,
                        (route_lat - lat) * latitude_scale,
                    )
                    for route_lon, route_lat in route["geometry"]
                ]
            )
            if line.distance(Point(0, 0)) <= 2:
                close_samples += 1
        if close_samples / len(samples) > 0.8:
            return True
    return False


def diversify(
    provider: RoutingProvider,
    routes: list[dict],
    origin: dict,
    destination: dict,
) -> tuple[list[dict], list[str]]:
    accepted = []
    initial_count = len(routes)
    fastest = min(routes, key=lambda route: route["duration_min"])
    fastest_distance = fastest["distance_mi"]
    for route in routes:
        if route["distance_mi"] <= fastest_distance * 1.5 and not _is_duplicate(
            route, accepted
        ):
            accepted.append(route)
    if len(accepted) >= 3:
        return accepted[:3], []
    for waypoint in _candidate_waypoints(fastest):
        if len(accepted) >= 3:
            break
        candidates = provider.get_routes(origin, destination, via=waypoint)
        for candidate in candidates:
            if candidate["distance_mi"] > fastest_distance * 1.5:
                continue
            if _is_duplicate(candidate, accepted):
                continue
            accepted.append(candidate)
            if len(accepted) >= 3:
                break
    warnings = []
    if len(accepted) < 3:
        warnings.append(
            f"Provider returned {len(accepted)} distinct route(s); fewer than 3 routes were available."
        )
    elif len(accepted) > initial_count:
        warnings.append(
            f"Provider returned {initial_count} distinct route(s); {len(accepted) - initial_count} extra route(s) were generated via waypoints."
        )
    return accepted[:3], warnings
