from datetime import datetime, timedelta, timezone

from trips.services import heatmap


def test_heatmap_preserves_hourly_weather_values(monkeypatch):
    start = datetime(2026, 11, 28, 15, tzinfo=timezone.utc)

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return start if tz else start.replace(tzinfo=None)

    def fetch_locations(self, locations, namespace, forecast_days):
        hourly = {
            "time": [
                (start + timedelta(hours=frame)).strftime("%Y-%m-%dT%H:00")
                for frame in range(49)
            ],
            "wind_gusts_10m": list(range(49)),
            "rain": [frame / 100 for frame in range(49)],
            "showers": [0] * 49,
            "snowfall": [frame / 10 for frame in range(49)],
        }
        return {location: hourly for location in locations}

    monkeypatch.setattr(heatmap.WeatherClient, "fetch_locations", fetch_locations)
    monkeypatch.setattr(heatmap, "datetime", FixedDateTime)

    result = heatmap.build_heatmap([[[0, 0], [1, 0]]], 45000)
    properties = result["geojson"]["features"][0]["properties"]

    assert result["base_time_utc"] == "2026-11-28T15:00:00Z"
    assert properties["r0"] == 0
    assert properties["s0"] == 0
    assert properties["w0"] == 0
    assert properties["r27"] == 0.27
    assert properties["s27"] == 2.7
    assert properties["w27"] == 27
    assert properties["r48"] == 0.48
    assert properties["s48"] == 4.8
    assert properties["w48"] == 48
