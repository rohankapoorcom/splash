# Splash - Agent Guidelines

## Project Overview

A standalone, lightweight HTML/CSS/JS dashboard designed for low-power kiosks (Samsung Tizen smart fridge, Amazon Fire Tablet). It replaces the standard Home Assistant frontend (which loads 100+ JS files and is too heavy for Tizen) with a minimal vanilla JavaScript implementation that connects directly to the HA WebSocket API. A single Node.js server hosts multiple per-room dashboards selected by URL path.

## Architecture

- **Zero frontend dependencies.** No browser frameworks, no bundler, no client build step. The only backend runtime dep is `ws` (used by `server.js` for the WebSocket proxy); nothing from npm ships to the client. `@mdi/svg` is a **devDependency** used only by `npm run vendor-assets` to regenerate `public/js/mdi-paths.js`.
- **No external runtime assets.** All runtime assets (images, icons, fonts, scripts, styles) must be vendored locally and served from the Splash host (`public/`), never loaded from a CDN or external host. To add or refresh MDI icons, pin/update the `@mdi/svg` **devDependency**, update the allowlist in `scripts/vendor-assets.js`, run `npm run vendor-assets`, and commit the generated files under `public/`. **Every vendored asset must get a credits entry in `THIRD_PARTY_LICENSES.md` (repo root and `public/licenses/`) in the same change.** Documentation links to upstream projects are fine; runtime fetches are not.
- `server.js` is a small Node.js server that (1) serves the static dashboard, (2) terminates the browser's WebSocket at `/api/ws` and proxies it to Home Assistant's `/api/websocket` with `HA_TOKEN` injected server-side, and (3) proxies HA HTTP (e.g. album art) at `/api/ha-proxy/*` with a `Bearer HA_TOKEN` header.
- `HA_URL` and `HA_TOKEN` come from environment variables (or `.env`) and **never reach the browser**. The frontend hardcodes the same-origin paths (`/api/ws`, `/api/ha-proxy`); there is no runtime config endpoint.
- Auth frame rewrite: the frontend's existing HA WS state machine still sends `{type:"auth", access_token:""}` when HA asks for auth; the proxy swaps in the real `HA_TOKEN` before forwarding upstream. This keeps `public/js/ha-websocket.js` unchanged structurally.
- All frontend JS uses IIFE module pattern (`var ModuleName = (function() { ... })()`) because the target Tizen browser (Chrome 56-63 era) does not support ES modules. Fire HD 10 has a modern Chrome but we keep the same constraint so JS files are shared across kiosks.
- Each component follows: `init()` to build DOM/attach listeners and discover entities, `update(entityId, state)` via the central state listener, `getEntities()` to declare tracked entities (populated during `init()`).

### Multi-dashboard routing

`server.js` maps URL paths to HTML files via `PAGE_ROUTES`:

- `/` -> `public/index.html` — landing picker (no JS modules loaded)
- `/kitchen` (and `/kitchen/`) -> `public/kitchen.html` — Samsung fridge dashboard
- `/gym` (and `/gym/`) -> `public/gym.html` — Fire Tablet 1920x1080 landscape dashboard

All other paths fall through to static serving so `/css/...`, `/js/...`, `/icons/...`, and `/api/...` continue to work.

### DOM-driven module convention

Each per-dashboard HTML file declares which entities it binds to using `data-entity` attributes plus domain-specific classes:

- `<section class="card tile tile-light" data-entity="light.gym_lights">` — `lights.js` discovers all `.tile.tile-light[data-entity]` elements at init.
- `<section class="card tile tile-cover" data-entity="cover.gym_shades">` — `shades.js` discovers all `.tile.tile-cover[data-entity]`.
- `<section class="card tile tile-fan"   data-entity="fan.gym_fan">` — `fan.js` discovers all `.tile.tile-fan[data-entity]` (toggle-only, no slider).
- `<section id="media-player" data-entity="media_player.gym_speakers">` — `media-player.js` reads its entity from the `data-entity` attribute on `#media-player`.
- `<span class="badge-value" data-entity="sensor.gym_sensor_temperature" data-format="temperature">` — `badges.js` is data-format-driven; supported formats are `temperature`, `humidity`, `filter`, `door`. Door icon swap stays driven by `data-door-for` on a sibling `.badge-icon-slot`.

Modules build their internal entity set during `init()`, then `getEntities()` returns it. Therefore `app.js` initializes modules **before** collecting entities; the resulting list is passed to `HAWebSocket.init(entities)` so the proxy filters state events correctly.

