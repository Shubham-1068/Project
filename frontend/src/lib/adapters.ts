import type { Analysis, Heatmap, LevelName, RouteOption } from "../types";
import type { Risk, UiCheckpoint, UiHeatmapData, UiPlan, UiRoute } from "../types/ui";

const levelOrder: Risk[] = ["low", "moderate", "high", "severe", "no_travel"];
const ranks: Record<Risk, number> = { low: 0, moderate: 1, high: 2, severe: 3, no_travel: 4 };
const risk = (level: LevelName): Risk => level;
function lineGeometry(route: RouteOption): GeoJSON.LineString {
  const geo = route.geometry as GeoJSON.Geometry | GeoJSON.Feature | GeoJSON.FeatureCollection;
  const lines: GeoJSON.LineString[] = [];
  const take = (item: GeoJSON.Geometry | null) => {
    if (!item) return;
    if (item.type === "LineString") lines.push(item);
    else if (item.type === "MultiLineString") item.coordinates.forEach((coordinates) => lines.push({ type: "LineString", coordinates }));
    else if (item.type === "GeometryCollection") item.geometries.forEach(take);
  };
  if (geo.type === "FeatureCollection") geo.features.forEach((feature) => take(feature.geometry));
  else if (geo.type === "Feature") take(geo.geometry);
  else take(geo);
  return lines[0] ?? { type: "LineString", coordinates: [] };
}
function mapCheckpoint(point: RouteOption["checkpoints"][number]): UiCheckpoint {
  const candidates: ["wind" | "rain" | "snow", Risk][] = [["wind", risk(point.wind_level)], ["rain", risk(point.rain_level)], ["snow", risk(point.snow_level)]];
  candidates.sort((a, b) => ranks[b[1]] - ranks[a[1]]);
  return { mile: point.mile, lat: point.lat, lng: point.lon, eta: point.eta_utc, windMph: Number.isFinite(point.wind_gust_mph) ? point.wind_gust_mph : null, rainInHr: Number.isFinite(point.rain_in_hr) ? point.rain_in_hr : null, snowInHr: Number.isFinite(point.snow_in_hr) ? point.snow_in_hr : null, risk: risk(point.final_level), drivingFactor: candidates[0][1] === "low" ? null : candidates[0][0], loadRuleApplied: point.load_override !== null, forecastStatus: point.clamped ? "beyond_horizon" : "ok" };
}
function mapRoute(route: RouteOption, index: number, plan: Analysis): UiRoute {
  const checkpoints = route.checkpoints.map(mapCheckpoint);
  const milesByRisk = Object.fromEntries(levelOrder.map((level) => [level, Number(route.summary.miles_by_level[level] ?? 0)])) as Record<Risk, number>;
  const worst = [...checkpoints].sort((a, b) => ranks[b.risk] - ranks[a.risk])[0];
  const fastest = plan.routes.reduce((best, item) => item.duration_min < best.duration_min ? item : best, plan.routes[0]);
  const safest = plan.routes[0];
  const tags: UiRoute["tags"] = [];
  if (route.id === plan.recommended_route_id) tags.push("recommended");
  if (route.id === fastest?.id) tags.push("fastest");
  if (route.id === safest?.id) tags.push("safest");
  return { id: route.id, label: ("ABC"[index] ?? "C") as UiRoute["label"], tags, distanceMi: route.distance_mi, durationMin: route.duration_min, eta: route.arrival_utc, geometry: lineGeometry(route), segments: checkpoints.map((point, itemIndex) => ({ fromMi: itemIndex ? checkpoints[itemIndex - 1].mile : 0, toMi: point.mile, risk: point.risk })), summary: { milesByRisk, avgRisk: Math.max(0, Math.min(4, route.summary.avg_risk - 1)), worst: worst ? { mile: worst.mile, risk: worst.risk, factor: worst.drivingFactor ?? "weather" } : undefined, noTravelCount: checkpoints.filter((point) => point.risk === "no_travel").length }, checkpoints };
}
export function toUiPlan(plan: Analysis): UiPlan {
  return { recommendedRouteId: plan.recommended_route_id, recommendationReason: plan.reason, fetchedAt: plan.computed_at, routes: plan.routes.map((route, index) => mapRoute(route, index, plan)), source: plan };
}
export function toUiHeatmap(heatmap: Heatmap): UiHeatmapData {
  return { startTime: heatmap.base_time_utc, points: heatmap.geojson.features.flatMap((feature) => {
    if (feature.geometry.type !== "Point") return [];
    const values = Array.from({ length: heatmap.hours }, (_, hour) => feature.properties?.[`h${hour}`]).map((value) => typeof value === "number" ? value : null);
    return [{ lat: feature.geometry.coordinates[1], lng: feature.geometry.coordinates[0], overall: values, wind: [], rain: [], snow: [] }];
  }) };
}
