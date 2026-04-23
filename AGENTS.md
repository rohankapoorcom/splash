# Splash - Agent Guidelines

## Project Overview

A standalone, lightweight HTML/CSS/JS dashboard designed for a Samsung Tizen smart fridge. It replaces the standard Home Assistant frontend (which loads 100+ JS files and is too heavy for Tizen) with a minimal vanilla JavaScript implementation that connects directly to the HA WebSocket API.

## Architecture

- **Zero frontend dependencies.** No browser frameworks, no bundler, no build step. The only backend dep is `ws` (used by `server.js` for the WebSocket proxy); nothing ships to the client.
- `server.js` is a small Node.js server that (1) serves the static dashboard, (2) terminates the browser's WebSocket at `/api/ws` and proxies it to Home Assistant's `/api/websocket` with `HA_TOKEN` injected server-side, and (3) proxies HA HTTP (e.g. album art) at `/api/ha-proxy/*` with a `Bearer HA_TOKEN` header.
- `HA_URL` and `HA_TOKEN` come from environment variables (or `.env`) and **never reach the browser**. The frontend hardcodes the same-origin paths (`/api/ws`, `/api/ha-proxy`); there is no runtime config endpoint.
- Auth frame rewrite: the frontend's existing HA WS state machine still sends `{type:"auth", access_token:""}` when HA asks for auth; the proxy swaps in the real `HA_TOKEN` before forwarding upstream. This keeps `public/js/ha-websocket.js` unchanged structurally.
- All frontend JS uses IIFE module pattern (`var ModuleName = (function() { ... })()`) because the target Tizen browser (Chrome 56-63 era) does not support ES modules.
- Each component follows: `init()` to build DOM/attach listeners, `update(entityId, state)` via the central state listener, `getEntities()` to declare tracked entities.

## Key Technical Decisions & Lessons Learned

### WebSocket Subscription Bug (Critical)

The HA WebSocket API sends TWO types of responses for subscriptions:
1. A `type: "result"` message confirming the subscription
2. Subsequent `type: "event"` messages with actual data

**You MUST use separate callback maps** for one-time results (`_resultCallbacks`, deleted after use) vs persistent subscriptions (`_subscriptionCallbacks`, kept alive). If you store both in the same map and delete on `result`, the subscription events will never be delivered.

### Weather Forecast API

Weather forecasts use a dedicated WebSocket command, NOT `get_states`:
```json
{
  "type": "weather/subscribe_forecast",
  "entity_id": "weather.local_weather",
  "forecast_type": "daily"
}
```
This returns an initial forecast push followed by updates. The response event structure is `{ type: "daily", forecast: [...] }`.

### Weather Icon Day/Night Mapping

The weather-card HACS card (`www/community/weather-card/weather-card.js`) has separate day and night icon maps. Use `sun.sun` entity state (`above_horizon` / `below_horizon`) to pick the correct map. Key differences:
- `partlycloudy` day → `cloudy-day-3.svg`, night → `cloudy-night-3.svg`
- `sunny` day → `day.svg`, night → `night.svg`
- `windy-variant` day → `cloudy-day-3.svg`, night → `cloudy-night-3.svg`

The SVG icons live in `public/icons/` (copied from `www/community/weather-card/icons/`).

### Media Player Progress

HA's frontend calculates real-time playback position using:
```javascript
position = media_position + (Date.now() - new Date(media_position_updated_at).getTime()) / 1000;
```
This avoids polling. HA only sends `state_changed` events when playback state actually changes (play/pause/seek/track change), not every second. A local `setInterval(1000)` updates the progress bar UI between state changes.

### Entity Icons

- Most entities do NOT have a custom `icon` attribute. Only explicitly customized ones do (e.g., `light.kitchen_cabinet_lights` has `mdi:string-lights`).
- For entities without an icon, fall back to the domain default: `light` → `mdi:lightbulb`, `cover` → `mdi:window-shutter`.
- Icons are fetched from the MDI CDN: `https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/{name}.svg`. The SVG `<path d="...">` is extracted and cached.
- Custom brand icons (like `cbi:ikea-*`) are NOT available on the MDI CDN and need domain fallbacks.

### Theme: ios-dark-mode-blue-red

