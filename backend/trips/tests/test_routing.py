from trips.services.routing import MapboxProvider, diversify


def test_mapbox_provider_extracts_leg_annotations(requests_mock):
    requests_mock.get(
        "https://api.mapbox.com/directions/v5/mapbox/driving/-87.63,41.88;-96.8,32.78",
        json={
            "routes": [
                {
                    "distance": 1000,
                    "duration": 120,
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[-87.63, 41.88], [-96.8, 32.78]],
                    },
                    "legs": [
                        {
                            "annotation": {
                                "distance": [1000],
                                "duration": [120],
                            }
                        }
                    ],
                }
            ]
        },
    )
    route = MapboxProvider(token="test-token").get_routes(
        {"lat": 41.88, "lon": -87.63},
        {"lat": 32.78, "lon": -96.8},
    )[0]

    assert route["annotations"] == {"distance": [1000], "duration": [120]}


def test_diversify_adds_waypoint_route_to_reach_three():
    origin = {"lat": 30, "lon": -100}
    destination = {"lat": 30, "lon": -99}
    first = {
        "distance_mi": 60,
        "duration_min": 60,
        "geometry": [[-100, 30], [-99, 30]],
    }
    second = {
        "distance_mi": 65,
        "duration_min": 70,
        "geometry": [[-100, 35], [-99, 35]],
    }
    via_route = {
        "distance_mi": 70,
        "duration_min": 75,
        "geometry": [[-100, 25], [-99, 25]],
    }

    class Provider:
        calls = 0

        def get_routes(self, route_origin, route_destination, via=None):
            self.calls += 1
            assert via is not None
            return [via_route]

    provider = Provider()
    routes, warnings = diversify(provider, [first, second], origin, destination)

    assert routes == [first, second, via_route]
    assert provider.calls == 1
    assert warnings == [
        "Provider returned 2 distinct route(s); 1 extra route(s) were generated via waypoints."
    ]
