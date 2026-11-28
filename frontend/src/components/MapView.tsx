import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Analysis, Checkpoint, Heatmap, RouteOption } from "../types";
import { RISK_COLORS } from "../map/layers";
import { ROUTE_COLORS } from "../lib/risk";

maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface Props { analysis: Analysis | null; heatmap: Heatmap | null; selectedRouteId: string; hour: number; showWeather: boolean; showCheckpoints: boolean }
const SOURCE = { routes: "trip-route-data", checkpoints: "trip-checkpoint-data", terminals: "trip-terminal-data", heatmap: "trip-heatmap-data" };
const LAYER = { weatherBase: "trip-weather-samples-base", weatherMid: "trip-weather-samples-mid", weatherClose: "trip-weather-samples-close", casing: "trip-route-casing", routes: "trip-routes", selectedRoute: "trip-selected-route", checkpoints: "trip-checkpoints", terminals: "trip-terminals", labels: "trip-terminal-labels" };
const WEATHER_SAMPLE_LAYERS = [LAYER.weatherBase, LAYER.weatherMid, LAYER.weatherClose];

const WEATHER_INTENSITY_STOPS: [number, string][] = [
  [0, "#3288bd"], [0.2, "#66c2a5"], [0.4, "#abdda4"], [0.6, "#e6f598"], [0.8, "#fdae61"], [1, "#d53e4f"],
];

function weatherIntensityFromProperties(properties: Record<string, unknown> | null | undefined, hour: number): number {
  const read = (name: string) => {
    const value = Number(properties?.[`${name}${hour}`]);
    return Number.isFinite(value) ? value : 0;
  };
  return Math.max(0, Math.min(1, read("w") / 55, 1), Math.min(1, read("r") / 1), Math.min(1, read("s") / 3));
}

function colorAtWeatherIntensity(value: number): string {
  const upperIndex = WEATHER_INTENSITY_STOPS.findIndex(([stop]) => stop >= value);
  const upper = WEATHER_INTENSITY_STOPS[Math.max(0, upperIndex)];
  const lower = WEATHER_INTENSITY_STOPS[Math.max(0, upperIndex - 1)];
  const progress = upper[0] === lower[0] ? 0 : (value - lower[0]) / (upper[0] - lower[0]);
  const channels = (hex: string) => hex.slice(1).match(/.{2}/g)!.map((channel) => parseInt(channel, 16));
  const from = channels(lower[1]);
  const to = channels(upper[1]);
  return `#${from.map((channel, index) => Math.round(channel + (to[index] - channel) * progress).toString(16).padStart(2, "0")).join("")}`;
}

function weatherIntensityExpression(hour: number): maplibregl.ExpressionSpecification {
  const normalized = (name: string, max: number): maplibregl.ExpressionSpecification => [
    "interpolate", ["linear"], ["get", `${name}${hour}`], 0, 0, max, 1,
  ];
  return ["max", normalized("w", 55), normalized("r", 1), normalized("s", 3)] as maplibregl.ExpressionSpecification;
}

function weatherColorExpression(hour: number): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], weatherIntensityExpression(hour), ...WEATHER_INTENSITY_STOPS.flatMap(([value, color]) => [value, color])] as maplibregl.ExpressionSpecification;
}

