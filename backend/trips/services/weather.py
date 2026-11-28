import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests
from django.core.cache import cache

from trips.errors import UpstreamError


class WeatherClient:
    endpoint = "https://api.open-meteo.com/v1/forecast"

    def fetch_locations(
        self, locations: list[tuple[float, float]], namespace: str, forecast_days: int
    ) -> dict:
        deduped = {}
        for lat, lon in locations:
            key = (round(lat, 2), round(lon, 2))
            deduped[key] = key
        all_data = {}
        chunks = [
            list(deduped.values())[i : i + 50] for i in range(0, len(deduped), 50)
        ]

        def fetch_chunk(chunk):
            latitudes = ",".join(str(lat) for lat, _ in chunk)
            longitudes = ",".join(str(lon) for _, lon in chunk)
            params = {
                "latitude": latitudes,
                "longitude": longitudes,
                "hourly": "wind_gusts_10m,rain,showers,snowfall",
                "wind_speed_unit": "mph",
                "precipitation_unit": "inch",
                "timezone": "UTC",
                "forecast_days": forecast_days,
            }
            for attempt in range(3):
                try:
                    response = requests.get(self.endpoint, params=params, timeout=10)
                    if response.status_code in (429, 500, 502, 503, 504):
                        if attempt < 2:
                            time.sleep(0.5 * (2**attempt))
                            continue
                    response.raise_for_status()
                    payload = response.json()
                    return chunk, payload
                except requests.RequestException:
                    if attempt == 2:
                        raise UpstreamError("Open-Meteo weather failed.")
                    time.sleep(0.5 * (2**attempt))
            raise UpstreamError("Open-Meteo weather failed.")

        def process(chunk_payload):
            chunk, payload = chunk_payload
            records = payload if isinstance(payload, list) else [payload]
            for location, record in zip(chunk, records):
                units = record.get("hourly_units", {})
                if (
                    units.get("wind_gusts_10m") != "mp/h"
                    or units.get("rain") != "inch"
                    or units.get("snowfall") != "inch"
                ):
                    raise UpstreamError("Open-Meteo returned unexpected weather units.")
                hourly = record["hourly"]
                cache_key = (namespace, location[0], location[1])
                ttl = min(
                    3600,
                    max(
                        1,
                        int(
                            (
                                datetime.now(timezone.utc).replace(
                                    minute=0, second=0, microsecond=0
                                )
                                + timedelta(hours=1)
                                - datetime.now(timezone.utc)
                            ).total_seconds()
                        ),
                    ),
                )
                cache.set(cache_key, hourly, timeout=ttl)
                all_data[location] = hourly

        uncached_chunks = []
        for chunk in chunks:
            misses = []
            for location in chunk:
                cached = cache.get((namespace, location[0], location[1]))
                if cached is not None:
                    all_data[location] = cached
                else:
                    misses.append(location)
            if misses:
                uncached_chunks.append(misses)

        with ThreadPoolExecutor(max_workers=4) as executor:
            for result in executor.map(fetch_chunk, uncached_chunks):
                process(result)
        return all_data
