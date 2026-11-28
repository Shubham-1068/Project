import type { LevelName } from "../types";

export const RISK_LEVELS: { id: LevelName; label: string; color: string; icon: string }[] = [
  { id: "low", label: "Low", color: "#267b55", icon: "✓" },
  { id: "moderate", label: "Moderate", color: "#a97916", icon: "−" },
  { id: "high", label: "High", color: "#bb651c", icon: "△" },
  { id: "severe", label: "Severe", color: "#c14942", icon: "⚠" },
  { id: "no_travel", label: "No Travel", color: "#802e2b", icon: "⊘" },
];

export const RISK_THRESHOLDS = [
  { condition: "Wind (mph)", values: ["<25", "25–34", "35–44", "45–54", "≥55"] },
  { condition: "Rain (in/hr)", values: ["<0.10", "0.10–0.25", "0.25–0.50", "0.50–1.00", ">1.00"] },
  { condition: "Snow (in/hr)", values: ["<0.5", "0.5–1.0", "1.0–2.0", "2.0–3.0", ">3.0"] },
];

export const ROUTE_COLORS = ["#2868e8", "#16835d", "#7457a6"];

export function riskLabel(level: LevelName) {
  return RISK_LEVELS.find((item) => item.id === level)?.label ?? "Unavailable";
}