`app.js` only initializes modules whose root selector exists on the page (e.g., it skips `Timer.init()` if there's no `#timer-container`). This means the same `app.js` file works for both kitchen and gym, and the landing picker doesn't load `app.js` at all.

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
- MDI path data is vendored in `public/js/mdi-paths.js` (generated from pinned `@mdi/svg@7.4.47` via `npm run vendor-assets`). `icons.js` does a synchronous lookup; missing / non-`mdi:` / brand icons fall back to the domain default. Do not fetch icons from a CDN. Do not vendor MDI Brand/Logo glyphs (excluded from Apache-2.0 coverage per Pictogrammers).
- Custom brand icons (like `cbi:ikea-*`) are not in the vendored map and use domain fallbacks.

### Theme: ios-dark-mode-blue-red

The dashboard replicates the `ios-dark-mode-blue-red` theme from `basnijholt/lovelace-ios-themes`. Key values:
- `--ha-card-background: rgba(10, 10, 10, 0.4)`
- `--ha-card-border-radius: 20px`
- `--primary-color: #ff9f09` (accent orange)
- `--state-icon-active-color: rgba(255, 214, 10, 1)` (active icon yellow)
- `--switch-checked-color: #30d158` (Apple green)
- Background image: `public/img/homekit-bg-blue-red.jpg` (vendored from [basnijholt/lovelace-ios-themes](https://github.com/basnijholt/lovelace-ios-themes) `themes/homekit-bg-blue-red.jpg` @ `a37376d918fcfe4785be99910dc9a7200ac37da9`; see `THIRD_PARTY_LICENSES.md`)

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
scripts/vendor-assets.js   Dev-only: regenerate public/js/mdi-paths.js from @mdi/svg
THIRD_PARTY_LICENSES.md    Third-party asset credits (mirrored under public/licenses/)
public/
  index.html               Landing picker (links to /kitchen and /gym; no JS)
  kitchen.html             Samsung Family Hub fridge dashboard (portrait)
  gym.html                 Fire Tablet 1920x1080 dashboard (landscape)
  css/style.css            All styles (dark theme, flexbox layout, per-dashboard sections)
  img/homekit-bg-blue-red.jpg  Vendored theme background
  licenses/                Served copy of THIRD_PARTY_LICENSES.md
  js/
    ha-websocket.js        WebSocket client (auth, subscribe, callService)
    mdi-paths.js           Generated MDI path map (from @mdi/svg via vendor-assets)
    icons.js               Sync MDI path lookup with domain fallbacks (no CDN)
    app.js                 Orchestrator (init modules whose root element exists, then connect)
    clock.js               Digital clock (setInterval 1s)
    badges.js              Sensor badges, data-format-driven (temperature/humidity/filter/door)
    weather.js             Weather + 5-day forecast (subscribe_forecast)
    lights.js              Light tiles, discovers .tile.tile-light[data-entity]
    shades.js              Cover tiles, discovers .tile.tile-cover[data-entity]
    fan.js                 Fan tile, discovers .tile.tile-fan[data-entity] (toggle only)
    label-printer.js       Bidirectional form sync with HA entities (kitchen only)
    media-player.js        Now playing, reads #media-player[data-entity]
    timer.js               MQTT-backed kitchen timers (simple-timer-card compatible)
  icons/                   Weather SVGs (amcharts via weather-card HACS)
```

## Entities Tracked

### Shared (both dashboards)

```
weather.local_weather
sun.sun
```

### Kitchen (`/kitchen`)

```
sensor.kitchen_samsung_refrigerator_fridge_temperature
sensor.kitchen_samsung_refrigerator_freezer_temperature
binary_sensor.kitchen_samsung_refrigerator_fridge_door_open
binary_sensor.kitchen_samsung_refrigerator_freezer_door_open
sensor.family_hub_water_filter_remaining
input_text.label_text_first
input_text.label_text_second
input_text.label_text_third
input_number.label_copies
input_datetime.label_date
input_boolean.print_date
light.kitchen_lights
light.kitchen_cabinet_lights
light.sink_accent_lights
cover.kitchen_shades
media_player.living_room_speakers
sensor.simple_timer_store
```

### Gym (`/gym`)

```
sensor.gym_sensor_temperature
sensor.gym_sensor_humidity
binary_sensor.gym_sliding_door_open
light.gym_lights
fan.gym_fan
cover.gym_shades
media_player.gym_speakers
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
- **Mass-player-card parity for gym:** Add queue list with album art and playlist browser to the gym media player. Tracked in a separate plan.
- **More room dashboards:** Adding a new `/<room>` is now a matter of (1) creating `public/<room>.html` with `data-entity` bindings, (2) adding a `PAGE_ROUTES` entry in `server.js`, (3) optionally extending `style.css` with a `body.dashboard-<room>` block. No JS changes needed if the room only uses existing tile/badge/media types.
