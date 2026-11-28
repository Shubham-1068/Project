from datetime import datetime, timedelta, timezone
import os

from trips.services.geometry import cumulative_geometry_miles, point_at_distance


def nearest_hour(instant: datetime) -> datetime:
    instant = instant.astimezone(timezone.utc).replace(second=0, microsecond=0)
    if instant.minute >= 30:
        instant += timedelta(hours=1)
    return instant.replace(minute=0)


def place_checkpoints(
    route: dict, departure: datetime, interval_mi: int
) -> tuple[list[dict], list[str]]:
    full_geometry = route["geometry"]
    cumulative, geometry_total = cumulative_geometry_miles(full_geometry)
    if geometry_total <= 0:
        return [], []
    destination_mi = route["distance_mi"]
    miles = list(range(0, int(destination_mi) + 1, interval_mi))
    if not miles or miles[-1] != destination_mi:
        miles.append(destination_mi)
    miles = sorted(set(miles))

    annotations = route.get("annotations")
    duration_valid = bool(
        annotations and len(annotations.get("duration", [])) == len(full_geometry) - 1
    )
    warnings = []
    if not duration_valid:
        warnings.append(
            "Duration annotations unavailable or mismatched; ETA uses linear distance scaling."
        )

    durations = annotations["duration"] if duration_valid else None
    multiplier = float(os.getenv("DURATION_MULTIPLIER", "1.0"))
    cumulative_duration = [0.0]
    for duration in durations or []:
        cumulative_duration.append(cumulative_duration[-1] + duration * multiplier)

    checkpoints = []
    for index, mile in enumerate(miles):
        fraction = mile / destination_mi
        geometry_mile = fraction * geometry_total
        lat, lon = point_at_distance(full_geometry, geometry_mile, cumulative)
        if duration_valid:
            cumulative_mi_segment = fraction * cumulative[-1]
            duration_seconds = 0.0
            for i in range(1, len(cumulative)):
                if cumulative_mi_segment <= cumulative[i]:
                    segment_fraction = (
                        cumulative_mi_segment - cumulative[i - 1]
                    ) / max(cumulative[i] - cumulative[i - 1], 1e-9)
                    duration_seconds = (
                        cumulative_duration[i - 1]
                        + segment_fraction * durations[i - 1] * multiplier
                    )
                    break
                duration_seconds = cumulative_duration[i]
        else:
            duration_seconds = route["duration_min"] * 60 * fraction
        eta = departure + timedelta(seconds=duration_seconds)
        checkpoints.append(
            {
                "index": index,
                "mile": round(mile, 3),
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "segment_mi": 0,
                "eta_utc": eta.isoformat().replace("+00:00", "Z"),
                "forecast_hour_utc": nearest_hour(eta)
                .isoformat()
                .replace("+00:00", "Z"),
            }
        )
    return checkpoints, warnings
