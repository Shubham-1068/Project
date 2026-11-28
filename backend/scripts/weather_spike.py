import json
import requests


def main():
    url = "https://api.open-meteo.com/v1/forecast"
    latitudes = ",".join(str(lat) for lat in [41.88 - i * 0.25 for i in range(50)])
    longitudes = ",".join(str(-87.63 - i * 0.25) for i in range(50))
    response = requests.get(
        url,
        params={
            "latitude": latitudes,
            "longitude": longitudes,
            "hourly": "wind_gusts_10m,rain,showers,snowfall",
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "UTC",
            "forecast_days": 10,
        },
        timeout=20,
    )
    print("status", response.status_code)
    print("latency_headers", response.elapsed.total_seconds())
    if response.status_code == 200:
        payload = response.json()
        records = payload if isinstance(payload, list) else [payload]
        print(
            json.dumps(
                {
                    "record_count": len(records),
                    "hourly_units": records[0].get("hourly_units"),
                    "first_hour": records[0].get("hourly", {}).get("time", [None])[0],
                    "response_shape": type(payload).__name__,
                },
                indent=2,
            )
        )


if __name__ == "__main__":
    main()
