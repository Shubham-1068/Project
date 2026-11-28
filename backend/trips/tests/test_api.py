from datetime import datetime, timedelta, timezone

from rest_framework.test import APIClient
import pytest

from trips import views
from trips.models import Trip
from trips.serializers import AnalyzeSerializer, HeatmapSerializer


@pytest.mark.django_db
def test_health():
    response = APIClient().get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_validation_naive_departure():
    response = APIClient().post(
        "/api/trips/analyze",
        {
            "origin": {"lat": 41.88, "lon": -87.63},
            "destination": {"lat": 32.78, "lon": -96.80},
            "departure": "2026-11-25T06:00:00",
            "load_lb": 45000,
            "interval_mi": 25,
        },
        format="json",
    )
    assert response.status_code == 400


def test_geocode_requires_three_characters():
    response = APIClient().get("/api/geocode?q=a")
    assert response.status_code == 400


@pytest.mark.parametrize(
    ("load_lb", "valid"),
    [(0, True), (1.25, True), (120000.5, True), (-0.1, False)],
)
def test_load_weight_accepts_any_nonnegative_amount(load_lb, valid):
    analyze = AnalyzeSerializer(
        data={
            "origin": {"lat": 41.88, "lon": -87.63},
            "destination": {"lat": 32.78, "lon": -96.80},
            "departure": (datetime.now(timezone.utc) + timedelta(hours=8)).isoformat(),
            "load_lb": load_lb,
            "interval_mi": 25,
        }
    )
    heatmap = HeatmapSerializer(data={"routes": [], "load_lb": load_lb})

    assert analyze.is_valid() is valid
    assert heatmap.is_valid() is valid


def test_analyze_requires_confirmation_for_routes_over_limit(monkeypatch):
    routes = [{"distance_mi": 3501}]
    monkeypatch.setattr(views.MapboxProvider, "get_routes", lambda *args: routes)
    monkeypatch.setattr(views, "diversify", lambda *args: (routes, []))
    monkeypatch.setattr(
        views,
        "analyze_routes",
        lambda *args: pytest.fail("weather analysis should wait for confirmation"),
    )

    response = APIClient().post(
        "/api/trips/analyze",
        {
            "origin": {"lat": 41.88, "lon": -87.63},
            "destination": {"lat": 32.78, "lon": -96.80},
            "departure": (datetime.now(timezone.utc) + timedelta(hours=8)).isoformat(),
            "load_lb": 45000,
            "interval_mi": 25,
        },
        format="json",
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "long_route_confirmation_required"
    assert "3,501.0 mi" in response.json()["error"]["message"]


@pytest.mark.django_db
def test_analyze_persists_json_serializable_snapshot(monkeypatch):
    route_options = [
        {
            "id": "r1",
            "rank": 1,
            "label": "Route A",
            "distance_mi": 3501,
            "duration_min": 120,
            "summary": {
                "miles_by_level": {
                    "low": 3501,
                    "moderate": 0,
                    "high": 0,
                    "severe": 0,
                    "no_travel": 0,
                },
                "avg_risk": 1,
                "has_no_travel": False,
            },
            "checkpoints": [],
        }
    ]
    monkeypatch.setattr(
        views.MapboxProvider,
        "get_routes",
        lambda self, origin, destination: [{"distance_mi": 3501}],
    )
    monkeypatch.setattr(
        views,
        "diversify",
        lambda provider, routes, origin, destination: (routes, []),
    )
    monkeypatch.setattr(
        views,
        "analyze_routes",
        lambda *args: (route_options, []),
    )
    response = APIClient().post(
        "/api/trips/analyze",
        {
            "origin": {"lat": 41.88, "lon": -87.63},
            "destination": {"lat": 32.78, "lon": -96.80},
            "departure": (datetime.now(timezone.utc) + timedelta(hours=8)).isoformat(),
            "load_lb": 45000,
            "interval_mi": 25,
            "allow_long_routes": True,
        },
        format="json",
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["trip_id"]
    saved = Trip.objects.get(id=payload["trip_id"])
    assert saved.result["trip_id"] == payload["trip_id"]
    assert saved.request["departure_utc"].endswith("Z")
