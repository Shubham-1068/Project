import os
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

PAIRS = [
    ("Chicago", "Dallas", (41.88, -87.63), (32.78, -96.80)),
    ("New York", "Los Angeles", (40.71, -74.00), (34.05, -118.24)),
    ("Seattle", "Miami", (47.61, -122.33), (25.76, -80.19)),
    ("Denver", "Phoenix", (39.74, -104.99), (33.45, -112.07)),
]


def main():
    token = os.getenv("MAPBOX_TOKEN")
    if not token:
        print("MAPBOX_TOKEN is not configured; live routing spikes were not run.")
        return 0
    for name1, name2, origin, destination in PAIRS:
        url = (
            "https://api.mapbox.com/directions/v5/mapbox/driving/"
            f"{origin[1]},{origin[0]};{destination[1]},{destination[0]}"
        )
        response = requests.get(
            url,
            params={
                "alternatives": "true",
                "geometries": "geojson",
                "overview": "full",
                "annotations": "distance,duration",
                "access_token": token,
            },
            timeout=10,
        )
        print(name1 + "-" + name2, response.status_code, len(response.content))
        if response.status_code == 200:
            routes = response.json().get("routes", [])
            for route in routes:
                coords = route["geometry"]["coordinates"]
                annotations = {"distance": [], "duration": []}
                for leg in route.get("legs", []):
                    annotation = leg.get("annotation", {})
                    annotations["distance"].extend(annotation.get("distance", []))
                    annotations["duration"].extend(annotation.get("duration", []))
                print(
                    {
                        "distance_mi": round(route["distance"] / 1609.344, 1),
                        "duration_min": round(route["duration"] / 60, 1),
                        "routes": len(routes),
                        "geometry_points": len(coords),
                        "annotation_lengths_match": (
                            len(annotations["duration"]) == len(coords) - 1
                            and len(annotations["distance"]) == len(coords) - 1
                        ),
                    }
                )
    return 0


if __name__ == "__main__":
    sys.exit(main())
