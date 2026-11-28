import logging
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests
from django.core.cache import cache

from trips.errors import UpstreamError

logger = logging.getLogger(__name__)


class WeatherClient:
    endpoint = "https://api.open-meteo.com/v1/forecast"
    retryable_statuses = (429, 500, 502, 503, 504)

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

        def cache_key(location):
            return f"{namespace}:{location[0]:.2f}:{location[1]:.2f}"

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
                    response = requests.get(
                        self.endpoint, params=params, timeout=(5, 20)
                    )
                except requests.RequestException as exc:
                    if attempt == 2:
                        logger.warning(
                            "Open-Meteo request failed after retries (%s).",
                            type(exc).__name__,
                        )
                        raise UpstreamError(
                            "Open-Meteo weather request timed out or could not connect."
                        ) from exc
                    time.sleep(0.5 * (2**attempt))
                    continue
                if response.status_code in self.retryable_statuses:
                    if attempt < 2:
                        time.sleep(0.5 * (2**attempt))
                        continue
                    logger.warning(
                        "Open-Meteo returned HTTP %s after retries.",
                        response.status_code,
                    )
                    raise UpstreamError(
                        f"Open-Meteo weather service returned HTTP {response.status_code} after retries."
                    )
                try:
                    response.raise_for_status()
                except requests.HTTPError as exc:
                    logger.warning(
                        "Open-Meteo rejected a weather request with HTTP %s.",
                        response.status_code,
                    )
                    raise UpstreamError(
                        f"Open-Meteo rejected the weather request (HTTP {response.status_code})."
                    ) from exc
                try:
                    return chunk, response.json()
                except ValueError as exc:
                    if attempt == 2:
                        logger.warning("Open-Meteo returned invalid JSON after retries.")
                        raise UpstreamError(
                            "Open-Meteo returned an invalid weather response."
                        ) from exc
                    time.sleep(0.5 * (2**attempt))
            raise UpstreamError("Open-Meteo weather request failed after retries.")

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
                cache.set(cache_key(location), hourly, timeout=ttl)
                all_data[location] = hourly

        uncached_chunks = []
        for chunk in chunks:
            misses = []
            for location in chunk:
                cached = cache.get(cache_key(location))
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
