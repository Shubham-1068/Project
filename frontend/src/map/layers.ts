export const RISK_COLORS: Record<number, string> = {
  0: "#16a34a",
  1: "#eab308",
  2: "#f97316",
  3: "#dc2626",
  4: "#111827",
};

export function buildWeatherWeightExpression(kind: "rain" | "snow" | "wind", hour: number): unknown[] {
  const stops = kind === "rain"
    ? [0, 0, 0.01, 0.25, 0.05, 0.42, 0.1, 0.6, 0.25, 0.82, 0.5, 1]
    : kind === "snow"
      ? [0, 0, 0.05, 0.2, 0.25, 0.4, 0.5, 0.6, 1, 0.82, 2, 1]
      : [0, 0, 0.5, 0.2, 2, 0.32, 5, 0.46, 10, 0.62, 20, 0.74, 30, 0.84, 45, 0.93, 60, 1];
  const property = kind === "rain" ? "r" : kind === "snow" ? "s" : "w";
  return [
    "interpolate", ["linear"], ["get", `${property}${hour}`],
    ...stops,
  ];
}
