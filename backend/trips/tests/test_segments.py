from trips.services.segments import attribute_miles, summarize


def test_attribution_sums_to_destination():
    for miles in ([0, 25, 50, 75, 100], [0, 10, 20, 23], [0, 100]):
        destination = miles[-1]
        assert abs(sum(attribute_miles(miles)) - destination) < 1e-9


def test_summary_miles_sum_to_destination():
    levels = [0, 1, 2, 3, 4]
    owned = [10, 20, 30, 25, 15]
    result = summarize(100, owned, levels, 0)
    assert abs(sum(result["miles_by_level"].values()) - 100) < 1e-9
