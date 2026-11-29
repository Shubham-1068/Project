import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { departureOffsetHours } from "../lib/helpers";

export function HeatmapSlider({ baseTime, departure, hour, onHour }: { baseTime: string; departure: string; hour: number; onHour: (hour: number) => void }) {
  const [draft, setDraft] = useState(hour);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setDraft(hour), [hour]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => { setDraft((current) => { const next = current >= 48 ? 0 : current + 1; onHour(next); return next; }); }, 400);
    return () => window.clearInterval(timer);
  }, [playing, onHour]);
  const offset = departureOffsetHours(departure, baseTime);
  const absolute = new Date(new Date(baseTime).getTime() + draft * 3600000);
  return <div className="slider">
    <div className="slider-head"><span>Conditions at a fixed time. Hour 0 is now.</span><strong>{absolute.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric" })}, +{draft}h</strong></div>
    <div className="slider-controls"><button type="button" aria-label="Reset forecast time to now" onClick={() => { setPlaying(false); setDraft(0); onHour(0); }}><RotateCcw size={13} aria-hidden="true" /> Now</button><button type="button" aria-label={playing ? "Pause forecast animation" : "Play forecast animation"} onClick={() => setPlaying((value) => !value)}>{playing ? <><Pause size={13} aria-hidden="true" /> Pause</> : <><Play size={13} aria-hidden="true" /> Play</>}</button><input id="forecast-hour" aria-label="Forecast hour" aria-valuetext={`${absolute.toLocaleString()} (+${draft} hours)`} type="range" min="0" max="48" step="1" value={draft} onKeyDown={(event) => { if (event.key === "PageUp") { event.preventDefault(); const value = Math.min(48, draft + 6); setDraft(value); onHour(value); } if (event.key === "PageDown") { event.preventDefault(); const value = Math.max(0, draft - 6); setDraft(value); onHour(value); } }} onChange={(event) => { const value = Number(event.target.value); setDraft(value); onHour(value); }} /></div>
    <div className="slider-ticks" aria-hidden="true">{[0, 6, 12, 18, 24, 30, 36, 42, 48].map((tick) => <span key={tick}>{tick === 0 ? "Now" : tick % 24 === 0 ? `${tick / 24} day` : `+${tick}h`}</span>)}</div>
    <div className="slider-foot"><span>{offset >= 0 && offset <= 48 ? `Departure at +${offset}h` : "Forecast window: 48 hours"}. Overall risk</span>{offset >= 0 && offset <= 48 && <button type="button" onClick={() => { const value = Math.max(0, Math.min(48, offset)); setDraft(value); onHour(value); }}>Jump to departure</button>}</div>
  </div>;
}