function routeWeatherGradient(route: RouteOption | undefined, routeIndex: number, heatmap: Heatmap | null, hour: number, weatherVisible: boolean): maplibregl.ExpressionSpecification {
  const routeColor = ROUTE_COLORS[Math.max(0, routeIndex) % ROUTE_COLORS.length];
  if (!weatherVisible) return ["interpolate", ["linear"], ["line-progress"], 0, routeColor, 1, routeColor];
  const samples = (heatmap?.geojson.features ?? [])
    .filter((feature) => feature.geometry.type === "Point" && Number(feature.properties?.route_index) === routeIndex)
    .sort((a, b) => Number(a.properties?.mile) - Number(b.properties?.mile));
  if (samples.length >= 2) {
    const total = Number(samples[samples.length - 1].properties?.mile) || route?.distance_mi || 1;
    const stops: unknown[] = ["interpolate", ["linear"], ["line-progress"]];
    for (const feature of samples) {
      const position = Math.max(0, Math.min(1, Number(feature.properties?.mile) / total));
      stops.push(position, colorAtWeatherIntensity(weatherIntensityFromProperties(feature.properties, hour)));
    }
    return stops as maplibregl.ExpressionSpecification;
  }
  const checkpoints = [...(route?.checkpoints ?? [])].sort((a, b) => a.mile - b.mile);
  const riskIndex = (level: Checkpoint["final_level"] | undefined) => level ? ({ low: 0, moderate: 1, high: 2, severe: 3, no_travel: 4 }[level]) : -1;
  const firstColor = RISK_COLORS[riskIndex(checkpoints[0]?.final_level)] ?? routeColor;
  if (checkpoints.length < 2) {
    return ["interpolate", ["linear"], ["line-progress"], 0, firstColor, 1, firstColor];
  }
  const stops = ["interpolate", ["linear"], ["line-progress"], 0, firstColor];
  const total = route?.distance_mi || 1;
  let lastStop = 0;
  for (let index = 1; index < checkpoints.length; index += 1) {
    const position = Math.max(lastStop + 0.000001, checkpoints[index].mile / total);
    if (position > 1) continue;
    stops.push(position, RISK_COLORS[riskIndex(checkpoints[index].final_level)] ?? firstColor);
    lastStop = position;
  }
  const lastColor = RISK_COLORS[riskIndex(checkpoints[checkpoints.length - 1].final_level)] ?? firstColor;
  if (lastStop < 1) stops.push(1, lastColor);
  return stops as maplibregl.ExpressionSpecification;
}

function weatherSampleColor(hour: number): maplibregl.ExpressionSpecification { return weatherColorExpression(hour); }
function routeGeometries(route: RouteOption): GeoJSON.LineString[] {
  const lines: GeoJSON.LineString[] = [];
  const add = (geometry: GeoJSON.Geometry | null | undefined) => {
    if (!geometry) return;
    if (geometry.type === "LineString") lines.push(geometry);
    else if (geometry.type === "MultiLineString") geometry.coordinates.forEach((coordinates) => lines.push({ type: "LineString", coordinates }));
    else if (geometry.type === "GeometryCollection") geometry.geometries.forEach(add);
  };
  const geometry = route.geometry as GeoJSON.Geometry | GeoJSON.Feature | GeoJSON.FeatureCollection;
  if (geometry.type === "FeatureCollection") geometry.features.forEach((feature) => add(feature.geometry));
  else if (geometry.type === "Feature") add(geometry.geometry);
  else add(geometry);
  return lines.filter((line) => line.coordinates.length >= 2 && line.coordinates.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90));
}

function safePopup(checkpoint: Checkpoint): HTMLElement {
  const root = document.createElement("div");
  root.className = "checkpoint-popup";
  const title = document.createElement("strong");
  title.textContent = checkpoint.final_level.replace("_", " ");
  root.append(title);
  const rows = [
    `Checkpoint ${checkpoint.index + 1} · mile ${checkpoint.mile}`,
    `ETA ${new Date(checkpoint.eta_utc).toLocaleString()}`,
    `Wind gust ${checkpoint.wind_gust_mph} mph`,
    `Rain ${checkpoint.rain_in_hr} in/hr · Snow ${checkpoint.snow_in_hr} in/hr`,
    checkpoint.load_override ? `Load adjustment: ${checkpoint.load_override.replaceAll("_", " ")}` : "",
    checkpoint.clamped ? "Using last available forecast hour" : "",
  ];
  for (const row of rows.filter(Boolean)) {
    const line = document.createElement("div");
    line.textContent = row;
    root.append(line);
  }
  return root;
}

