import type { LevelName, Analysis } from "../types";

export type Risk = LevelName;
export interface UiCheckpoint {
  mile: number; lat: number; lng: number; place?: string; eta: string;
  windMph: number | null; rainInHr: number | null; snowInHr: number | null;
  risk: Risk; drivingFactor: "wind" | "rain" | "snow" | null;
  loadRuleApplied: boolean; forecastStatus: "ok" | "unavailable" | "beyond_horizon";
}
export interface UiRoute {
  id: string; label: "A" | "B" | "C"; tags: ("fastest" | "safest" | "recommended")[];
  distanceMi: number; durationMin: number; eta: string; geometry: GeoJSON.LineString;
  segments: { fromMi: number; toMi: number; risk: Risk }[];
  summary: { milesByRisk: Record<Risk, number>; avgRisk: number; worst?: { mile: number; risk: Risk; factor: string }; noTravelCount: number };
  checkpoints: UiCheckpoint[];
}
export interface UiPlan { recommendedRouteId: string; recommendationReason: string; fetchedAt: string; routes: UiRoute[]; source: Analysis }
export interface UiHeatmapData { startTime: string; points: { lat: number; lng: number; overall: (number | null)[]; wind: (number | null)[]; rain: (number | null)[]; snow: (number | null)[] }[] }
