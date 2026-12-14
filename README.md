# Splash

A lightweight, standalone Home Assistant dashboard built for low-power kiosks (Samsung Tizen smart fridge, Amazon Fire Tablet, etc.). Uses vanilla HTML/CSS/JS on the frontend with zero browser dependencies -- no frameworks, no build step, no npm packages shipped to the client.

The standard Home Assistant frontend loads 100+ JavaScript files which is too heavy for Tizen's limited browser. This dashboard renders everything with minimal DOM manipulation and talks to HA via a thin Node.js proxy (`server.js`) that keeps your long-lived access token server-side.

A single Splash deployment serves multiple per-room dashboards selected by URL path:

| Path | Dashboard | Target device |
|------|-----------|---------------|
| `/` | Landing picker | Any browser |
| `/kitchen` | Kitchen (fridge/freezer badges, weather, lights, shades, label printer, media, timers) | Samsung Family Hub fridge (1080x1920 portrait) |
| `/gym` | Gym (clock, room sensors, weather, lights, fan, shades, media) | Amazon Fire Tablet HD 10 (1920x1080 landscape) |

## ⚠️ Security Notice — Local Network Use Only

**Splash has no authentication of its own.** Your `HA_TOKEN` stays on the server — the browser never sees it, and there is no config endpoint that exposes it — but anyone who can reach Splash's HTTP port can still drive Home Assistant through the proxy:

- The WebSocket endpoint at `/api/ws` is terminated by Splash, which injects `HA_TOKEN` server-side before forwarding to HA. Connecting to it gives you the full HA WebSocket API (get/set any entity, call any service).
- The HTTP endpoint at `/api/ha-proxy/*` forwards to HA with `Authorization: Bearer HA_TOKEN`. Anyone who can reach it can call any HA REST endpoint.

This is intentional for a LAN-attached kiosk (a fridge on your home Wi-Fi) but makes the service **completely unsafe to expose to the public internet**. Before you run this:

