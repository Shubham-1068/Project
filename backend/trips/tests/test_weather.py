import pytest

from trips.errors import UpstreamError
from trips.services.weather import WeatherClient


def test_weather_unit_assertion(requests_mock):
    requests_mock.get(
        "https://api.open-meteo.com/v1/forecast",
        json=[
            {
                "hourly_units": {
                    "wind_gusts_10m": "km/h",
                    "rain": "inch",
                    "snowfall": "inch",
                },
                "hourly": {
                    "time": [],
                    "wind_gusts_10m": [],
                    "rain": [],
                    "showers": [],
                    "snowfall": [],
                },
            }
        ],
    )
    try:
        WeatherClient().fetch_locations([(41.88, -87.63)], "test", 10)
    except Exception as exc:
        assert "unexpected weather units" in str(exc)
    else:
        raise AssertionError("Wrong units did not fail")


def test_weather_retries_transient_upstream_status(requests_mock, monkeypatch):
    monkeypatch.setattr("trips.services.weather.time.sleep", lambda _: None)
    requests_mock.get(
        "https://api.open-meteo.com/v1/forecast",
        [
            {"status_code": 502},
            {
                "json": [
                    {
                        "hourly_units": {
                            "wind_gusts_10m": "mp/h",
                            "rain": "inch",
                            "snowfall": "inch",
                        },
                        "hourly": {
                            "time": ["2026-01-01T00:00"],
                            "wind_gusts_10m": [12],
                            "rain": [0],
                            "showers": [0],
                            "snowfall": [0],
                        },
                    }
                ]
            },
        ],
    )

    result = WeatherClient().fetch_locations([(41.88, -87.63)], "retry-test", 1)

    assert result[(41.88, -87.63)]["wind_gusts_10m"] == [12]
    assert requests_mock.call_count == 2


def test_weather_reports_upstream_status_after_retries(requests_mock, monkeypatch):
    monkeypatch.setattr("trips.services.weather.time.sleep", lambda _: None)
    requests_mock.get(
        "https://api.open-meteo.com/v1/forecast",
        [{"status_code": 503}] * 3,
    )

    with pytest.raises(UpstreamError, match="HTTP 503"):
        WeatherClient().fetch_locations([(41.88, -87.63)], "failure-test", 1)

    assert requests_mock.call_count == 3
