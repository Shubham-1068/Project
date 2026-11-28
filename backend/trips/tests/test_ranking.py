from trips.services.ranking import rank_routes


def route(route_id, no_travel, severe, high, avg, duration):
    return {
        "id": route_id,
        "label": route_id,
        "duration_min": duration,
        "summary": {
            "has_no_travel": no_travel > 0,
            "avg_risk": avg,
            "miles_by_level": {"no_travel": no_travel, "severe": severe, "high": high},
        },
    }


def test_severe_miles_rank_before_no_travel_miles():
    routes = [route("A", 1, 0, 0, 2.0, 100), route("B", 0, 1, 0, 1.0, 90)]
    assert rank_routes(routes)[0]["label"] == "Route A"


def test_severe_before_high():
    routes = [route("A", 0, 20, 10, 2, 100), route("B", 0, 10, 30, 2, 100)]
    assert rank_routes(routes)[0]["rank"] == 1
