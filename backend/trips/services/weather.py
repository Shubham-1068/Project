import logging
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import requests
from django.core.cache import cache

from trips.errors import UpstreamError

logger = logging.getLogger(__name__)
open_meteo_request_gate = threading.Semaphore(1)


class WeatherClient:
    endpoint = "https://api.open-meteo.com/v1/forecast"
    retryable_statuses = (429, 500, 502, 503, 504)
    max_retry_after_wait_seconds = 5

    @staticmethod
    def _retry_after_seconds(response):
        value = response.headers.get("Retry-After")
        if not value:
            return None
        try:
            return max(0, float(value))
        except ValueError:
            try:
                retry_at = parsedate_to_datetime(value)
            except (TypeError, ValueError, OverflowError):
                return None
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=timezone.utc)
            return max(
                0,
                (retry_at - datetime.now(timezone.utc)).total_seconds(),
            )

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
                    with open_meteo_request_gate:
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
                if response.status_code == 429:
                    retry_after = self._retry_after_seconds(response)
                    if (
                        retry_after is not None
                        and retry_after > self.max_retry_after_wait_seconds
                    ):
                        retry_seconds = math.ceil(retry_after)
                        logger.warning(
                            "Open-Meteo rate limit requested a %s-second retry delay.",
                            retry_seconds,
                        )
                        raise UpstreamError(
                            "Open-Meteo rate limit reached (HTTP 429). "
                            f"Try again in {retry_seconds} seconds."
                        )
                    if attempt < 2:
                        time.sleep(max(retry_after or 0, 0.5 * (2**attempt)))
                        continue
                    logger.warning("Open-Meteo returned HTTP 429 after retries.")
                    raise UpstreamError(
                        "Open-Meteo rate limit reached (HTTP 429). Please try again shortly."
                    )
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

        with ThreadPoolExecutor(max_workers=1) as executor:
            for result in executor.map(fetch_chunk, uncached_chunks):
                process(result)
        return all_data
