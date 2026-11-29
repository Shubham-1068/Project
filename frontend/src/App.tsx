import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { QueryClient, QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { Clock3, CloudRain, HelpCircle, Home, MapPin, Maximize2, Menu, Route as RouteIcon, X } from "lucide-react";
import { TripForm } from "./components/TripForm";
import { RouteCards } from "./components/RouteCards";
import { HeatmapSlider } from "./components/HeatmapSlider";
import { RouteDetail } from "./components/RouteDetail";
import { ApiError, analyzeTrip, fetchHeatmap, fetchTrip } from "./api/client";
import type { AnalyzeTripRequest } from "./api/client";
import { CheckpointsPage, DocumentationPage, RoadBriefHome, TripBriefPage } from "./components/RoadBriefPages";
import type { Analysis, Heatmap, Point } from "./types";
import { ROUTE_COLORS } from "./lib/risk";
import { toUiPlan } from "./lib/adapters";
import "./RoadBrief.css";
import "./RoadBriefIntegration.css";
import "./RoadBriefDesign.css";
import "./RoadBriefPolish.css";
import "./MobileExperience.css";

const MapView = lazy(() => import("./components/MapView").then(({ MapView: Component }) => ({ default: Component })));

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30 * 60 * 1000, retry: false }, mutations: { retry: false } } });
const WAKE_WARNING_TOAST_ID = "analysis-wake-warning";

function MenuGlyph({ name }: { name: string }) {
  if (name === "home") return <Home className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" />;
  if (name === "help") return <HelpCircle className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" />;
  return <RouteIcon className="app-menu-icon" size={15} strokeWidth={1.75} aria-hidden="true" />;
}

function TripPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const snapshot = useQuery({ queryKey: ["trip", id], queryFn: () => fetchTrip(id || ""), enabled: Boolean(id) });
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [heatmap, setHeatmap] = useState<Heatmap | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState(searchParams.get("r") || "");
  const [hour, setHour] = useState(Math.max(0, Math.min(48, Number(searchParams.get("h") || 0))));
  const [showWeather, setShowWeather] = useState(true);
  const [showCheckpoints, setShowCheckpoints] = useState(true);
  const [fullscreenRoutesOpen, setFullscreenRoutesOpen] = useState(false);
  const [fullscreenTimelineOpen, setFullscreenTimelineOpen] = useState(false);
  const [heatError, setHeatError] = useState("");
  const [heatLoading, setHeatLoading] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [longRouteConfirmation, setLongRouteConfirmation] = useState<{ body: AnalyzeTripRequest; message: string } | null>(null);
  const restoredQuery = useRef(false);
  const longRouteDialog = useRef<HTMLDialogElement>(null);
  const notifiedWarnings = useRef(new Set<string>());

  useEffect(() => {
    const dialog = longRouteDialog.current;
    if (longRouteConfirmation && dialog && !dialog.open) dialog.showModal();
  }, [longRouteConfirmation]);

  function notify(message: string) {
    toast(message, { className: "roadbrief-toast" });
  }

  useEffect(() => {
    if (!fullscreen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setFullscreen(false); };
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [fullscreen]);

  useEffect(() => {
    if (fullscreen) return;
    setFullscreenRoutesOpen(false);
    setFullscreenTimelineOpen(false);
  }, [fullscreen]);

  useEffect(() => {
    if (snapshot.data) {
      setAnalysis(snapshot.data);
      setSelectedRouteId(snapshot.data.recommended_route_id);
      void loadHeatmap(snapshot.data);
    }
  }, [snapshot.data]);

  async function loadHeatmap(current: Analysis) {
    setHeatLoading(true);
    setHeatError("");
    try {
      const routes = current.routes.map((route) => (route.geometry as GeoJSON.LineString).coordinates);
      setHeatmap(await fetchHeatmap(routes, current.inputs.load_lb));
    } catch (error) {
      setHeatError(error instanceof Error ? error.message : "Heatmap could not be loaded.");
    } finally {
      setHeatLoading(false);
    }
  }

  const analyzeMutation = useMutation({
    mutationFn: (body: AnalyzeTripRequest) => analyzeTrip(body),
    onMutate: () => {
      return window.setTimeout(() => {
        toast("The analysis service is taking longer than usual.", {
          id: WAKE_WARNING_TOAST_ID,
          className: "roadbrief-toast",
          duration: 8000,
        });
      }, 8000);
    },
    onSuccess: (result, _variables, timer) => {
      window.clearTimeout(timer);
      toast.dismiss(WAKE_WARNING_TOAST_ID);
      setAnalysis(result);
      setHeatmap(null);
      const requestedRoute = searchParams.get("r");
      setSelectedRouteId(result.routes.some((route) => route.id === requestedRoute) ? requestedRoute! : result.recommended_route_id);
      setHour(Math.max(0, Math.min(48, Number(searchParams.get("h") || 0))));
      void loadHeatmap(result);
    },
    onError: (error, body, timer) => {
      window.clearTimeout(timer);
      toast.dismiss(WAKE_WARNING_TOAST_ID);
      if (error instanceof ApiError && error.code === "long_route_confirmation_required") {
        setLongRouteConfirmation({ body, message: error.message });
      }
    },
  });

  useEffect(() => {
    if (id || restoredQuery.current) return;
    const parsePoint = (value: string | null): Point | null => {
      if (!value) return null;
      const [coordinates, label] = value.split("|");
      const [lat, lon] = (coordinates || "").split(",").map(Number);
      return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, label: label ? decodeURIComponent(label) : "" } : null;
    };
    const origin = parsePoint(searchParams.get("o"));
    const destination = parsePoint(searchParams.get("d"));
    const departure = searchParams.get("t");
    const loadLb = Number(searchParams.get("w"));
    const interval = Number(searchParams.get("i") || 25);
    if (!origin || !destination || !departure || !Number.isFinite(loadLb)) return;
    restoredQuery.current = true;
    analyzeMutation.mutate({ origin, destination, departure, load_lb: loadLb, interval_mi: [10, 25, 50].includes(interval) ? interval : 25 });
  }, [id, searchParams]);

  function submit(origin: Point, destination: Point, departure: string, loadLb: number, interval: number) {
    setLongRouteConfirmation(null);
    setAnalysis(null);
    setHeatmap(null);
    analyzeMutation.mutate({ origin, destination, departure, load_lb: loadLb, interval_mi: interval });
  }

  function continueLongRoute() {
    if (!longRouteConfirmation) return;
    const { body } = longRouteConfirmation;
    setLongRouteConfirmation(null);
    analyzeMutation.mutate({ ...body, allow_long_routes: true });
  }

  function showRecentTrips() {
    const details = document.querySelector<HTMLDetailsElement>(".recent-trips");
    if (!details) {
      notify("Open the trip planner to manage recent trips.");
      return;
    }
    if (!details.closest(".advanced")?.classList.contains("open")) {
      document.querySelector<HTMLButtonElement>(".advance")?.click();
    }
    window.setTimeout(() => {
      details.open = true;
      details.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 0);
  }

  const displayAnalysis = analysis;
  const uiPlan = displayAnalysis ? toUiPlan(displayAnalysis) : null;
  const selectedRoute = displayAnalysis?.routes.find((route) => route.id === selectedRouteId) ?? displayAnalysis?.routes[0];
  useEffect(() => {
    if (!displayAnalysis) return;
    for (const warning of displayAnalysis.warnings) {
      const key = `${displayAnalysis.trip_id ?? displayAnalysis.computed_at}:${warning}`;
      if (notifiedWarnings.current.has(key)) continue;
      notifiedWarnings.current.add(key);
      toast(warning, {
        id: key,
        className: "roadbrief-toast",
        duration: 8000,
      });
    }
  }, [displayAnalysis]);
  useEffect(() => {
    if (!displayAnalysis) return;
    const next = new URLSearchParams(searchParams);
    next.set("o", `${displayAnalysis.inputs.origin.lat},${displayAnalysis.inputs.origin.lon}|${encodeURIComponent(displayAnalysis.inputs.origin.label || "")}`);
    next.set("d", `${displayAnalysis.inputs.destination.lat},${displayAnalysis.inputs.destination.lon}|${encodeURIComponent(displayAnalysis.inputs.destination.label || "")}`);
    next.set("t", displayAnalysis.inputs.departure_utc);
    next.set("w", String(displayAnalysis.inputs.load_lb));
    next.set("r", selectedRouteId || displayAnalysis.recommended_route_id);
    next.set("h", String(hour));
    setSearchParams(next, { replace: true });
  }, [displayAnalysis, selectedRouteId, hour]);
  const routeTitle = selectedRoute
    ? `${selectedRoute.label}, ${selectedRoute.distance_mi.toFixed(0)} mi, ${Math.floor(selectedRoute.duration_min / 60)}h ${Math.round(selectedRoute.duration_min % 60)}m`
    : "Select a trip to display";
  const forecastTime = heatmap
    ? new Date(new Date(heatmap.base_time_utc).getTime() + hour * 3_600_000)
    : null;
  const routeEmptyMessage = analyzeMutation.isPending
    ? "Comparing available routes…"
    : snapshot.isPending && id
      ? "Loading saved routes…"
      : displayAnalysis
        ? "No routes were returned for this trip."
        : "Submit trip details to compare available routes.";
  return (
    <section className="page active" id="page-plan">
      <div className="wrap">
        <div className="head planner-head">
          <h1 className="planner-title"><Link className="planner-title-home" to="/" aria-label="RoadBrief home"><img src="/roadbrief-logo.svg" alt="" aria-hidden="true" /></Link>Route planner</h1>
          <div className="head-actions">
            {id && displayAnalysis && <span className="snapshot">Saved snapshot: {new Date(displayAnalysis.computed_at).toLocaleString()}</span>}
            <button className="btn" type="button" onClick={showRecentTrips}>Recent trip</button>
            <button className="btn fullscreen-header-trigger" type="button" onClick={() => setFullscreen(true)}><Maximize2 size={14} aria-hidden="true" /> Full-screen map</button>
            {displayAnalysis?.trip_id
              ? <Link className="btn primary" to={`/trip/${displayAnalysis.trip_id}/brief?r=${encodeURIComponent(selectedRouteId)}`}>Open trip brief</Link>
              : <button className="btn primary" type="button" disabled>Open trip brief</button>}
          </div>
        </div>
        {analyzeMutation.isError && !(analyzeMutation.error instanceof ApiError && analyzeMutation.error.code === "long_route_confirmation_required") && <div className="banner error">{analyzeMutation.error.message}<button type="button" onClick={() => { if (analyzeMutation.variables) analyzeMutation.mutate(analyzeMutation.variables); }}>Retry</button></div>}
        {snapshot.isError && <div className="banner error">{snapshot.error.message}</div>}
        {heatError && <div className="banner error">Heatmap: {heatError}<button type="button" onClick={() => displayAnalysis && void loadHeatmap(displayAnalysis)}>Retry</button></div>}
        <div className="grid">
          <aside className="left">
            {!id && <section className="card form">
              <div className="card-title"><h2>Trip details</h2><span className="badge">New plan</span></div>
              <TripForm onSubmit={submit} loading={analyzeMutation.isPending} buttonText="Compare available routes" />
              <p className="notice">Forecasts are estimates; confirm official conditions and truck restrictions before dispatch.</p>
            </section>}
            <section className={`card routebox${!analyzeMutation.isPending && (!id || !snapshot.isPending) && (!displayAnalysis || displayAnalysis.routes.length === 0) ? " routebox-empty" : ""}`}>
              <div className="card-title"><h2>Route choices</h2><span className="badge">{displayAnalysis ? `${displayAnalysis.routes.length} options` : analyzeMutation.isPending ? "Comparing" : "No routes"}</span></div>
              {displayAnalysis && selectedRoute && uiPlan ? <>
                {selectedRoute.summary.has_no_travel && <Recommendation analysis={displayAnalysis} route={selectedRoute} onFindBetter={() => document.querySelector<HTMLInputElement>('input[type="datetime-local"]')?.focus()} />}
                <RouteCards plan={uiPlan} selectedId={selectedRouteId} onSelect={setSelectedRouteId} />
                <details className="route-detail-disclosure"><summary>Route details and risk profile</summary><RouteDetail analysis={displayAnalysis} route={selectedRoute} /></details>
              </> : <div className="route-empty" role="status">{routeEmptyMessage}</div>}
            </section>
          </aside>
          <section className={`map${fullscreen ? " fullscreen" : ""}`} id="tripMap" aria-label="Route map and forecast" tabIndex={-1}>
            {!fullscreen && <button
              className="map-fullscreen-trigger"
              type="button"
              aria-label="Open full-screen map"
              onClick={() => setFullscreen(true)}
            >
              <Maximize2 size={16} aria-hidden="true" />
            </button>}
            {fullscreen && <button className="btn fullscreen-exit" type="button" aria-label="Exit full screen" title="Exit full screen" onClick={() => setFullscreen(false)}><X size={16} aria-hidden="true" /></button>}
            {fullscreen && <div className={`floating-routes${fullscreenRoutesOpen ? " open" : ""}`}>
              <div className="card-title"><h2>Route choices</h2><span className="badge">{displayAnalysis ? "Select route" : "No routes"}</span></div>
              {displayAnalysis && uiPlan
                ? <RouteCards plan={uiPlan} selectedId={selectedRouteId} onSelect={(routeId) => { setSelectedRouteId(routeId); setFullscreenRoutesOpen(false); }} />
                : <div className="route-empty" role="status">{routeEmptyMessage}</div>}
            </div>}
            <Suspense fallback={<div className="map-canvas map-empty">Loading map…</div>}><MapView analysis={displayAnalysis} heatmap={heatmap} selectedRouteId={selectedRouteId} hour={hour} showWeather={showWeather} showCheckpoints={showCheckpoints} /></Suspense>
            {analyzeMutation.isPending && <div className="map-route-loading" role="status" aria-live="polite">
              <span className="map-route-spinner" aria-hidden="true" />
              <strong>Finding routes</strong>
              <small>Checking options and forecast conditions</small>
            </div>}
            <div className="maphead">
              <div><strong>{displayAnalysis ? <><span>{displayAnalysis.inputs.origin.label}</span> → <span>{displayAnalysis.inputs.destination.label}</span></> : "World map"}</strong><small>{displayAnalysis ? routeTitle : "OpenStreetMap · Plan a trip to see routes"}</small></div>
              <div><strong>{displayAnalysis ? `${displayAnalysis.routes.length} routes` : "Ready to plan"}</strong><small>{displayAnalysis ? "Provider-backed analysis" : "Enter trip details to begin"}</small></div>
            </div>
            {displayAnalysis && <div className={`timeline${fullscreenTimelineOpen ? " mobile-open" : ""}`}>
              {heatmap
                ? <><label htmlFor="forecast-hour"><span>Forecast time</span><output title={forecastTime?.toISOString()}>{`${hour}h · ${forecastTime?.toLocaleString([], { month: "short", day: "numeric", hour: "numeric" })}`}</output></label><HeatmapSlider baseTime={heatmap.base_time_utc} departure={displayAnalysis.inputs.departure_utc} hour={hour} onHour={setHour} /></>
                : <><strong>Forecast time</strong><small>{heatLoading ? "Loading forecast data…" : "Forecast data unavailable."}</small></>}
            </div>}
            {displayAnalysis && <>
            <div className="maptools">
              {fullscreen && <button className="mobile-fullscreen-control" type="button" title="Choose route" aria-label="Choose route" aria-expanded={fullscreenRoutesOpen} onClick={() => setFullscreenRoutesOpen((open) => !open)}><RouteIcon size={17} aria-hidden="true" /></button>}
              {fullscreen && <button className="mobile-fullscreen-control" type="button" title="Forecast time" aria-label="Show forecast time controls" aria-expanded={fullscreenTimelineOpen} onClick={() => setFullscreenTimelineOpen((open) => !open)}><Clock3 size={17} aria-hidden="true" /></button>}
              <button className={showWeather ? "active" : ""} type="button" title={heatmap ? "Weather layer" : "Forecast data unavailable"} aria-label="Toggle weather layer" aria-pressed={showWeather} disabled={!heatmap} onClick={() => setShowWeather((visible) => !visible)}><CloudRain size={17} aria-hidden="true" /></button>
              <button className={showCheckpoints ? "active" : ""} type="button" title="Checkpoint layer" aria-label="Toggle checkpoints" aria-pressed={showCheckpoints} onClick={() => setShowCheckpoints((visible) => !visible)}><MapPin size={17} aria-hidden="true" /></button>
            </div>
            <div className="legend weather-legend" aria-label="Weather forecast legend">
              <span className="weather-legend-title">Forecast intensity along selected route</span>
              <div className="weather-legend-row"><span>Intensity</span><i className="weather-ramp route-risk-ramp" aria-label="Lower to higher wind, rain, or snow intensity" /><span>Lower</span><span>Higher</span></div>
              <div className="weather-legend-key"><i className="linekey" /> Forecast gradient <i className="dotkey" /> Checkpoint readings</div>
              <span className="weather-legend-note">Zoom in for closer forecast detail.</span>
            </div>
            </>}
            {heatLoading && <div className="banner map-loading">Loading forecast layer…</div>}
          </section>
        </div>
      </div>
      {longRouteConfirmation && <dialog
        className="long-route-dialog"
        ref={longRouteDialog}
        aria-labelledby="long-route-title"
        onCancel={(event) => { event.preventDefault(); setLongRouteConfirmation(null); }}
      >
        <h2 id="long-route-title">Long route warning</h2>
        <p>{longRouteConfirmation.message}</p>
        <div className="long-route-actions">
          <button className="btn" type="button" onClick={() => setLongRouteConfirmation(null)}>Cancel</button>
          <button className="btn primary" type="button" onClick={continueLongRoute}>Continue anyway</button>
        </div>
      </dialog>}
    </section>
  );
}

