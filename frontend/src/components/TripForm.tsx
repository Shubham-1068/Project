import { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Minus, Plus } from "lucide-react";
import { geocode } from "../api/client";
import type { Point } from "../types";

interface Props {
  onSubmit: (origin: Point, destination: Point, departure: string, loadLb: number, interval: number) => void;
  loading: boolean;
  buttonText: string;
}

const FORECAST_HORIZON_MS = 10 * 24 * 60 * 60 * 1000;
const localInputTime = (timestamp: number) => {
  const value = new Date(timestamp - new Date(timestamp).getTimezoneOffset() * 60000);
  return value.toISOString().slice(0, 16);
};
const nextHour = (timestamp: number) => {
  const value = new Date(timestamp);
  value.setMinutes(0, 0, 0);
  value.setHours(value.getHours() + 1);
  return localInputTime(value.getTime());
};
const RECENT_TRIPS_KEY = "wayfinder.recent-trips";
interface RecentTrip {
  origin: Point;
  destination: Point;
  departure: string;
  loadLb: number;
  interval: number;
}

function isPoint(value: unknown): value is Point {
  if (!value || typeof value !== "object") return false;
  const point = value as Partial<Point>;
  return Number.isFinite(point.lat) && Number.isFinite(point.lon) && (point.label === undefined || typeof point.label === "string");
}

function readRecentTrips(): RecentTrip[] {
  const stored = localStorage.getItem(RECENT_TRIPS_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) throw new Error("Recent trips data is invalid.");
  return parsed.filter((item): item is RecentTrip => Boolean(
    item && typeof item === "object" &&
    isPoint(item.origin) && isPoint(item.destination) &&
    typeof item.departure === "string" && Number.isFinite(Date.parse(item.departure)) &&
    Number.isFinite(item.loadLb) && item.loadLb >= 0 &&
    [10, 25, 50].includes(item.interval),
  )).slice(0, 5);
}

