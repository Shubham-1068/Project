# RoadBrief

RoadBrief is a weather-aware truck route planning app. Enter a trip and load, compare route options, and inspect forecast risk along each route before departure.

## What it does

- Finds and compares up to three routes using Mapbox Directions.
- Samples wind gusts, rain, showers, and snow at selectable 10, 25, or 50 mile checkpoints.
- Estimates arrival time at each checkpoint and uses the forecast for that time.
- Applies weather and load risk rules, then recommends a route using the specified priority order.
- Shows route alternatives, risk summaries, checkpoint details, and a 48-hour weather layer on an interactive map.
- Creates a trip brief and checkpoint report for an analyzed trip.

If the routing provider cannot produce three distinct routes, RoadBrief returns the available routes and displays a warning.

## How route risk works

Each weather measure is classified independently. The highest level at a checkpoint is its base risk; load rules can raise that risk.

| Level | Wind gust | Rain rate | Snow rate |
| --- | --- | --- | --- |
| Low | <25 mph | <0.10 in/hr | <0.5 in/hr |
| Moderate | 25–<35 mph | 0.10–<0.25 in/hr | 0.5–<1.0 in/hr |
| High | 35–<45 mph | 0.25–<0.50 in/hr | 1.0–<2.0 in/hr |
| Severe | 45–<55 mph | 0.50–1.00 in/hr | 2.0–3.0 in/hr |
| No Travel | ≥55 mph | >1.00 in/hr | >3.0 in/hr |

Load adjustments use wind gusts:

- At 55 mph or higher, risk is No Travel for every load.
- At loads above 30,000 lb, gusts from 45 to under 55 mph raise risk to No Travel.
- At loads above 40,000 lb, gusts from 35 to under 45 mph raise risk to Severe unless the checkpoint is already Severe or No Travel.

Routes are ranked by **fewest Severe miles**, then **fewest High miles**, **lowest average risk**, and **shortest travel time**. No Travel remains visible in route risk results and contributes to average risk; it is not an additional ranking key.

## How it works

1. The browser uses Mapbox Geocoding to resolve the trip locations.
2. The Django API requests route geometries and travel-time estimates from Mapbox Directions. It uses provider alternatives and waypoint-based diversification to find distinct options.
3. The backend places checkpoints along each route. It estimates checkpoint arrival times from route duration annotations when available, otherwise it uses a distance-based estimate.
4. Open-Meteo provides hourly wind gust, rain, shower, and snowfall data. The backend samples the forecast nearest each checkpoint’s estimated arrival time and calculates risk.
5. The frontend displays the ranked routes, route summaries, checkpoint readings, and an interactive map. A separate heatmap request loads 49 hourly frames from now through 48 hours ahead; moving the slider selects a loaded frame.

## Technology

- **Frontend:** React, TypeScript, Vite, React Router, TanStack Query, and MapLibre GL JS
- **Backend:** Django and Django REST Framework
- **Routing and geocoding:** Mapbox Directions and Geocoding APIs
- **Weather:** Open-Meteo Forecast API
- **Map tiles:** OpenStreetMap
- **Storage:** SQLite by default for local development; a configured database can store trip snapshots. Analysis results are still returned if saving a snapshot fails.

## Run locally

You need Python, Node.js, and a Mapbox access token for routing and geocoding.

### Backend

```powershell
cd backend
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py runserver
```

Set `MAPBOX_TOKEN` in `backend/.env` before using geocoding or route comparison. The API runs at `http://localhost:8000` by default.

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The Vite app runs at `http://localhost:5173`. Set `VITE_API_BASE_URL` in `frontend/.env` if the backend uses a different URL.

## API overview

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Service health check |
| `GET /api/geocode?q=...` | Search for trip locations |
| `POST /api/trips/analyze` | Find routes, calculate checkpoint weather risk, and return a ranked trip analysis |
| `GET /api/trips/{id}` | Retrieve a saved trip snapshot |
| `POST /api/heatmap` | Fetch hourly weather frames for the route corridor |

The analysis request includes `origin`, `destination`, timezone-aware `departure`, `load_lb`, and `interval_mi` (`10`, `25`, or `50`). The heatmap contains hourly frames `h0` through `h48` and is held in memory by the frontend while the slider is used.

## Known limitations

- Mapbox driving times are car-based estimates, not truck-specific travel times.
- ETAs do not account for hours-of-service rules, rest breaks, or operational stops.
- Forecast resolution can miss local conditions, especially between checkpoints or near terrain.
- The map heatmap covers 48 hours from the current time; later trip checkpoints may use the last available forecast and are flagged.
- A saved trip is a snapshot of the forecast at analysis time.

## Tests and checks

```powershell
cd backend
python -m pytest -q
python -m ruff check .
python -m ruff format --check .

cd ../frontend
npm test
npm run build
npm run lint
```

## Attributions

Weather forecasts are provided by Open-Meteo. Map tiles and geographic data are provided by OpenStreetMap contributors.
