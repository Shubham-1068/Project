from datetime import datetime, timezone

from trips.services.checkpoints import nearest_hour, place_checkpoints


def test_nearest_hour():
    assert nearest_hour(datetime(2026, 1, 1, 12, 29, tzinfo=timezone.utc)).minute == 0
    assert nearest_hour(datetime(2026, 1, 1, 12, 29, tzinfo=timezone.utc)).hour == 12
    assert nearest_hour(datetime(2026, 1, 1, 12, 30, tzinfo=timezone.utc)).hour == 13


def test_destination_always_included():
    route = {
        "geometry": [[-87.63, 41.88], [-96.80, 32.78]],
        "distance_mi": 26,
        "duration_min": 30,
    }
    checkpoints, _ = place_checkpoints(
        route, datetime(2026, 1, 1, tzinfo=timezone.utc), 25
    )
    assert checkpoints[-1]["mile"] == 26