function Recommendation({ analysis, route, onFindBetter }: { analysis: Analysis; route: Analysis["routes"][number]; onFindBetter: () => void }) {
  const fastest = [...analysis.routes].sort((a, b) => a.duration_min - b.duration_min)[0];
  const allUnsafe = analysis.routes.length > 0 && analysis.routes.every((item) => item.summary.has_no_travel);
  const delta = route.duration_min - fastest.duration_min;
  return <section className={`recommendation${allUnsafe ? " unsafe" : ""}`} aria-live="polite">
    <div className="recommendation-head"><span className="route-letter" style={{ background: ROUTE_COLORS[analysis.routes.indexOf(route) % ROUTE_COLORS.length] }}>{route.label.slice(-1)}</span><div><small>{allUnsafe ? "Departure alert" : "Recommended route"}</small><h4>{allUnsafe ? "No safe route at this departure time" : `${route.label} is recommended`}</h4></div></div>
    <p>{allUnsafe ? "Every route includes at least one No Travel checkpoint. Consider a different departure time." : `${analysis.reason}${delta > 0 ? ` ${route.label} is not the fastest; it adds ${Math.floor(delta / 60)}h ${Math.round(delta % 60)}m versus ${fastest.label}.` : " This is also the fastest route."}`}</p>
    <div className="recommendation-stats"><span><small>ETA</small><b>{new Date(route.arrival_utc).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</b></span><span><small>Drive time</small><b>{Math.floor(route.duration_min / 60)}h {Math.round(route.duration_min % 60)}m</b></span><span><small>vs fastest</small><b>{delta === 0 ? "Fastest" : `+${Math.round(delta)} min`}</b></span></div>
    {allUnsafe && <button type="button" className="better-departure" onClick={onFindBetter}>Find a better departure time</button>}
  </section>;
}

function SiteHeader({ plannerPage, homePage }: { plannerPage: boolean; homePage: boolean }) {
  const [navOpen, setNavOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setNavOpen(false);

  useEffect(() => {
    if (!navOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNavOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [navOpen]);

  const links = <>
    <NavLink to="/" end onClick={closeMenu}>Home</NavLink>
    <NavLink to="/plan" onClick={closeMenu}>Route planner</NavLink>
    <NavLink to="/docs" onClick={closeMenu}>Docs</NavLink>
  </>;
  const menuLinks = <>
    <NavLink className="app-menu-item" to="/" end onClick={closeMenu}><MenuGlyph name="home" /><span>Home</span></NavLink>
    <NavLink className="app-menu-item" to="/plan" onClick={closeMenu}><MenuGlyph name="trip" /><span>Route planner</span></NavLink>
    <NavLink className="app-menu-item" to="/docs" onClick={closeMenu}><MenuGlyph name="help" /><span>Docs</span></NavLink>
  </>;

  return <header className={`top ${plannerPage ? "planner-header" : "home-header"}${homePage ? " landing-header" : ""}`}>
    <Link className="brand" to="/" aria-label="RoadBrief home"><img className="mark" src="/roadbrief-logo.svg" alt="" aria-hidden="true" /><span>ROADBRIEF<small>TRUCK NAVIGATION &amp; ROUTING</small></span></Link>
    {(plannerPage || !homePage) && <button
      ref={menuButton}
      className="nav-toggle"
      type="button"
      aria-label={navOpen ? "Close navigation" : "Open navigation"}
      aria-expanded={navOpen}
      aria-controls={plannerPage ? "workspace-menu" : "home-mobile-nav"}
      onClick={() => setNavOpen((open) => !open)}
    >
      {navOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
    </button>}
    <nav
      id={plannerPage ? "workspace-menu" : "home-mobile-nav"}
      className={plannerPage ? `workspace-menu${navOpen ? " open" : ""}` : `home-nav${navOpen ? " open" : ""}`}
      aria-label="Workspace navigation"
    >
      {plannerPage ? <>
        <div className="app-menu-links">{menuLinks}</div>
      </> : homePage ? links : <>
        <div className="desktop-workspace-links">{links}</div>
        <div className="app-menu-links mobile-workspace-links">{menuLinks}</div>
      </>}
    </nav>
  </header>;
}

function AppShell() {
  const location = useLocation();
  const plannerPage = location.pathname === "/plan" || location.pathname.startsWith("/trip/");
  const homePage = location.pathname === "/";
  const docsPage = location.pathname === "/docs";

  useEffect(() => {
    delete document.body.dataset.theme;
    document.documentElement.style.colorScheme = "light";
  }, []);

  return <div className="shell">
    {!docsPage && <SiteHeader plannerPage={plannerPage} homePage={homePage} />}
    <main>
      <Routes>
        <Route path="/" element={<RoadBriefHome />} />
        <Route path="/plan" element={<TripPage />} />
        <Route path="/trip" element={<Navigate to="/docs" replace />} />
        <Route path="/trip/:id/brief" element={<TripBriefPage />} />
        <Route path="/trip/:id/checkpoints" element={<CheckpointsPage />} />
        <Route path="/trip/:id" element={<TripPage />} />
        <Route path="/checkpoints" element={<Navigate to="/docs#weather-checkpoints" replace />} />
        <Route path="/docs" element={<DocumentationPage />} />
        <Route path="/field-guide" element={<Navigate to="/docs" replace />} />
        <Route path="/methodology" element={<Navigate to="/docs#risk-scoring" replace />} />
        <Route path="/about" element={<Navigate to="/docs" replace />} />
        <Route path="/services" element={<Navigate to="/docs" replace />} />
        <Route path="*" element={<div className="wrap not-found"><h1>Page not found</h1><Link className="btn primary" to="/plan">Return to planner</Link></div>} />
      </Routes>
    </main>
  </div>;
}

function App() {
  return <QueryClientProvider client={queryClient}><Toaster position="top-right" offset={{ top: 132, right: 20 }} mobileOffset={{ top: 132, right: 12 }} toastOptions={{ className: "roadbrief-toast" }} /><BrowserRouter><AppShell /></BrowserRouter></QueryClientProvider>;
}

export default App;
