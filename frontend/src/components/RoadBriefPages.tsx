import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronRight, HelpCircle, Home, Menu, Route as RouteIcon, TrendingUp, X } from "lucide-react";
import { fetchTrip } from "../api/client";
import { formatTimeUtc } from "../lib/helpers";
import { RISK_LEVELS, RISK_THRESHOLDS, riskLabel } from "../lib/risk";
import { TripForm } from "./TripForm";

export function RoadBriefHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="brickwise-header">
            <Link className="brickwise-brand" to="/" aria-label="RoadBrief home"><img className="brickwise-mark" src="/roadbrief-logo.svg" alt="" aria-hidden="true" /><span className="brickwise-brand-name">ROADBRIEF<small>TRUCK NAVIGATION &amp; ROUTING</small></span></Link>
            <nav className="brickwise-nav brickwise-desktop-nav" aria-label="Main navigation">
              <NavLink className={({ isActive }) => isActive ? "is-current" : ""} to="/" end>Home</NavLink>
              <NavLink className={({ isActive }) => isActive ? "is-current" : ""} to="/plan">Route planner</NavLink>
              <NavLink className={({ isActive }) => isActive ? "is-current" : ""} to="/docs">Docs</NavLink>
            </nav>
            <div className="planner-header home-workspace-nav">
              <button
                className="nav-toggle"
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileMenuOpen}
                aria-controls="roadbrief-mobile-nav"
                onClick={() => setMobileMenuOpen((open) => !open)}
              >
                {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              </button>
              <nav id="roadbrief-mobile-nav" className={`workspace-menu${mobileMenuOpen ? " open" : ""}`} aria-label="Workspace navigation">
                <div className="app-menu-links">
                  <NavLink className="app-menu-item" to="/" end onClick={() => setMobileMenuOpen(false)}><Home className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" /><span>Home</span></NavLink>
                  <NavLink className="app-menu-item" to="/plan" onClick={() => setMobileMenuOpen(false)}><RouteIcon className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" /><span>Route planner</span></NavLink>
                  <NavLink className="app-menu-item" to="/docs" onClick={() => setMobileMenuOpen(false)}><HelpCircle className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" /><span>Docs</span></NavLink>
                </div>
              </nav>
            </div>
    </header>
  );
}

