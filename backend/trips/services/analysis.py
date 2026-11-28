from datetime import datetime

from shapely.geometry import LineString

from trips.services.checkpoints import place_checkpoints
from trips.services.risk import classify
from trips.services.segments import attribute_miles, summarize
from trips.services.weather import WeatherClient

LEVEL_NAMES = ("low", "moderate", "high", "severe", "no_travel")


def simplify_geometry(coordinates: list[list[float]]) -> list[list[float]]:
    if len(coordinates) <= 2:
        return coordinates
    line = LineString(coordinates)
    simplified = line.simplify(0.001, preserve_topology=True)
    output = list(simplified.coords)
    if len(output) > 1500:
        step = max(1, len(output) // 1500)
        output = output[::step][:1500]
    return [[round(lon, 6), round(lat, 6)] for lon, lat in output]


def analyze_routes(
    raw_routes: list[dict],
    origin: dict,
    destination: dict,
    departure: datetime,
    load_lb: float,
    interval_mi: int,
) -> tuple[list[dict], list[str]]:
    warnings = []
    location_weather = []
    route_checkpoints = {}
    for route_index, route in enumerate(raw_routes):
        checkpoints, route_warnings = place_checkpoints(route, departure, interval_mi)
        warnings.extend(route_warnings)
        route_checkpoints[route_index] = checkpoints
        location_weather.extend(
            (checkpoint["lat"], checkpoint["lon"]) for checkpoint in checkpoints
        )

    weather = WeatherClient().fetch_locations(location_weather, "cp", 10)
    routes = []
    for route_index, route in enumerate(raw_routes):
        checkpoints = route_checkpoints[route_index]
        final_levels = []
        clamped_count = 0
        enriched = []
        for checkpoint in checkpoints:
            key = (round(checkpoint["lat"], 2), round(checkpoint["lon"], 2))
            hourly = weather[key]
            forecast_hour = checkpoint["forecast_hour_utc"][:13] + ":00"
            times = hourly["time"]
            if forecast_hour not in times:
                index = len(times) - 1
                clamped = True
            else:
                index = times.index(forecast_hour)
                clamped = forecast_hour != times[-1] and index == len(times) - 1
            gust = hourly["wind_gusts_10m"][index]
            rain = hourly["rain"][index] + hourly["showers"][index]
            snow = hourly["snowfall"][index]
            risk = classify(gust, rain, snow, load_lb)
            if clamped:
                clamped_count += 1
            enriched.append(
                {
                    **checkpoint,
                    "clamped": clamped,
                    "wind_gust_mph": gust,
                    "rain_in_hr": rain,
                    "snow_in_hr": snow,
                    "wind_level": LEVEL_NAMES[risk.wind],
                    "rain_level": LEVEL_NAMES[risk.rain],
                    "snow_level": LEVEL_NAMES[risk.snow],
                    "base_level": LEVEL_NAMES[risk.base],
                    "final_level": LEVEL_NAMES[risk.final],
                    "load_override": risk.override,
                }
            )
            final_levels.append(risk.final)
        miles = [checkpoint["mile"] for checkpoint in checkpoints]
        owned = attribute_miles(miles)
        summary = summarize(route["distance_mi"], owned, final_levels, clamped_count)
        if clamped_count:
            warnings.append(
                f"{clamped_count} checkpoint(s) used the last available forecast hour."
            )
        routes.append(
            {
                "id": f"r{route_index + 1}",
                "rank": route_index + 1,
                "label": f"Route {chr(65 + route_index)}",
                "distance_mi": round(route["distance_mi"], 1),
                "duration_min": round(route["duration_min"]),
                "arrival_utc": enriched[-1]["eta_utc"]
                if enriched
                else departure.isoformat(),
                "geometry": {
                    "type": "LineString",
                    "coordinates": simplify_geometry(route["geometry"]),
                },
                "summary": summary,
                "checkpoints": enriched,
            }
        )
    return routes, list(dict.fromkeys(warnings))
