'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const contents = fs.readFileSync(envPath, 'utf-8');
  for (const line of contents.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const PORT = parseInt(process.env.PORT, 10) || 3000;
const HA_URL = process.env.HA_URL;
const HA_TOKEN = process.env.HA_TOKEN;

if (!HA_URL || !HA_TOKEN) {
  console.error('ERROR: HA_URL and HA_TOKEN environment variables are required.');
  console.error('Copy .env.example to .env and fill in your values.');
  process.exit(1);
}

const HA_PARSED = new URL(HA_URL);
const HA_IS_HTTPS = HA_PARSED.protocol === 'https:';
const HA_WS_URL = HA_URL.replace(/^http/, 'ws') + '/api/websocket';

const PUBLIC_DIR = path.join(__dirname, 'public');
const HA_PROXY_PREFIX = '/api/ha-proxy';
const WS_PATH = '/api/ws';

const PAGE_ROUTES = {
  '/':          '/index.html',
  '/kitchen':   '/kitchen.html',
  '/kitchen/':  '/kitchen.html',
  '/gym':       '/gym.html',
  '/gym/':      '/gym.html',
};

function serveStatic(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  // Use mtime+size as a weak ETag so the browser can revalidate cheaply: a new
  // image redeploy gives the file a new mtime, the ETag changes, and the kiosk
  // picks up the new bytes on the next reload. Until then, repeat reloads come
  // back as 304 Not Modified with no body.
  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const headers = {
      'Content-Type': mime,
      'Cache-Control': 'no-cache',
      'ETag': etag,
    };

    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }
      res.writeHead(200, headers);
      res.end(data);
    });
  });
}

function proxyHaHttp(req, res, tail) {
  // Only allow HA API paths; reject anything that tries to escape.
  if (!tail.startsWith('/api/') || tail.includes('..')) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }

  // Send a minimal, well-known header set. Proxies/CDNs in front of HA
  // sometimes reject requests with unexpected headers forwarded from the
  // browser (e.g. a stale Host or cookies from the Splash origin).
  const headers = {
    'Authorization': `Bearer ${HA_TOKEN}`,
    'Accept': req.headers['accept'] || '*/*',
    'User-Agent': req.headers['user-agent'] || 'splash-proxy',
  };
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
  if (req.headers['range']) headers['Range'] = req.headers['range'];

  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const options = {
    hostname: HA_PARSED.hostname,
    port: HA_PARSED.port || (HA_IS_HTTPS ? 443 : 80),
    method: req.method,
    path: tail + qs,
    headers: headers,
  };
  if (HA_IS_HTTPS) options.servername = HA_PARSED.hostname;

  const client = HA_IS_HTTPS ? https : http;
  const upstream = client.request(options, (upRes) => {
    res.writeHead(upRes.statusCode || 502, upRes.headers);
    upRes.pipe(res);
  });

  upstream.on('error', (err) => {
    console.error('HA HTTP proxy error:', err.message, 'path:', tail);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Bad Gateway');
    } else {
      res.destroy();
    }
  });

  req.on('close', () => upstream.destroy());
  if (req.method === 'GET' || req.method === 'HEAD') {
    upstream.end();
  } else {
    req.pipe(upstream);
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  if (pathname === HA_PROXY_PREFIX || pathname.startsWith(HA_PROXY_PREFIX + '/')) {
    const tail = pathname.slice(HA_PROXY_PREFIX.length) || '/';
    proxyHaHttp(req, res, tail);
    return;
  }

  let filePath;
  if (PAGE_ROUTES[pathname]) {
    filePath = path.join(PUBLIC_DIR, PAGE_ROUTES[pathname]);
  } else {
    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    filePath = path.join(PUBLIC_DIR, safePath);
  }

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  serveStatic(req, res, filePath);
});

const wss = new WebSocket.Server({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname !== WS_PATH) {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (clientWs) => {
    proxyWsConnection(clientWs);
  });
});

function proxyWsConnection(clientWs) {
  let upstreamReady = false;
  let authInjected = false;
  let closed = false;
  const pendingClientMessages = [];

  const upstream = new WebSocket(HA_WS_URL);

  function closeBoth(code, reason) {
    if (closed) return;
    closed = true;
    try { clientWs.close(code || 1000, reason || ''); } catch (_) { /* ignore */ }
    try { upstream.close(code || 1000, reason || ''); } catch (_) { /* ignore */ }
  }

  function sendUpstream(raw, isBinary) {
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(raw, { binary: isBinary });
    } else {
      pendingClientMessages.push({ raw: raw, isBinary: isBinary });
    }
  }

  function handleClientMessage(raw, isBinary) {
    // Once we've injected the real token into an auth frame, switch to pure
    // passthrough. Until then, sniff each text frame for a type:"auth" message
    // and rewrite its access_token. Non-JSON / binary frames are forwarded.
    if (authInjected || isBinary) {
      sendUpstream(raw, isBinary);
      return;
    }

    const text = typeof raw === 'string' ? raw : raw.toString('utf8');
    let msg;
    try { msg = JSON.parse(text); } catch (_) {
      sendUpstream(raw, false);
      return;
    }

    if (msg && msg.type === 'auth') {
      msg.access_token = HA_TOKEN;
      authInjected = true;
      sendUpstream(JSON.stringify(msg), false);
      return;
    }

    sendUpstream(raw, false);
  }

  upstream.on('open', () => {
    upstreamReady = true;
    while (pendingClientMessages.length) {
      const pending = pendingClientMessages.shift();
      upstream.send(pending.raw, { binary: pending.isBinary });
    }
  });

  upstream.on('message', (data, isBinary) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(data, { binary: isBinary });
    }
  });

  upstream.on('close', (code, reason) => {
    closeBoth(code, reason ? reason.toString() : '');
  });

  upstream.on('error', (err) => {
    console.error('Upstream HA WS error:', err.message);
    closeBoth(1011, 'upstream error');
  });

  clientWs.on('message', (data, isBinary) => {
    handleClientMessage(data, isBinary);
  });

  clientWs.on('close', (code, reason) => {
    closeBoth(code, reason ? reason.toString() : '');
  });

  clientWs.on('error', (err) => {
    console.error('Client WS error:', err.message);
    closeBoth(1011, 'client error');
  });

  void upstreamReady;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Splash server running on http://0.0.0.0:${PORT}`);
  console.log(`Home Assistant: ${HA_URL} (proxied; token stays server-side)`);
});
