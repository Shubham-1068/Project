import type { Analysis, Heatmap, Point } from "../types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export class ApiError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const payload: { error?: { code?: unknown; message?: unknown } } | null = await response.json().catch(() => null);
    const message = typeof payload?.error?.message === "string"
      ? payload.error.message
      : `Request failed (${response.status})`;
    const code = typeof payload?.error?.code === "string" ? payload.error.code : "";
    throw new ApiError(message, code);
  }
  return response.json();
}

export function geocode(q: string) {
  return request<Point[]>(`/api/geocode?q=${encodeURIComponent(q)}`);
}

export interface AnalyzeTripRequest {
  origin: Point;
  destination: Point;
  departure: string;
  load_lb: number;
  interval_mi: number;
  allow_long_routes?: boolean;
}

export function analyzeTrip(body: AnalyzeTripRequest) {
  return request<Analysis>("/api/trips/analyze", { method: "POST", body: JSON.stringify(body) });
}

export function fetchHeatmap(routes: GeoJSON.LineString["coordinates"][], load_lb: number) {
  return request<Heatmap>("/api/heatmap", {
    method: "POST",
    body: JSON.stringify({ routes, load_lb }),
  });
}

export function fetchTrip(id: string) {
  return request<Analysis>(`/api/trips/${id}`);
}