function LocationField({ label, inputLabel = label, value, selected, onValue, onPick, onBlur, error }: { label: string; inputLabel?: string; value: string; selected: Point | null; onValue: (value: string) => void; onPick: (point: Point | null) => void; onBlur: () => void; error?: string }) {
  const [options, setOptions] = useState<Point[]>([]);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState(false);
  useEffect(() => {
    if (value.trim().length < 3 || (selected && value.trim() === selected.label)) { setOptions([]); setSearched(false); return; }
    let active = true;
    const timer = window.setTimeout(() => void geocode(value.trim()).then((items) => { if (active) { setOptions(items); setSearched(true); setSearchError(false); } }).catch(() => { if (active) { setOptions([]); setSearched(true); setSearchError(true); } }), 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [value, selected]);
  return <div className={label ? "field location-field" : "location-field"}>
    {label && <label>{label}</label>}
    <input role="combobox" aria-expanded={options.length > 0} aria-autocomplete="list" aria-label={inputLabel} value={value} autoComplete="off" onBlur={onBlur} onChange={(event) => { onValue(event.target.value); onPick(null); }} />
    {error && <small className="field-error">{error}</small>}
    {searchError && <small className="field-error">Location search failed. Try again.</small>}
    {searched && !options.length && !searchError && <small className="field-hint">No matches. Try a city and state.</small>}
    {options.length > 0 && <div className="autocomplete" role="listbox">{options.map((point) => <button role="option" aria-selected="false" type="button" key={`${point.lat}-${point.lon}`} onClick={() => { onValue(point.label || `${point.lat}, ${point.lon}`); onPick(point); setOptions([]); }}>{point.label || `${point.lat}, ${point.lon}`}</button>)}</div>}
  </div>;
}

export function TripForm({ onSubmit, loading, buttonText }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [destination, setDestination] = useState<Point | null>(null);
  const [originLabel, setOriginLabel] = useState("");
  const [destinationLabel, setDestinationLabel] = useState("");
  const [departure, setDeparture] = useState(() => nextHour(now));
  const [loadLb, setLoadLb] = useState("");
  const [interval, setInterval] = useState(25);
  const [submitted, setSubmitted] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState("");
  const [recentTrips, setRecentTrips] = useState<RecentTrip[]>([]);
  const [recentTripsError, setRecentTripsError] = useState("");
  useEffect(() => {
    try {
      setRecentTrips(readRecentTrips());
    } catch {
      setRecentTripsError("Recent trips could not be loaded from this browser.");
    }
  }, []);
  const departureDate = useMemo(() => new Date(departure), [departure]);
  const errors = {
    origin: !origin ? "Choose an origin from the suggestions." : "",
    destination: !destination ? "Choose a destination from the suggestions." : "",
    departure: !departure || Number.isNaN(departureDate.getTime()) ? "Choose a valid departure time." : departureDate.getTime() < now ? "Departure cannot be in the past." : departureDate.getTime() > now + FORECAST_HORIZON_MS ? "Departure must be within the 10-day forecast window." : "",
    load: !loadLb.trim() || !Number.isFinite(Number(loadLb)) || Number(loadLb) < 0 ? "Enter a valid load of 0 lb or more." : "",
  };
  const showError = (field: string) => submitted || Boolean(touched[field]);
  const touch = (field: string) => setTouched((current) => ({ ...current, [field]: true }));
  function swapLocations() {
    setOrigin(destination);
    setDestination(origin);
    setOriginLabel(destinationLabel);
    setDestinationLabel(originLabel);
  }
  function restoreRecentTrip(trip: RecentTrip) {
    setOrigin(trip.origin);
    setDestination(trip.destination);
    setOriginLabel(trip.origin.label || "");
    setDestinationLabel(trip.destination.label || "");
    setDeparture(localInputTime(Date.parse(trip.departure)));
    setLoadLb(String(trip.loadLb));
    setInterval(trip.interval);
    setSubmitted(false);
    setTouched({});
    setFormError("");
  }
  return <form className="trip-form" onSubmit={(event) => {
    event.preventDefault(); setSubmitted(true);
    if (errors.origin || errors.destination || errors.departure || errors.load || !origin || !destination) { setFormError("Review the highlighted trip details."); return; }
    setFormError("");
    const loadWeight = Number(loadLb);
    const trip = { origin, destination, departure: departureDate.toISOString(), loadLb: loadWeight, interval };
    try {
      const key = (item: RecentTrip) => `${item.origin.lat},${item.origin.lon}|${item.destination.lat},${item.destination.lon}|${item.departure}`;
      const updated = [trip, ...readRecentTrips().filter((item) => key(item) !== key(trip))].slice(0, 5);
      localStorage.setItem(RECENT_TRIPS_KEY, JSON.stringify(updated));
      setRecentTrips(updated);
      setRecentTripsError("");
    } catch {
      setRecentTripsError("This browser could not save recent trips.");
    }
    onSubmit(origin, destination, departureDate.toISOString(), loadWeight, interval);
  }}>
    <div className="form-grid">
      <LocationField label="Pickup / origin" value={originLabel} selected={origin} onValue={setOriginLabel} onPick={setOrigin} onBlur={() => touch("origin")} error={showError("origin") ? errors.origin : ""} />
      <div className="field location-field">
        <div className="swap"><label>Delivery / destination</label><button type="button" onClick={swapLocations}><ArrowUpDown size={13} aria-hidden="true" /> Swap</button></div>
        <LocationField label="" inputLabel="Delivery / destination" value={destinationLabel} selected={destination} onValue={setDestinationLabel} onPick={setDestination} onBlur={() => touch("destination")} error={showError("destination") ? errors.destination : ""} />
      </div>
      <div className="row">
        <div className="field"><label>Departure</label><input aria-label="Departure" type="datetime-local" value={departure} min={localInputTime(now)} max={localInputTime(now + FORECAST_HORIZON_MS)} onBlur={() => touch("departure")} onChange={(event) => setDeparture(event.target.value)} />{showError("departure") && errors.departure && <small className="field-error">{errors.departure}</small>}<small className="field-hint">Forecast available for the next 10 days.</small></div>
        <div className="field"><label>Load weight</label><span className="unit-input"><input aria-label="Load weight in pounds" type="number" min="0" step="any" required value={loadLb} onBlur={() => touch("load")} onChange={(event) => setLoadLb(event.target.value)} /><span>lb</span></span>{showError("load") && errors.load && <small className="field-error">{errors.load}</small>}</div>
      </div>
    </div>
    <button className="advance" type="button" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((open) => !open)}>{advancedOpen ? <Minus size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />} Route preferences</button>
    <div className={`advanced${advancedOpen ? " open" : ""}`}>
      <fieldset className="interval-field"><legend>Weather checks</legend><div className="segmented">{[10, 25, 50].map((miles) => <button type="button" key={miles} aria-pressed={interval === miles} className={interval === miles ? "active" : ""} onClick={() => setInterval(miles)}>{miles} mi</button>)}</div></fieldset>
      <details className="recent-trips">
        <summary>Recent trips ({recentTrips.length})</summary>
        {recentTrips.length > 0 ? recentTrips.map((trip) => <button key={`${trip.origin.lat}-${trip.destination.lon}-${trip.departure}`} type="button" onClick={() => restoreRecentTrip(trip)}>{trip.origin.label || "Origin"} → {trip.destination.label || "Destination"}, {trip.loadLb.toLocaleString()} lb</button>) : <small>No recent trips yet.</small>}
      </details>
      {recentTripsError && <small className="field-error" role="status">{recentTripsError}</small>}
    </div>
    {formError && <p className="field-error" role="alert">{formError}</p>}
    <button className="btn primary full" disabled={loading} type="submit">{loading ? "Finding and scoring routes…" : buttonText}</button>
  </form>;
}
