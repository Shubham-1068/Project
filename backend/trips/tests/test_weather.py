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
