# Splash

A lightweight, standalone Home Assistant dashboard built for a Samsung Tizen smart fridge. Uses vanilla HTML/CSS/JS with zero dependencies -- no frameworks, no build step, no npm packages.

The standard Home Assistant frontend loads 100+ JavaScript files which is too heavy for Tizen's limited browser. This dashboard connects directly to HA's WebSocket API and renders everything with minimal DOM manipulation.

## Features

- **Real-time entity updates** via WebSocket subscription
- **Weather card** with current conditions, 6 detail rows (humidity, wind, pressure, visibility, sunrise/sunset), and 5-day forecast with animated SVG icons
- **Light tiles** with HA-style brightness bars and tap-to-toggle
- **Cover controls** for shades (open/stop/close)
- **Label printer** form with bidirectional sync to HA input entities
- **Media player** with album art, seekable progress bar, transport controls, shuffle/repeat, and HA-style volume bar
- **Digital clock** with bold date display
- **Sensor badges** for indoor temperature, humidity, and window status
- **Auto-reconnect** with exponential backoff on WebSocket disconnect
- **Dark theme** matching the ios-dark-mode-blue-red HA theme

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

## Getting a Long-Lived Access Token

1. Open your Home Assistant instance
2. Click your profile icon (bottom-left)
3. Scroll to "Long-Lived Access Tokens"
4. Click "Create Token", give it a name, and copy the token

## Project Structure

```
server.js              Zero-dependency Node.js HTTP server
Dockerfile             Alpine-based Docker image
docker-compose.yml     Single service, reads config from .env
public/
  index.html           Dashboard layout
  css/style.css        Dark theme styles
  js/
    ha-websocket.js    WebSocket client with auth + subscriptions
    icons.js           MDI icon fetcher from CDN with fallbacks
    app.js             Module orchestrator + connection status
    clock.js           Digital clock
    badges.js          Sensor badges (temp, humidity, window)
    weather.js         Weather + forecast via subscribe_forecast
    lights.js          Light tiles with brightness bars
    shades.js          Cover open/stop/close controls
    label-printer.js   Label form with bidirectional HA sync
    media-player.js    Media controls, progress, volume
  icons/               Weather SVG icons
```

## Tracked Entities

The dashboard monitors these Home Assistant entities:

- `weather.local_weather` + `sun.sun` -- weather and sunrise/sunset
- `sensor.weather_station_indoor_temperature` -- indoor temp badge
- `sensor.weather_station_indoor_humidity` -- humidity badge
- `binary_sensor.kitchen_window_window_door_is_open` -- window badge
- `light.kitchen_lights`, `light.kitchen_cabinet_lights`, `light.sink_accent_lights` -- light tiles
- `cover.kitchen_shades` -- shade controls
- `input_text.label_text_first/second/third`, `input_number.label_copies`, `input_datetime.label_date`, `input_boolean.print_date` -- label printer
- `media_player.living_room_speakers` -- media player
