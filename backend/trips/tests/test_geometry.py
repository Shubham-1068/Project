from trips.services.geometry import (
    cumulative_geometry_miles,
    point_at_distance,
)


def test_point_at_distance_interpolates_exactly():
    coordinates = [[0, 0], [1, 0]]
    cumulative, total = cumulative_geometry_miles(coordinates)

    assert point_at_distance(coordinates, total / 2, cumulative) == (0, 0.5)