export function RoadBriefHome() {
  const navigate = useNavigate();
  const mapZoom = 7;
  const tileScale = 2 ** mapZoom;
  const centerX = Math.floor(((-86.15 + 180) / 360) * tileScale);
  const latitude = (39.8 * Math.PI) / 180;
  const centerY = Math.floor(((1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2) * tileScale);
  const mapTiles = Array.from({ length: 48 }, (_, index) => ({
    x: centerX - 6 + (index % 12),
    y: centerY - 2 + Math.floor(index / 12),
  }));

  function startTrip(origin: { lat: number; lon: number; label?: string }, destination: { lat: number; lon: number; label?: string }, departure: string, loadLb: number, interval: number) {
    const pointValue = (point: typeof origin) => `${point.lat},${point.lon}|${encodeURIComponent(point.label || "")}`;
    const params = new URLSearchParams({ o: pointValue(origin), d: pointValue(destination), t: departure, w: String(loadLb), i: String(interval) });
    navigate(`/plan?${params.toString()}`);
  }

  return (
    <section className="page active" id="page-home">
      <div className="wrap brickwise-wrap">
        <div className="brickwise-frame">
          <RoadBriefHeader />

          <section className="brickwise-hero" id="home">
            <div className="brickwise-map-image" aria-hidden="true">
              <div className="brickwise-map-tiles">
                {mapTiles.map((tile) => <img key={`${tile.x}-${tile.y}`} src={`https://tile.openstreetmap.org/${mapZoom}/${tile.x}/${tile.y}.png`} alt="" loading="lazy" />)}
              </div>
            </div>
            <div className="brickwise-hero-copy">
              <h1>Compare the route,<br />not just the ETA.</h1>
              <p className="brickwise-hero-note">See forecast risk at each checkpoint, compare drive times,<br className="desktop-break" /> and share a clear trip brief.</p>
              <div className="brickwise-home-form"><TripForm onSubmit={startTrip} loading={false} buttonText="Compare routes" /></div>
            </div>
            <span className="brickwise-map-label map-city-chicago">Chicago</span>
            <span className="brickwise-map-label map-city-indianapolis">Indianapolis</span>
            <span className="brickwise-map-label map-city-nashville">Nashville</span>
            <span className="brickwise-map-credit">&copy; OpenStreetMap contributors</span>
            <div className="brickwise-map-marker marker-one" aria-label="Origin: Chicago"><i /></div>
            <div className="brickwise-map-marker marker-two" aria-label="Route checkpoint"><i /></div>
            <div className="brickwise-map-marker marker-three" aria-label="Route checkpoint"><i /></div>
            <div className="brickwise-map-marker marker-four" aria-label="Destination: Nashville"><i /></div>
          </section>

          <section className="brickwise-stats" aria-label="Trip planning highlights">
            <div><strong>472 mi</strong><span>Sample route<br />distance</span></div>
            <div><strong>3</strong><span>Route<br />alternatives</span></div>
            <div><strong>48 h</strong><span>Forecast<br />window</span></div>
            <div><strong>25 mi</strong><span>Sample checkpoint<br />spacing</span></div>
          </section>

          <section className="brickwise-about" id="about">
            <div className="brickwise-about-copy">
              <p className="brickwise-section-kicker">A clearer trip, from start to finish</p>
              <h2>Know what lies ahead before you hit the road.</h2>
              <p>Compare route options with weather at estimated arrival times. Share a concise handoff with drivers and dispatch.</p>
              <Link to="/plan" className="brickwise-dark-button">Open route planner <ChevronRight size={15} aria-hidden="true" /></Link>
            </div>
            <div className="brickwise-benefits">
              <article className="brickwise-benefit">
                <div className="brickwise-search-demo"><span>ROUTE A <b>Recommended</b></span><i>472 mi</i></div>
                <h3>Compare route options</h3>
                <p>Review alternatives by travel time, distance, and forecast risk.</p>
              </article>
              <article className="brickwise-benefit">
                <span className="brickwise-shield">48h</span>
                <h3>Weather at arrival time</h3>
                <p>See wind, rain, and snow estimates at route checkpoints.</p>
              </article>
              <article className="brickwise-benefit brickwise-invest">
                <div className="brickwise-growth"><span><TrendingUp size={12} aria-hidden="true" /> 3 routes</span><i /></div>
                <h3>Check the corridor</h3>
                <p>Compare checkpoint conditions along the full trip.</p>
              </article>
              <article className="brickwise-benefit brickwise-mini-property">
                <div className="brickwise-handoff-art" aria-hidden="true"><span>DRIVER HANDOFF</span><b>Chicago, IL <ArrowRight size={14} aria-hidden="true" /> Nashville, TN</b></div>
                <div><strong>One clear trip brief</strong><small>Route, ETA, checkpoints, and alerts</small></div>
              </article>
            </div>
          </section>
        </div>
        <footer className="brickwise-footer" id="contact">
          <div className="brickwise-footer-brand"><img className="brickwise-mark" src="/roadbrief-logo.svg" alt="" aria-hidden="true" /><span><b>ROADBRIEF</b><small>TRUCK NAVIGATION &amp; ROUTING</small></span></div>
          <p>Compare routes with forecast conditions along the way. Forecasts are estimates, confirm official conditions before dispatch.</p>
          <nav aria-label="Footer navigation"><Link to="/plan">Route planner</Link><Link to="/docs">Docs</Link></nav>
          <small className="brickwise-copyright">© 2026 RoadBrief</small>
        </footer>
      </div>
    </section>
  );
}

function TripPageState({ title, message, section = "Trip brief" }: { title: string; message: string; section?: string }) {
  return <section className="page active" id="page-trip">
    <div className="wrap">
      <div className="crumb">Trip desk / {section}</div>
      <div className="head"><div><h1>{title}</h1><p>{message}</p></div></div>
      <article className="card section"><Link className="btn primary" to="/plan">Open trip desk</Link></article>
    </div>
  </section>;
}

function useTripSnapshot() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const snapshot = useQuery({ queryKey: ["trip", id], queryFn: () => fetchTrip(id || ""), enabled: Boolean(id) });
  const analysis = snapshot.data;
  const requestedRouteId = searchParams.get("r") || analysis?.recommended_route_id;
  const route = analysis?.routes.find((item) => item.id === requestedRouteId) ?? analysis?.routes[0];
  return { id, snapshot, analysis, route };
}

