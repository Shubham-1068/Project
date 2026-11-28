import pytest

from trips.services.risk import classify, rain_level, snow_level, wind_level


@pytest.mark.parametrize(
    ("value", "expected"),
    [(24.9, 0), (25, 1), (34.9, 1), (35, 2), (44.9, 2), (45, 3), (54.9, 3), (55, 4)],
)
def test_wind_boundaries(value, expected):
    assert wind_level(value) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (0.09, 0),
        (0.10, 1),
        (0.24, 1),
        (0.25, 2),
        (0.49, 2),
        (0.50, 3),
        (1.00, 3),
        (1.01, 4),
    ],
)
def test_rain_boundaries(value, expected):
    assert rain_level(value) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [(0.4, 0), (0.5, 1), (0.9, 1), (1.0, 2), (1.9, 2), (2.0, 3), (3.0, 3), (3.1, 4)],
)
def test_snow_boundaries(value, expected):
    assert snow_level(value) == expected


@pytest.mark.parametrize(
    ("gust", "load", "expected", "override"),
    [
        (40, 40_000, 2, None),
        (40, 40_001, 3, "severe_upgrade"),
        (50, 30_000, 3, None),
        (50, 30_001, 4, "no_travel_upgrade"),
        (55, 1, 4, None),
        (34.9, 100_000, 1, None),
        (44.9, 50_000, 3, "severe_upgrade"),
    ],
)
def test_load_rules(gust, load, expected, override):
    result = classify(gust, 0, 0, load)
    assert result.final == expected
    assert result.override == override


def test_worked_example():
    assert classify(38, 0.15, 0, 45_000).final == 3
    assert classify(38, 0.15, 0, 35_000).final == 2


def test_never_downgrades():
    result = classify(38, 1.5, 0, 45_000)
    assert result.final == 4
    assert result.override is None


def test_worst_of_three():
    assert classify(20, 0.25, 0.5, 10_000).base == 2