export function MapView({ analysis, heatmap, selectedRouteId, hour, showWeather, showCheckpoints }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const popup = useRef<maplibregl.Popup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {
          "osm-standard": {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [{ id: "osm-standard", type: "raster", source: "osm-standard" }],
      },
      center: [0, 20], zoom: 1.5,
      attributionControl: false,
    });
    map.current = instance;
    instance.on("error", (event) => console.error("MapLibre map error:", event.error));
    instance.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-left");
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    instance.on("load", () => {
      // Keep the detailed road basemap, but remove relief shading that competes with route overlays.
      for (const layer of instance.getStyle().layers ?? []) {
        if (layer.type === "hillshade" || /hillshade|terrain-shading/i.test(layer.id)) {
          try { instance.removeLayer(layer.id); }
          catch (error) { console.warn(`Could not remove terrain layer ${layer.id}:`, error); }
        }
      }
      const empty = { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection;
      for (const name of Object.values(SOURCE)) {
        try {
          if (!instance.getSource(name)) {
            instance.addSource(name, { type: "geojson", data: empty, ...(name === SOURCE.routes ? { lineMetrics: true } : {}) });
          }
        }
        catch (error) { console.error(`Could not create map source ${name}:`, error); }
      }
      const addLayerSafely = (layer: maplibregl.LayerSpecification) => {
        try { if (!instance.getLayer(layer.id)) instance.addLayer(layer); }
        catch (error) { console.error(`Could not create map layer ${layer.id}:`, error); }
      };
      addLayerSafely({ id: LAYER.casing, type: "line", source: SOURCE.routes, filter: ["==", ["get", "route_id"], selectedRouteId || "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 10, "line-opacity": 1 } });
      addLayerSafely({ id: LAYER.routes, type: "line", source: SOURCE.routes, filter: ["!=", ["get", "route_id"], selectedRouteId || "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-color": ["get", "route_color"], "line-width": 4, "line-opacity": 0.6, "line-dasharray": [2, 2],
      } });
      addLayerSafely({ id: LAYER.selectedRoute, type: "line", source: SOURCE.routes, filter: ["==", ["get", "route_id"], selectedRouteId || "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-gradient": routeWeatherGradient(analysis?.routes.find((route) => route.id === selectedRouteId), analysis?.routes.findIndex((route) => route.id === selectedRouteId) ?? -1, heatmap, hour, showWeather),
        "line-width": 7, "line-opacity": 1,
      } });
      const sampleLayer = (id: string, minzoom: number, tier: number) => addLayerSafely({
        id, type: "circle", source: SOURCE.heatmap, minzoom,
        filter: ["==", ["get", "density_tier"], tier],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 2.2, 8, 3, 11, 3.8],
          "circle-color": weatherSampleColor(hour),
          "circle-stroke-color": "rgba(255,255,255,.9)",
          "circle-stroke-width": 1,
          "circle-opacity": 0.92,
        },
      });
      sampleLayer(LAYER.weatherBase, 0, 0);
      sampleLayer(LAYER.weatherMid, 6, 1);
      sampleLayer(LAYER.weatherClose, 8, 2);
      addLayerSafely({ id: LAYER.checkpoints, type: "circle", source: SOURCE.checkpoints, paint: {
        "circle-radius": ["case", ["==", ["get", "route_id"], selectedRouteId || "__none__"], 6, 4],
        "circle-color": ["match", ["get", "final_level"], "low", RISK_COLORS[0], "moderate", RISK_COLORS[1], "high", RISK_COLORS[2], "severe", RISK_COLORS[3], "no_travel", RISK_COLORS[4], "#fff"],
        "circle-stroke-width": 1.5, "circle-stroke-color": "#fff", "circle-opacity": 1,
      } });
      addLayerSafely({ id: LAYER.terminals, type: "circle", source: SOURCE.terminals, paint: { "circle-radius": 8, "circle-color": ["get", "color"], "circle-stroke-width": 3, "circle-stroke-color": "#fff" } });
      addLayerSafely({ id: LAYER.labels, type: "symbol", source: SOURCE.terminals, layout: { "text-field": ["get", "label"], "text-font": ["Open Sans Regular"], "text-size": 11, "text-offset": [0, 1.6], "text-anchor": "top", "text-allow-overlap": true }, paint: { "text-color": "#24364b", "text-halo-color": "#fff", "text-halo-width": 2 } });
      if (instance.getLayer(LAYER.checkpoints)) instance.on("mouseenter", LAYER.checkpoints, () => { instance.getCanvas().style.cursor = "pointer"; });
      if (instance.getLayer(LAYER.checkpoints)) instance.on("mouseleave", LAYER.checkpoints, () => { instance.getCanvas().style.cursor = ""; });
      if (instance.getLayer(LAYER.checkpoints)) instance.on("click", LAYER.checkpoints, (event) => {
        const feature = event.features?.[0];
        const props = feature?.properties;
        if (!feature || !props) return;
        const checkpoint: Checkpoint = {
          index: Number(props.index), mile: Number(props.mile), lat: Number(props.lat), lon: Number(props.lon), segment_mi: Number(props.segment_mi),
          eta_utc: String(props.eta_utc), forecast_hour_utc: String(props.forecast_hour_utc), clamped: props.clamped === true || props.clamped === "true",
          wind_gust_mph: Number(props.wind_gust_mph), rain_in_hr: Number(props.rain_in_hr), snow_in_hr: Number(props.snow_in_hr),
          wind_level: props.wind_level as Checkpoint["wind_level"], rain_level: props.rain_level as Checkpoint["rain_level"], snow_level: props.snow_level as Checkpoint["snow_level"],
          base_level: props.base_level as Checkpoint["base_level"], final_level: props.final_level as Checkpoint["final_level"],
          load_override: props.load_override ? props.load_override as Checkpoint["load_override"] : null,
        };
        popup.current?.remove();
        popup.current = new maplibregl.Popup({ closeButton: true, offset: 10 }).setLngLat(event.lngLat).setDOMContent(safePopup(checkpoint)).addTo(instance);
      });
      setReady(true);
    });
    return () => { popup.current?.remove(); instance.remove(); map.current = null; setReady(false); };
  }, []);

  useEffect(() => {
    if (!container.current || !map.current) return;
    const observer = new ResizeObserver(() => map.current?.resize());
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    const routeFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    const checkpoints: GeoJSON.Feature<GeoJSON.Point>[] = [];
    analysis?.routes.forEach((route, routeIndex) => {
      const geometries = routeGeometries(route);
      geometries.forEach((geometry) => routeFeatures.push({ type: "Feature", properties: { route_id: route.id, route_index: routeIndex, route_color: ROUTE_COLORS[routeIndex % ROUTE_COLORS.length] }, geometry }));
      route.checkpoints.forEach((checkpoint) => checkpoints.push({ type: "Feature", properties: { ...checkpoint, route_id: route.id }, geometry: { type: "Point", coordinates: [checkpoint.lon, checkpoint.lat] } }));
    });
    const routeSource = map.current.getSource(SOURCE.routes);
    if (routeSource instanceof maplibregl.GeoJSONSource) routeSource.setData({ type: "FeatureCollection", features: routeFeatures });
    const checkpointSource = map.current.getSource(SOURCE.checkpoints);
    if (checkpointSource instanceof maplibregl.GeoJSONSource) checkpointSource.setData({ type: "FeatureCollection", features: checkpoints });
    const endpoints: GeoJSON.Feature<GeoJSON.Point>[] = [];
    const preferred = analysis?.routes.find((route) => route.id === selectedRouteId) ?? analysis?.routes[0];
    const selectedGeometries = preferred ? routeGeometries(preferred) : [];
    const selectedCoordinates = selectedGeometries.flatMap((geometry) => geometry.coordinates as [number, number][]);
    if (analysis && selectedCoordinates.length) {
      const first = selectedCoordinates[0];
      const last = selectedCoordinates[selectedCoordinates.length - 1];
      endpoints.push({ type: "Feature", properties: { label: "START", color: "#14a574" }, geometry: { type: "Point", coordinates: first } });
      endpoints.push({ type: "Feature", properties: { label: "FINISH", color: "#e14f54" }, geometry: { type: "Point", coordinates: last } });
      const selectedBounds = selectedCoordinates.reduce((bounds, coord) => bounds.extend(coord), new maplibregl.LngLatBounds());
      const mapInstance = map.current;
      requestAnimationFrame(() => {
        if (map.current !== mapInstance) return;
        mapInstance.resize();
        mapInstance.fitBounds(selectedBounds, { padding: { top: 100, right: 90, bottom: 150, left: 90 }, maxZoom: 10, duration: 700 });
      });
    }
    const terminalSource = map.current.getSource(SOURCE.terminals);
    if (terminalSource instanceof maplibregl.GeoJSONSource) terminalSource.setData({ type: "FeatureCollection", features: endpoints });
    if (!analysis) map.current.flyTo({ center: [0, 20], zoom: 1.5, duration: 350 });
    else if (analysis && routeFeatures.length && !selectedCoordinates.length) {
      const allBounds = routeFeatures.flatMap((feature) => feature.geometry.coordinates).reduce((bounds, coord) => bounds.extend(coord as [number, number]), new maplibregl.LngLatBounds());
      map.current.fitBounds(allBounds, { padding: 70, maxZoom: 10 });
    } else if (analysis && !selectedCoordinates.length) {
      const { origin, destination } = analysis.inputs;
      const bounds = new maplibregl.LngLatBounds([origin.lon, origin.lat], [destination.lon, destination.lat]);
      analysis.routes.flatMap((route) => route.checkpoints).forEach((checkpoint) => bounds.extend([checkpoint.lon, checkpoint.lat]));
      map.current.resize();
      map.current.fitBounds(bounds, { padding: { top: 100, right: 90, bottom: 150, left: 90 }, maxZoom: 10, duration: 700 });
    }
  }, [analysis, ready, selectedRouteId]);

  useEffect(() => {
    if (!ready || !map.current) return;
    const selected = analysis?.routes.find((route) => route.id === selectedRouteId);
    const selectedIndex = analysis?.routes.findIndex((route) => route.id === selectedRouteId) ?? -1;
    if (map.current.getLayer(LAYER.casing)) map.current.setFilter(LAYER.casing, ["==", ["get", "route_id"], selectedRouteId || "__none__"]);
    if (map.current.getLayer(LAYER.routes)) map.current.setFilter(LAYER.routes, ["!=", ["get", "route_id"], selectedRouteId || "__none__"]);
    if (map.current.getLayer(LAYER.selectedRoute)) {
      map.current.setFilter(LAYER.selectedRoute, ["==", ["get", "route_id"], selectedRouteId || "__none__"]);
      map.current.setPaintProperty(LAYER.selectedRoute, "line-gradient", routeWeatherGradient(selected, selectedIndex, heatmap, hour, showWeather));
    }
    if (map.current.getLayer(LAYER.checkpoints)) map.current.setPaintProperty(LAYER.checkpoints, "circle-radius", ["case", ["==", ["get", "route_id"], selectedRouteId || "__none__"], 6, 4]);
    if (map.current.getLayer(LAYER.checkpoints)) map.current.setFilter(LAYER.checkpoints, ["==", ["get", "route_id"], selectedRouteId || "__none__"]);
    WEATHER_SAMPLE_LAYERS.forEach((layer, tier) => {
      if (map.current?.getLayer(layer)) map.current.setFilter(layer, ["all", ["==", ["get", "route_index"], selectedIndex], ["==", ["get", "density_tier"], tier]]);
    });
  }, [analysis, selectedRouteId, heatmap, hour, showWeather, ready]);

  useEffect(() => {
    if (!ready || !map.current) return;
    if (map.current.getLayer(LAYER.checkpoints)) map.current.setLayoutProperty(LAYER.checkpoints, "visibility", showCheckpoints ? "visible" : "none");
  }, [showCheckpoints, ready]);

  useEffect(() => {
    if (!ready || !map.current) return;
    for (const layer of WEATHER_SAMPLE_LAYERS) if (map.current.getLayer(layer)) {
      map.current.setPaintProperty(layer, "circle-color", weatherSampleColor(hour));
      map.current.setLayoutProperty(layer, "visibility", showWeather ? "visible" : "none");
    }
  }, [hour, showWeather, ready]);

  useEffect(() => {
    if (!ready || !map.current) return;
    const source = map.current.getSource(SOURCE.heatmap);
    if (source instanceof maplibregl.GeoJSONSource) source.setData(heatmap?.geojson ?? { type: "FeatureCollection", features: [] });
  }, [heatmap, ready]);

  return <div ref={container} className="map-canvas" />;
}