export function TripBriefPage() {
  const { id, snapshot, analysis, route } = useTripSnapshot();
  if (!id) return <TripPageState title="Trip brief" message="Open a saved trip from the trip desk to view its handoff details." />;
  if (snapshot.isPending) return <TripPageState title="Loading trip brief" message="Retrieving the saved trip analysis." />;
  if (snapshot.error) return <TripPageState title="Trip brief unavailable" message={snapshot.error.message} />;
  if (!analysis || !route) return <TripPageState title="No route data" message="This saved trip does not contain route results." />;
  return (
    <section className="page active" id="page-trip">
      <div className="wrap">
        <div className="crumb">Trip desk / Trip brief</div>
        <div className="head">
          <div><h1>Trip brief</h1><p>{analysis.inputs.origin.label || `${analysis.inputs.origin.lat.toFixed(3)}, ${analysis.inputs.origin.lon.toFixed(3)}`} to {analysis.inputs.destination.label || `${analysis.inputs.destination.lat.toFixed(3)}, ${analysis.inputs.destination.lon.toFixed(3)}`}</p></div>
          <button className="btn primary" type="button" onClick={() => window.print()}>Print or save PDF</button>
        </div>
        <div className="subgrid">
          <article className="card section">
            <h2>Route {route.label}</h2>
            <p>{analysis.reason}</p>
            <div className="stats">
              <div className="stat"><b>{route.distance_mi.toFixed(0)} mi</b><small>Route distance</small></div>
              <div className="stat"><b>{Math.floor(route.duration_min / 60)}h {Math.round(route.duration_min % 60)}m</b><small>Estimated driving time</small></div>
              <div className="stat"><b>{formatTimeUtc(route.arrival_utc)}</b><small>Estimated arrival</small></div>
            </div>
            <h2>Recommendation</h2>
            <p>{route.id === analysis.recommended_route_id ? "This route is recommended by the trip analysis." : `The analysis recommends Route ${analysis.routes.find((item) => item.id === analysis.recommended_route_id)?.label ?? "—"}.`}</p>
            {analysis.warnings.map((warning) => <div className="callout" key={warning}>{warning}</div>)}
          </article>
          <aside className="card section">
            <h2>Trip details</h2>
            <p>Departure: {formatTimeUtc(analysis.inputs.departure_utc)}</p>
            <p>Load weight: {analysis.inputs.load_lb.toLocaleString()} lb</p>
            <p>Weather checks: every {analysis.inputs.interval_mi} mi</p>
            <p>Analysis updated: {formatTimeUtc(analysis.computed_at)}</p>
            <Link className="btn full" to={`/trip/${id}/checkpoints?r=${encodeURIComponent(route.id)}`}>Review checkpoints</Link>
          </aside>
        </div>
      </div>
    </section>
  );
}

export function CheckpointsPage() {
  const { id, snapshot, analysis, route } = useTripSnapshot();
  if (!id) return <TripPageState title="Route checkpoints" section="Route checkpoints" message="Open a saved trip from the trip desk to view its analyzed checkpoints." />;
  if (snapshot.isPending) return <TripPageState title="Loading checkpoints" section="Route checkpoints" message="Retrieving the saved trip analysis." />;
  if (snapshot.error) return <TripPageState title="Checkpoints unavailable" section="Route checkpoints" message={snapshot.error.message} />;
  if (!analysis || !route) return <TripPageState title="No checkpoint data" section="Route checkpoints" message="This saved trip does not contain route results." />;
  return (
    <section className="page active" id="page-checkpoints">
      <div className="wrap">
        <div className="crumb">Trip desk / Route detail</div>
        <div className="head">
          <div><h1>Route {route.label} checkpoints</h1><p>Forecast values are associated with the estimated arrival time at each checkpoint.</p></div>
          <Link className="btn" to={`/trip/${id}/brief?r=${encodeURIComponent(route.id)}`}>Back to trip brief</Link>
        </div>
        <div className="subgrid">
          <article className="card section">
            <h2>{route.checkpoints.length} checkpoints · every {analysis.inputs.interval_mi} mi</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Checkpoint</th><th>Route mile</th><th>ETA</th><th>Wind gust</th><th>Rain</th><th>Snow</th><th>Risk</th></tr></thead>
                <tbody>{route.checkpoints.map((point) => (
                  <tr key={point.index}><td>{point.lat.toFixed(3)}, {point.lon.toFixed(3)}</td><td>{point.mile.toFixed(0)}</td><td>{formatTimeUtc(point.eta_utc)}</td><td>{point.wind_gust_mph.toFixed(0)} mph</td><td>{point.rain_in_hr.toFixed(2)} in/hr</td><td>{point.snow_in_hr.toFixed(2)} in/hr</td><td><span className={`risk-pill risk-${point.final_level}`}>{riskLabel(point.final_level)}</span></td></tr>
                ))}</tbody>
              </table>
            </div>
          </article>
          <aside className="card section">
            <h2>Risk rules</h2>
            <p>Classify each weather measure separately; route risk uses the highest applicable condition at a checkpoint.</p>
            <div className="table-wrap">
              <table className="table rules-table">
                <thead><tr><th>Level</th><th>Wind mph</th></tr></thead>
                <tbody><tr><td>Low</td><td>&lt;25</td></tr><tr><td>Moderate</td><td>25–34</td></tr><tr><td>High</td><td>35–44</td></tr><tr><td>Severe</td><td>45–54</td></tr><tr><td>No travel</td><td>≥55</td></tr></tbody>
              </table>
            </div>
            <div className="callout">Rain: &lt;0.10 low; 0.10–0.25 moderate; 0.25–0.50 high; 0.50–1.00 severe; &gt;1.00 no travel (in/hr). Snow: &lt;0.5 low; 0.5–1 moderate; 1–2 high; 2–3 severe; &gt;3 no travel (in/hr).</div>
            <p className="notice">Load overrides: wind ≥55 mph = no travel at any load. Wind 45–54 mph with load &gt;30,000 lb = no travel. Wind 35–44 mph with load &gt;40,000 lb = severe.</p>
          </aside>
        </div>
      </div>
    </section>
  );
}