- **Bind it only to a trusted local network.** Do not port-forward it, do not put it behind a public reverse proxy, and do not expose it through Cloudflare Tunnel, Tailscale Funnel, ngrok, or anything else that makes it publicly reachable.
- **Run a firewall** on the host and/or network that blocks inbound traffic on the Splash port (default `3000`) from anything outside your LAN.
- **Treat the `HA_TOKEN` in `.env` as a sensitive secret.** Use a dedicated long-lived token scoped for this dashboard so you can revoke it without disturbing other integrations.
- **If you need remote access**, put this behind a VPN (WireGuard, Tailscale ACL'd to your devices, etc.) — not a public endpoint.

You have been warned. If your Home Assistant gets popped because you exposed this to the internet, that's on you.

## Features

- **Real-time entity updates** via WebSocket subscription
- **Weather card** with current conditions, 6 detail rows (humidity, wind, pressure, visibility, sunrise/sunset), and 5-day forecast with animated SVG icons
- **Light tiles** with HA-style brightness bars and tap-to-toggle
- **Cover controls** for shades (open/stop/close)
- **Label printer** form with bidirectional sync to HA input entities
- **Media player** with album art, seekable progress bar, transport controls, shuffle/repeat, and HA-style volume bar
- **Digital clock** with bold date display
- **Sensor badges** for fridge/freezer temperature, door status, and water filter life
- **Auto-reconnect** with exponential backoff on WebSocket disconnect
- **Dark theme** matching the ios-dark-mode-blue-red HA theme

## Screenshots

Splash is designed for the Samsung Family Hub fridge's 1080×1920 portrait display. Live data shown below — clock, fridge/freezer badges, weather + 5-day forecast, light tiles, label printer, and the now-playing media player.

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/dashboard.png" alt="Default dashboard view" width="320">
      <br><sub><b>Default state</b><br>(label fields populated, lights off)</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/dashboard-lights-on.png" alt="Dashboard with lights on" width="320">
      <br><sub><b>Lights on</b><br>(brightness bars + Shades open)</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/dashboard-timer-active.png" alt="Dashboard with active timers" width="320">
      <br><sub><b>Active timers</b><br>(MQTT-backed kitchen timers)</sub>
    </td>
  </tr>
</table>

## Quick Start

### Docker (recommended)

```bash
cp .env.example .env
# Edit .env with your HA URL and long-lived access token
docker compose up --build -d
```

### Local

```bash
cp .env.example .env
# Edit .env with your HA URL and long-lived access token
npm start
```

Then open `http://localhost:<PORT>` in a browser (default port 3000).

## Configuration

Copy `.env.example` to `.env` and fill in:

| Variable | Required | Description |
|----------|----------|-------------|
| `HA_URL` | Yes | Your Home Assistant URL (e.g., `http://homeassistant.local:8123`) |
| `HA_TOKEN` | Yes | A [long-lived access token](https://www.home-assistant.io/docs/authentication/#your-account-profile) from HA |
| `PORT` | No | Server port (default: `3000`) |

## Behind a Reverse Proxy (nginx / NPM)

If you front Splash with nginx (or a UI like Nginx Proxy Manager) for TLS, hostname routing, or LAN-only IP allowlisting, you'll want to enable gzip on the proxied responses. nginx ships with `gzip on` for files it serves itself, but **does not compress upstream responses by default** (`gzip_proxied off`), so without this Splash's JS/CSS goes to the browser uncompressed.

Add the following to your nginx site config — or, in Nginx Proxy Manager, paste it into the proxy host's **Advanced → Custom Nginx Configuration** field:

```
gzip on;
gzip_proxied any;
gzip_vary on;
gzip_min_length 256;
gzip_types
  text/plain
  text/css
  application/javascript
  application/json
  image/svg+xml;
```

Verify after applying:

```bash
curl -sI -H 'Accept-Encoding: gzip' https://<your-splash-host>/js/timer.js
```

You should see `content-encoding: gzip` and `vary: Accept-Encoding` in the response. The total per-page payload drops from ~100 KB to ~30 KB on the wire, which makes a real difference on the slower kiosk browsers (Tizen, Fire HD).

Splash itself sets per-asset `ETag` headers based on file mtime + size, so once the response is gzipped at the edge, repeat reloads on the kiosk return `304 Not Modified` (no body) until you actually push a new image — at which point the mtimes change, the ETags change, and the kiosk picks up the new bytes on the next reload.

## Getting a Long-Lived Access Token

1. Open your Home Assistant instance
2. Click your profile icon (bottom-left)
3. Scroll to "Long-Lived Access Tokens"
4. Click "Create Token", give it a name, and copy the token

## Project Structure

```
server.js              Node.js HTTP + WebSocket proxy (depends only on `ws`)
Dockerfile             Alpine-based Docker image
docker-compose.yml     Single service, reads config from .env
public/
  index.html           Landing picker (links to /kitchen and /gym)
  kitchen.html         Kitchen dashboard (Samsung fridge)
  gym.html             Gym dashboard (Fire Tablet)
  css/style.css        Dark theme styles + per-dashboard layout sections
  js/
    ha-websocket.js    WebSocket client with auth + subscriptions
    icons.js           MDI icon fetcher from CDN with fallbacks
    app.js             Orchestrator: inits only modules whose root element is on the page
    clock.js           Digital clock
    badges.js          Data-driven badges (data-format="temperature|humidity|filter|door")
    weather.js         Weather + forecast via subscribe_forecast
    lights.js          Light tiles with brightness bars (.tile.tile-light)
    shades.js          Cover open/stop/close controls (.tile.tile-cover)
    fan.js             Fan toggle tile (.tile.tile-fan)
    label-printer.js   Label form with bidirectional HA sync (kitchen only)
    media-player.js    Media controls, progress, volume (reads #media-player[data-entity])
    timer.js           MQTT-backed kitchen timers (simple-timer-card compatible)
  icons/               Weather SVG icons
```

Modules are DOM-driven: each dashboard HTML file declares which entities it binds to using `data-entity` attributes, and modules discover their entities by scanning the DOM at init. To add a new room, drop in `public/<room>.html` and add a `PAGE_ROUTES` entry in `server.js`.

## Tracked Entities

### Shared (both dashboards)

- `weather.local_weather` + `sun.sun` -- weather and sunrise/sunset

### Kitchen (`/kitchen`)

- `sensor.kitchen_samsung_refrigerator_fridge_temperature`, `sensor.kitchen_samsung_refrigerator_freezer_temperature` -- fridge/freezer temperature badges
- `binary_sensor.kitchen_samsung_refrigerator_fridge_door_open`, `binary_sensor.kitchen_samsung_refrigerator_freezer_door_open` -- fridge/freezer door badges
- `sensor.family_hub_water_filter_remaining` -- water filter life badge
- `light.kitchen_lights`, `light.kitchen_cabinet_lights`, `light.sink_accent_lights` -- light tiles
- `cover.kitchen_shades` -- shade controls
- `input_text.label_text_first/second/third`, `input_number.label_copies`, `input_datetime.label_date`, `input_boolean.print_date` -- label printer
- `media_player.living_room_speakers` -- media player
- `sensor.simple_timer_store` -- MQTT-backed kitchen timers

### Gym (`/gym`)

- `sensor.gym_sensor_temperature`, `sensor.gym_sensor_humidity` -- temperature/humidity badges
- `binary_sensor.gym_sliding_door_open` -- sliding door badge
- `light.gym_lights` -- light tile with brightness slider
- `fan.gym_fan` -- fan toggle tile
- `cover.gym_shades` -- shade controls
- `media_player.gym_speakers` -- media player

## Attribution

Splash is a from-scratch implementation, but it draws heavily on the visual design, behavior, and asset work of several excellent projects in the Home Assistant community. Thank you to their authors.

- **[amCharts Weather Icons](https://www.amcharts.com/free-animated-svg-weather-icons/)** (ammap.com) — the animated weather SVGs in `public/icons/` are from the amCharts free weather icon pack (CC BY 4.0).
- **[Pictogrammers Material Design Icons](https://pictogrammers.com/)** (`@mdi/svg`) — tile/badge icon path data in `public/js/mdi-paths.js` (Apache-2.0).
- **[bramkragten/weather-card](https://github.com/bramkragten/weather-card)** — the HACS weather card whose day/night icon mapping and overall forecast layout Splash's weather module mirrors.
- **[basnijholt/lovelace-ios-themes](https://github.com/basnijholt/lovelace-ios-themes)** — the `ios-dark-mode-blue-red` theme colors, card styling, and background image vendored at `public/img/homekit-bg-blue-red.jpg`.
- **[eyalgal/simple-timer-card](https://github.com/eyalgal/simple-timer-card)** — the MQTT hybrid storage protocol that Splash's timer module is wire-compatible with.
- **[Home Assistant Frontend](https://github.com/home-assistant/frontend)** — the source of the media-player progress calculation pattern (`media_position + (now - media_position_updated_at)`) and the visual language for brightness/volume bars, tile cards, and badges.

Full license texts and notices: [`THIRD_PARTY_LICENSES.md`](./THIRD_PARTY_LICENSES.md) (also served at `/licenses/THIRD_PARTY_LICENSES.md`).

## License

Splash is released under the [MIT License](./LICENSE).
