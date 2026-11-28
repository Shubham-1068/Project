import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
import requests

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


def test_weather_honors_short_retry_after(requests_mock, monkeypatch):
    delays = []
    monkeypatch.setattr(
        "trips.services.weather.time.sleep", lambda delay: delays.append(delay)
    )
    requests_mock.get(
        "https://api.open-meteo.com/v1/forecast",
        [
            {"status_code": 429, "headers": {"Retry-After": "2"}},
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

    WeatherClient().fetch_locations([(41.88, -87.63)], "retry-after", 1)

    assert delays == [2.0]
    assert requests_mock.call_count == 2


def test_weather_does_not_wait_past_retry_budget(requests_mock, monkeypatch):
    monkeypatch.setattr(
        "trips.services.weather.time.sleep",
        lambda _: pytest.fail("Should not sleep for the full Retry-After period"),
    )
    requests_mock.get(
        "https://api.open-meteo.com/v1/forecast",
        status_code=429,
        headers={"Retry-After": "60"},
    )

    with pytest.raises(UpstreamError, match="Try again in 60 seconds"):
        WeatherClient().fetch_locations([(41.88, -87.63)], "long-retry-after", 1)

    assert requests_mock.call_count == 1


def test_weather_requests_are_serialized_across_callers(monkeypatch):
    active_requests = 0
    maximum_active_requests = 0
    active_lock = threading.Lock()
    start_requests = threading.Barrier(2)

    def fake_get(*args, **kwargs):
        nonlocal active_requests, maximum_active_requests
        with active_lock:
            active_requests += 1
            maximum_active_requests = max(
                maximum_active_requests, active_requests
            )
        time.sleep(0.02)
        with active_lock:
            active_requests -= 1

        response = requests.Response()
        response.status_code = 200
        response._content = json.dumps(
            [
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
        ).encode()
        return response

    monkeypatch.setattr("trips.services.weather.requests.get", fake_get)

    def fetch(index):
        start_requests.wait()
        return WeatherClient().fetch_locations(
            [(41.88 + index, -87.63)], f"parallel-{index}", 1
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        list(executor.map(fetch, (0, 1)))

    assert maximum_active_requests == 1
