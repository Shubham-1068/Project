export type LevelName = "low" | "moderate" | "high" | "severe" | "no_travel";

export interface Point {
  lat: number;
  lon: number;
  label?: string;
}

export interface Checkpoint {
  index: number;
  mile: number;
  lat: number;
  lon: number;
  segment_mi: number;
  eta_utc: string;
  forecast_hour_utc: string;
  clamped: boolean;
  wind_gust_mph: number;
  rain_in_hr: number;
  snow_in_hr: number;
  wind_level: LevelName;
  rain_level: LevelName;
  snow_level: LevelName;
  base_level: LevelName;
  final_level: LevelName;
  load_override: "severe_upgrade" | "no_travel_upgrade" | null;
}

export interface RouteSummary {
  miles_by_level: Record<LevelName, number>;
  avg_risk: number;
  max_level: LevelName;
  has_no_travel: boolean;
  clamped_count: number;
}

export interface RouteOption {
  id: string;
  rank: number;
  label: string;
  distance_mi: number;
  duration_min: number;
  arrival_utc: string;
  geometry: GeoJSON.FeatureCollection | GeoJSON.LineString;
  summary: RouteSummary;
  checkpoints: Checkpoint[];
}

export interface Analysis {
  trip_id: string | null;
  computed_at: string;
  inputs: {
    origin: Point;
    destination: Point;
    departure_utc: string;
    load_lb: number;
    interval_mi: number;
  };
  recommended_route_id: string;
  reason: string;
  warnings: string[];
  routes: RouteOption[];
}

export interface Heatmap {
  base_time_utc: string;
  hours: number;
  geojson: GeoJSON.FeatureCollection;
}
