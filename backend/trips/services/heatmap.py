from datetime import datetime, timedelta, timezone
from trips.services.geometry import cumulative_geometry_miles, point_at_distance
from trips.services.risk import classify
from trips.services.weather import WeatherClient


def build_heatmap(routes: list[list[list[float]]], load_lb: float) -> dict:
    base = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    samples = []
    for route_index, route in enumerate(routes[:3]):
        cumulative, total = cumulative_geometry_miles(route)
        if total <= 0:
            continue
        station_interval = max(4.0, total / 80.0)
        miles = [index * station_interval for index in range(int(total / station_interval) + 1)]
        if not miles or miles[-1] < total:
            miles.append(total)
        for sample_index, mile in enumerate(miles):
            mile = min(mile, total)
            lat, lon = point_at_distance(route, mile, cumulative)
            samples.append({
                "route_index": route_index,
                "sample_index": sample_index,
                "mile": round(mile, 3),
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "density_tier": 0 if sample_index % 8 == 0 else 1 if sample_index % 2 == 0 else 2,
            })
    locations = [(round(sample["lat"], 2), round(sample["lon"], 2)) for sample in samples]
    weather = WeatherClient().fetch_locations(locations, "hm", 3)
    features = []
    for sample in samples:
        lat, lon = sample["lat"], sample["lon"]
        hourly = weather[(round(lat, 2), round(lon, 2))]
        properties = {}
        for frame in range(49):
            hour = (base + timedelta(hours=frame)).strftime("%Y-%m-%dT%H:00")
            times = hourly["time"]
            if hour not in times:
                index = len(times) - 1
            else:
                index = times.index(hour)
            gust = hourly["wind_gusts_10m"][index]
            rain = hourly["rain"][index] + hourly["showers"][index]
            snow = hourly["snowfall"][index]
            properties[f"h{frame}"] = classify(gust, rain, snow, load_lb).final
            properties[f"r{frame}"] = rain
            properties[f"s{frame}"] = snow
            properties[f"w{frame}"] = gust
        properties.update({
            "route_index": sample["route_index"],
            "sample_index": sample["sample_index"],
            "mile": sample["mile"],
            "density_tier": sample["density_tier"],
        })
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": properties,
            }
        )
    return {
        "base_time_utc": base.isoformat().replace("+00:00", "Z"),
        "hours": 49,
        "geojson": {"type": "FeatureCollection", "features": features},
    }
