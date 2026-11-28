import type { CSSProperties } from "react";
import type { UiPlan } from "../types/ui";
import { formatTimeUtc } from "../lib/helpers";
import { ROUTE_COLORS, RISK_LEVELS, riskLabel } from "../lib/risk";

export function RouteCards({ plan, selectedId, onSelect }: { plan: UiPlan; selectedId: string; onSelect: (id: string) => void }) {
  return <div className="route-list">{plan.routes.map((route, index) => {
    const total = RISK_LEVELS.reduce((sum, level) => sum + route.summary.milesByRisk[level.id], 0) || 1;
    const riskGradient = RISK_LEVELS.reduce<{ stops: string[]; position: number }>((result, level) => {
      const miles = route.summary.milesByRisk[level.id];
      if (miles <= 0) return result;
      const end = result.position + (miles / total) * 100;
      result.stops.push(`${level.color} ${result.position.toFixed(1)}% ${end.toFixed(1)}%`);
      result.position = end;
      return result;
    }, { stops: [], position: 0 }).stops.join(", ");
    const alertCount = route.checkpoints.filter((point) => point.risk === "high" || point.risk === "severe" || point.risk === "no_travel").length;
    const descriptor = route.tags.includes("recommended") ? "Recommended" : route.tags.includes("fastest") ? "Fastest" : "Alternate";
    return <button type="button" className={`route ${selectedId === route.id ? "selected" : ""}`} style={{ "--route-color": ROUTE_COLORS[index % ROUTE_COLORS.length] } as CSSProperties} key={route.id} aria-pressed={selectedId === route.id} onClick={() => onSelect(route.id)} aria-label={`${route.label}, ${route.distanceMi.toFixed(0)} miles, ${route.summary.noTravelCount ? `contains ${route.summary.noTravelCount} No Travel checkpoints` : "no No Travel conditions"}`}>
      <span className="route-top">
        <i className="route-letter">{route.label}</i>
        <strong>Route {route.label}</strong>
        <span className={`route-type${route.tags.includes("recommended") ? " recommended" : ""}`}>{descriptor}</span>
      </span>
      <span className="route-meta">
        <span><b>{route.distanceMi.toFixed(0)}</b> mi, {Math.floor(route.durationMin / 60)}h {Math.round(route.durationMin % 60)}m</span>
        <span>ETA {formatTimeUtc(route.eta)}</span>
      </span>
      <i className="riskbar" style={{ background: `linear-gradient(90deg,${riskGradient || "#6ba984 0 100%"})` }} aria-label="Distance by risk level" />
      <span className="route-note">
        <span>{RISK_LEVELS.slice(0, 4).map(({ id, label }) => `${route.summary.milesByRisk[id].toFixed(0)} ${label.toLowerCase()}`).join(", ")} mi</span>
        <span>{alertCount} alerts</span>
      </span>
      <span className="route-footer">Avg risk <strong>{route.summary.avgRisk.toFixed(1)}/4{route.summary.worst ? `, ${riskLabel(route.summary.worst.risk)} peak` : ""}</strong></span>
      {route.summary.noTravelCount > 0 && <span className="no-travel-count">No Travel: {route.summary.noTravelCount} checkpoints</span>}
      {route.tags.includes("recommended") && <span className="route-reason">{plan.recommendationReason}</span>}
    </button>;
  })}</div>;
}