export function DocumentationPage() {
  return (
    <section className="page active docs-page" id="page-docs">
      <RoadBriefHeader />
      <div className="wrap docs-wrap">
        <div className="docs-heading">
          <div><p className="crumb">RoadBrief documentation</p><h1>Plan with weather in view.</h1><p>How to compare routes, read forecast risk, and prepare a clear trip handoff.</p></div>
          <Link className="btn primary" to="/plan">Open route planner</Link>
        </div>
        <div className="docs-layout">
          <aside className="docs-toc" aria-label="On this page">
            <strong>On this page</strong>
            <a href="#getting-started">Getting started</a>
            <a href="#route-options">Compare route options</a>
            <a href="#weather-checkpoints">Weather checkpoints</a>
            <a href="#risk-scoring">Risk scoring</a>
            <a href="#trip-briefs">Trip briefs</a>
            <a href="#limits">Data and limitations</a>
          </aside>
          <article className="docs-article">
            <section id="getting-started" className="docs-section">
              <h2>Getting started</h2>
              <p>Open the route planner and enter an origin, destination, departure time, and load weight. Choose checkpoint spacing, then compare the available routes.</p>
              <p>Route geometry and travel time come from the routing provider. Weather estimates are sampled along each route at estimated arrival times.</p>
              <Link className="docs-inline-link" to="/plan">Start a route comparison</Link>
            </section>
            <section id="route-options" className="docs-section">
              <h2>Compare route options</h2>
              <p>Each route shows its distance, estimated drive time, arrival time, checkpoint risk, and alerts. Select a route to show its weather gradient on the map. Use the forecast-time control to inspect conditions at different hours.</p>
              <p>Drive times are estimates and do not account for every truck restriction, stop, or operational delay.</p>
            </section>
            <section id="weather-checkpoints" className="docs-section">
              <h2>Weather checkpoints</h2>
              <p>RoadBrief samples forecast conditions at regular intervals along a route. Select 10, 25, or 50 miles in the route preferences. The system estimates when the vehicle reaches each checkpoint and uses the forecast for that time.</p>
              <p>The map gradient summarizes wind, rain, and snow intensity along the selected route. Checkpoint markers show the individual readings used in the route assessment.</p>
            </section>
            <section id="risk-scoring" className="docs-section">
              <h2>Risk scoring</h2>
              <p>Wind gusts, rain, and snow are classified separately. The checkpoint’s base risk is the highest level reached by any of the three measures; load-weight rules can raise it further.</p>
              <div className="table-wrap docs-risk-table"><table className="table"><thead><tr><th>Measure</th>{RISK_LEVELS.map((level) => <th key={level.id}>{level.label}</th>)}</tr></thead><tbody>{RISK_THRESHOLDS.map((row) => <tr key={row.condition}><th>{row.condition}</th>{row.values.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody></table></div>
              <p>Load adjustments: wind of 55 mph or more is No Travel at any load. At loads above 30,000 lb, wind from 45–54 mph becomes No Travel. At loads above 40,000 lb, wind from 35–44 mph becomes Severe.</p>
              <p>Routes are ranked in this order: fewest Severe miles, fewest High miles, lowest average risk, then shortest travel time. No Travel remains a displayed risk level and contributes to average risk, but it is not a separate ranking key.</p>
            </section>
            <section id="trip-briefs" className="docs-section">
              <h2>Trip briefs</h2>
              <p>After comparing routes, open the trip brief to review the selected route, recommendation, estimated arrival, and trip details. Use print or save as PDF to prepare a handoff.</p>
              <p>From a saved trip brief, open its checkpoint report to review the estimated arrival time and weather values for each point.</p>
            </section>
            <section id="limits" className="docs-section">
              <h2>Data and limitations</h2>
              <p>Weather values are forecasts and can change. Conditions between checkpoints or after the forecast window may differ from the displayed estimate. RoadBrief is a planning aid, not turn-by-turn navigation or legal-compliance guidance.</p>
              <p>Confirm official weather alerts, road restrictions, equipment limits, and carrier policies before dispatch.</p>
            </section>
            <aside className="docs-callout"><strong>Need to plan a trip?</strong><Link to="/plan">Open the route planner</Link></aside>
          </article>
        </div>
      </div>
    </section>
  );
}
