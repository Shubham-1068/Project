from bisect import bisect_left
from math import atan2, cos, radians, sin, sqrt

METERS_PER_MILE = 1609.344


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_miles = 3958.7613
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = (
        sin(dlat / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    )
    return 2 * earth_radius_miles * atan2(sqrt(a), sqrt(1 - a))


def cumulative_geometry_miles(
    coordinates: list[list[float]],
) -> tuple[list[float], float]:
    cumulative = [0.0]
    total = 0.0
    for (lon1, lat1), (lon2, lat2) in zip(coordinates, coordinates[1:]):
        total += haversine_miles(lat1, lon1, lat2, lon2)
        cumulative.append(total)
    return cumulative, total


def point_at_distance(
    coordinates: list[list[float]],
    target_miles: float,
    cumulative: list[float] | None = None,
) -> tuple[float, float]:
    if target_miles <= 0:
        return coordinates[0][1], coordinates[0][0]
    if cumulative is None:
        cumulative, _ = cumulative_geometry_miles(coordinates)
    total = cumulative[-1]
    if target_miles >= total:
        return coordinates[-1][1], coordinates[-1][0]
    i = max(1, bisect_left(cumulative, target_miles))
    lon1, lat1 = coordinates[i - 1][0], coordinates[i - 1][1]
    lon2, lat2 = coordinates[i][0], coordinates[i][1]
    segment = cumulative[i] - cumulative[i - 1]
    fraction = 0 if segment == 0 else (target_miles - cumulative[i - 1]) / segment
    return lat1 + (lat2 - lat1) * fraction, lon1 + (lon2 - lon1) * fraction
