import logging
from datetime import datetime, timezone
from uuid import UUID

from django.db import DatabaseError
from django.http import JsonResponse
from django.views import View
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import AnonRateThrottle

from trips.errors import AppError
from trips.models import Trip
from trips.serializers import AnalyzeSerializer, HeatmapSerializer
from trips.services.analysis import analyze_routes
from trips.services.heatmap import build_heatmap
from trips.services.ranking import rank_routes, recommendation_reason
from trips.services.routing import MapboxProvider, diversify

logger = logging.getLogger(__name__)
LONG_ROUTE_LIMIT_MI = 3500


class BurstThrottle(AnonRateThrottle):
    rate = "20/minute"


def error_payload(code: str, message: str):
    return Response(
        {"error": {"code": code, "message": message}},
        status={
            "validation": 400,
            "trip_not_found": 404,
            "no_route": 422,
            "long_route_confirmation_required": 409,
            "upstream": 502,
            "throttled": 429,
        }.get(code, 400),
    )


class HealthView(View):
    def get(self, request):
        return JsonResponse({"status": "ok"})


class GeocodeView(APIView):
    throttle_classes = [BurstThrottle]

    def get(self, request):
        query = request.query_params.get("q", "")
        if len(query) < 3:
            return error_payload("validation", "q must contain at least 3 characters.")
        try:
            return Response(MapboxProvider().geocode(query)[:5])
        except AppError as exc:
            return error_payload(exc.code, exc.message)


class AnalyzeView(APIView):
    throttle_classes = [BurstThrottle]

    def post(self, request):
        serializer = AnalyzeSerializer(data=request.data)
        if not serializer.is_valid():
            message = next(iter(serializer.errors.values()))[0]
            return error_payload("validation", str(message))
        data = serializer.validated_data
        try:
            provider = MapboxProvider()
            provider_routes = provider.get_routes(data["origin"], data["destination"])
            if not provider_routes:
                return error_payload("no_route", "No route was found.")
            raw_routes, route_warnings = diversify(
                provider, provider_routes, data["origin"], data["destination"]
            )
        except AppError as exc:
            return error_payload(exc.code, exc.message)
        if not raw_routes:
            return error_payload("no_route", "No route was found.")
        long_routes = [
            route for route in raw_routes if route["distance_mi"] > LONG_ROUTE_LIMIT_MI
        ]
        if long_routes and not data["allow_long_routes"]:
            longest_route_mi = max(route["distance_mi"] for route in long_routes)
            return error_payload(
                "long_route_confirmation_required",
                f"{len(long_routes)} route option(s) exceed {LONG_ROUTE_LIMIT_MI:,} miles "
                f"(longest: {longest_route_mi:,.1f} mi). Weather coverage may be limited "
                "for later checkpoints. Do you want to continue?",
            )
        try:
            routes, warnings = analyze_routes(
                raw_routes,
                data["origin"],
                data["destination"],
                data["departure_utc"],
                data["load_lb"],
                data["interval_mi"],
            )
        except AppError as exc:
            return error_payload(exc.code, exc.message)
        warnings.extend(route_warnings)
        routes = rank_routes(routes)
        if all(route["summary"]["has_no_travel"] for route in routes):
            warnings.append("All routes contain No Travel conditions.")
        recommended = routes[0]
        result = {
            "trip_id": None,
            "computed_at": datetime.now(timezone.utc)
            .isoformat()
            .replace("+00:00", "Z"),
            "inputs": {
                "origin": data["origin"],
                "destination": data["destination"],
                "departure_utc": data["departure_utc"]
                .isoformat()
                .replace("+00:00", "Z"),
                "load_lb": data["load_lb"],
                "interval_mi": data["interval_mi"],
            },
            "recommended_route_id": recommended["id"],
            "reason": recommendation_reason(routes),
            "warnings": warnings,
            "routes": routes,
        }
        request_record = {
            "origin": dict(data["origin"]),
            "destination": dict(data["destination"]),
            "departure_utc": data["departure_utc"].isoformat().replace("+00:00", "Z"),
            "load_lb": data["load_lb"],
            "interval_mi": data["interval_mi"],
        }
        trip = Trip(request=request_record, result={})
        result["trip_id"] = str(trip.id)
        trip.result = result
        try:
            trip.save(force_insert=True)
        except DatabaseError:
            logger.exception("Could not save analyzed trip snapshot.")
            result["trip_id"] = None
            result["warnings"] = result["warnings"] + [
                "Trip could not be saved; returning an unsaved snapshot."
            ]
        return Response(result)


class TripView(APIView):
    def get(self, request, trip_id):
        try:
            trip = Trip.objects.get(id=UUID(trip_id))
        except (Trip.DoesNotExist, ValueError):
            return error_payload("trip_not_found", "Trip not found.")
        return Response(trip.result)


class HeatmapView(APIView):
    throttle_classes = [BurstThrottle]

    def post(self, request):
        serializer = HeatmapSerializer(data=request.data)
        if not serializer.is_valid():
            message = next(iter(serializer.errors.values()))[0]
            return error_payload("validation", str(message))
        try:
            return Response(
                build_heatmap(
                    serializer.validated_data["routes"],
                    serializer.validated_data["load_lb"],
                )
            )
        except AppError as exc:
            return error_payload(exc.code, exc.message)
