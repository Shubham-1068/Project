from datetime import datetime, timedelta, timezone

from rest_framework import serializers

from trips.services.geometry import haversine_miles


class PointSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(required=False, allow_blank=True, default="")


class AnalyzeSerializer(serializers.Serializer):
    origin = PointSerializer()
    destination = PointSerializer()
    departure = serializers.CharField()
    load_lb = serializers.FloatField(min_value=0)
    interval_mi = serializers.IntegerField()
    allow_long_routes = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        origin = attrs["origin"]
        destination = attrs["destination"]
        if (
            haversine_miles(
                origin["lat"], origin["lon"], destination["lat"], destination["lon"]
            )
            <= 1
        ):
            raise serializers.ValidationError(
                {
                    "destination": "Origin and destination must be more than 1 mile apart."
                }
            )
        if attrs["load_lb"] < 0:
            raise serializers.ValidationError(
                {"load_lb": "load_lb must be zero or greater."}
            )
        if attrs["interval_mi"] not in (10, 25, 50):
            raise serializers.ValidationError(
                {"interval_mi": "interval_mi must be one of 10, 25, or 50."}
            )
        try:
            departure = datetime.fromisoformat(
                attrs["departure"].replace("Z", "+00:00")
            )
        except ValueError:
            raise serializers.ValidationError(
                {"departure": "departure must be a valid ISO 8601 timestamp."}
            )
        if departure.tzinfo is None:
            raise serializers.ValidationError(
                {"departure": "departure must include a timezone."}
            )
        now = datetime.now(timezone.utc)
        departure = departure.astimezone(timezone.utc)
        if departure < now - timedelta(minutes=10):
            raise serializers.ValidationError(
                {"departure": "departure is in the past."}
            )
        if departure > now + timedelta(days=7):
            raise serializers.ValidationError(
                {"departure": "departure may be at most 7 days in the future."}
            )
        if departure < now:
            departure = now
        attrs["departure_utc"] = departure
        return attrs


class HeatmapSerializer(serializers.Serializer):
    routes = serializers.ListField(max_length=3)
    load_lb = serializers.FloatField(min_value=0)

    def validate_load_lb(self, value):
        if value < 0:
            raise serializers.ValidationError("load_lb must be zero or greater.")
        return value
