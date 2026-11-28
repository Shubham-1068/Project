import { RISK_LEVELS, ROUTE_COLORS } from "../lib/risk";

export function Legend() {
  return (
    <div className="legend">
      <div className="legend-title">Weather risk</div>
      {RISK_LEVELS.map(({ id, label, color, icon }) => (
        <span key={id}>
          <i className={`risk-icon risk-${id}`} style={{ background: color }}>{icon}</i>
          {label}
        </span>
      ))}
      <div className="legend-title">Route identity</div>
      {ROUTE_COLORS.map((color, index) => <span key={color}><i className="route-identity" style={{ background: color }} />Route {"ABC"[index]}</span>)}
    </div>
  );
}
