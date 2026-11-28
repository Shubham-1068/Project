import { describe, expect, it } from "vitest";

import type { Analysis, Heatmap } from "../types";
import { toUiHeatmap, toUiPlan } from "./adapters";

const analysis: Analysis = {
  trip_id: null,
  computed_at: "2026-11-27T09:00:00Z",
  inputs: {
    origin: { lat: 41.8, lon: -87.6, label: "Chicago, IL" },
    destination: { lat: 36.1, lon: -86.7, label: "Nashville, TN" },
    departure_utc: "2026-11-27T10:00:00Z",
    load_lb: 38000,
    interval_mi: 25,
  },
  recommended_route_id: "r1",
  reason: "Lowest weather risk.",
  warnings: [],
  routes: [{
    id: "r1",
    rank: 1,
    label: "Route A",
    distance_mi: 470,
    duration_min: 420,
    arrival_utc: "2026-11-27T17:00:00Z",
    geometry: { type: "LineString", coordinates: [[-87.6, 41.8], [-86.7, 36.1]] },
    summary: {
      miles_by_level: { low: 470, moderate: 0, high: 0, severe: 0, no_travel: 0 },
      avg_risk: 1,
      max_level: "low",
      has_no_travel: false,
      clamped_count: 0,
    },
    checkpoints: [],
  }],
};

describe("UI adapters", () => {
  it("converts the backend 1–5 average to the UI 0–4 scale", () => {
    expect(toUiPlan({ ...analysis, routes: [{ ...analysis.routes[0], summary: { ...analysis.routes[0].summary, avg_risk: 3.5 } }] }).routes[0].summary.avgRisk).toBe(2.5);
  });

  it("preserves hourly heatmap indexes and unavailable values", () => {
    const heatmap: Heatmap = {
      base_time_utc: "2026-11-27T09:00:00Z",
      hours: 3,
      geojson: {
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          geometry: { type: "Point", coordinates: [-87.6, 41.8] },
          properties: { h0: 0, h2: 2 },
        }],
      },
    };

    expect(toUiHeatmap(heatmap).points[0].overall).toEqual([0, null, 2]);
  });
});