The dashboard replicates the `ios-dark-mode-blue-red` theme from `basnijholt/lovelace-ios-themes`. Key values:
- `--ha-card-background: rgba(10, 10, 10, 0.4)`
- `--ha-card-border-radius: 20px`
- `--primary-color: #ff9f09` (accent orange)
- `--state-icon-active-color: rgba(255, 214, 10, 1)` (active icon yellow)
- `--switch-checked-color: #30d158` (Apple green)
- Background image: `homekit-bg-blue-red.jpg` from jsDelivr CDN

### Tizen Browser Constraints

- No ES modules (Chrome 56 doesn't support `<script type="module">`)
- Use flexbox, not CSS Grid (Grid only from Chrome 57)
- Avoid `backdrop-filter`, heavy animations, complex box-shadows
- Minimize DOM reflows; batch updates
- Debounce all slider interactions (100-300ms)

## File Structure

```
server.js                  Node.js HTTP + WS proxy (backend-only `ws` dep, reads .env)
Dockerfile                 node:24-alpine, runs as non-root, `npm ci --omit=dev`
docker-compose.yml         Single service, reads HA_URL/HA_TOKEN from env
public/
  index.html               Dashboard layout skeleton
  css/style.css            All styles (dark theme, flexbox layout)
  js/
    ha-websocket.js        WebSocket client (auth, subscribe, callService)
    icons.js               MDI icon fetcher with domain fallbacks
    app.js                 Orchestrator (init modules, connection status)
    clock.js               Digital clock (setInterval 1s)
    badges.js              Header sensor badges (grouped: fridge/freezer temp+door, water filter)
    weather.js             Weather + 5-day forecast (subscribe_forecast)
    lights.js              Light tiles with HA-style brightness bars
    shades.js              Cover tile with open/stop/close
    label-printer.js       Bidirectional form sync with HA entities
    media-player.js        Now playing, controls, seekable progress, volume bar
    timer.js               MQTT-backed kitchen timers (simple-timer-card compatible)
  icons/                   Weather SVGs (from weather-card HACS)
```

## Entities Tracked

```
sensor.fridge_sensor_temperature
sensor.freezer_sensor_temperature_2
binary_sensor.family_hub_cooler_door
binary_sensor.family_hub_freezer_door
sensor.family_hub_water_filter_remaining
input_text.label_text_first
input_text.label_text_second
input_text.label_text_third
input_number.label_copies
input_datetime.label_date
input_boolean.print_date
weather.local_weather
sun.sun
light.kitchen_lights
light.kitchen_cabinet_lights
light.sink_accent_lights
cover.kitchen_shades
media_player.living_room_speakers
sensor.simple_timer_store
```

## HA WebSocket Commands Used

| Command | Purpose |
|---------|---------|
| `get_states` | Initial state fetch for all entities |
| `subscribe_events` (state_changed) | Live entity updates |
| `weather/subscribe_forecast` | 5-day daily forecast |
| `call_service` | Toggle lights, set brightness, open/close covers, media controls, label printer actions, MQTT publish for timers |

## Running

```bash
# Local
cp .env.example .env   # fill in HA_URL and HA_TOKEN
npm start

# Docker
docker compose up --build -d
```

### Timer MQTT Protocol (simple-timer-card compatible)

The timer module (`timer.js`) is wire-compatible with [eyalgal/simple-timer-card](https://github.com/eyalgal/simple-timer-card) using its MQTT hybrid storage model (non-`latest` compatibility mode, version 1):

- **`simple_timer_card/timers`** (retained): `{ timers: [...], version: 1, lastUpdated: <epoch_ms> }` — authoritative timer list, mirrored into `sensor.simple_timer_store` attributes via `json_attributes_topic`
- **`simple_timer_card/timers/state`** (retained): `{ version: 1, t: <epoch_ms> }` — heartbeat, used as `state_topic` for the sensor
- **`simple_timer_card/events/<event>`** (not retained): per-event payloads (`created`, `started`, `cancelled`, `expired`)

Each timer object: `{ id, label, name, duration, start_ts, end_ts, paused, remaining_ms, state, source, source_entity, expiredAt }`. Remaining time is calculated client-side: `end_ts - Date.now()` (active) or `remaining_ms` (paused). A 1-second `setInterval` updates countdown displays and detects expiry.

A backend failsafe automation in HA (`packages/kitchen/kitchen_timers.yaml`) checks `sensor.simple_timer_store` every second and fires `stc_timer_expired` events for any timer past its `end` time, ensuring notifications even when no UI is open.

## Future Work

- **Tizen testing:** Validate on actual Samsung fridge browser, adjust for any CSS/JS compat issues.
