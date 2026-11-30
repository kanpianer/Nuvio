/**
 * HTTP Request Handler for Stremio Addons
 * Compatible with both Node.js http.Server and Vercel Serverless Functions.
 */

const { getAllStremioAddons, getStremioManifest } = require('./manifests.js');
const { getStremioStreams } = require('./converter.js');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

/**
 * Send JSON response with Stremio-required CORS headers.
 * @param {import('http').ServerResponse} res
 * @param {number} statusCode
 * @param {Object} data
 * @param {number} [cacheSeconds=0]
 */
function sendJson(res, statusCode, data, cacheSeconds = 0) {
  const headers = Object.assign({}, CORS_HEADERS, {
    'Content-Type': 'application/json; charset=utf-8'
  });
  if (cacheSeconds > 0) {
    headers['Cache-Control'] = `public, max-age=${cacheSeconds}`;
  }
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(data, null, 2));
}

/**
 * Escape HTML special characters for landing page output.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Determine external base URL from incoming request headers.
 * @param {import('http').IncomingMessage} req
 * @returns {string}
 */
function getBaseUrl(req) {
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || 'http').split(',')[0].trim();
  const host = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '127.0.0.1:7000').split(',')[0].trim();
  return `${proto}://${host}`;
}

/**
 * Build Stremio addon index JSON payload.
 * @param {string} baseUrl
 * @returns {Object}
 */
function buildAddonsIndex(baseUrl) {
  const addons = getAllStremioAddons().map(({ id, manifest }) => {
    const manifestPath = id === 'hdmaster' ? '/manifest.json' : `/${id}/manifest.json`;
    return {
      id,
      manifestUrl: `${baseUrl}${manifestPath}`,
      manifest
    };
  });
  return { addons };
}

/**
 * Render simple HTML landing page with Stremio one-click install buttons.
 * @param {import('http').ServerResponse} res
 * @param {string} baseUrl
 */
function sendLandingPage(res, baseUrl) {
  const { addons } = buildAddonsIndex(baseUrl);
  const cardsHtml = addons
    .map(({ id, manifestUrl, manifest }) => {
      const stremioLink = manifestUrl.replace(/^https?:\/\//i, 'stremio://');
      const isDefault = id === 'hdmaster';
      return `
      <div class="card${isDefault ? ' featured' : ''}">
        <div class="card-head">
          ${manifest.logo ? `<img src="${escapeHtml(manifest.logo)}" alt="" width="40" height="40">` : ''}
          <div>
            <h2>${escapeHtml(manifest.name)}</h2>
            <code>${escapeHtml(manifest.id)}</code>
          </div>
        </div>
        <p>${escapeHtml(manifest.description)}</p>
        <div class="url-box">${escapeHtml(manifestUrl)}</div>
        <div class="actions">
          <a class="btn primary" href="${escapeHtml(stremioLink)}">安装到 Stremio</a>
          <a class="btn" href="${escapeHtml(manifestUrl)}" target="_blank">查看 manifest.json</a>
        </div>
      </div>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nuvio Ultra HD - Stremio Addons</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0d1117; color: #e6edf3; margin: 0; padding: 32px 16px; }
    .container { max-width: 960px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    .subtitle { color: #8b949e; margin: 0 0 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 16px; }
    .card { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 18px; display: flex; flex-direction: column; gap: 12px; }
    .card.featured { border-color: #8957e5; box-shadow: 0 0 0 1px rgba(137,87,229,0.4); grid-column: 1 / -1; }
    .card-head { display: flex; align-items: center; gap: 12px; }
    .card-head h2 { margin: 0; font-size: 18px; }
    .card-head code { color: #8b949e; font-size: 12px; }
    .card p { margin: 0; color: #b1bac4; font-size: 14px; line-height: 1.5; }
    .url-box { background: #0d1117; border: 1px solid #30363d; border-radius: 6px; padding: 8px 10px; font-family: monospace; font-size: 12px; word-break: break-all; color: #79c0ff; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn { text-decoration: none; padding: 8px 14px; border-radius: 6px; font-size: 13px; border: 1px solid #30363d; color: #e6edf3; background: #21262d; }
    .btn.primary { background: #7b42bc; border-color: #8957e5; font-weight: 600; }
    .footer { margin-top: 28px; color: #8b949e; font-size: 13px; }
    .footer a { color: #79c0ff; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Nuvio Ultra HD (1080P / 4K) — Stremio Addons</h1>
    <p class="subtitle">标准 Stremio Addon 协议 JSON 服务：仅保留 1080P / 1440P / 4K 高清流，自动多维去重。</p>
    <div class="grid">${cardsHtml}</div>
    <p class="footer">全部 Addon 索引 JSON：<a href="${escapeHtml(baseUrl)}/addons.json">/addons.json</a></p>
  </div>
</body>
</html>`;

  res.writeHead(200, Object.assign({}, CORS_HEADERS, {
    'Content-Type': 'text/html; charset=utf-8'
  }));
  res.end(html);
}

/**
 * Handle an incoming Stremio Addon HTTP request.
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 */
async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    const baseUrl = getBaseUrl(req);

    if (pathname === '/') {
      sendLandingPage(res, baseUrl);
      return;
    }

    if (pathname === '/addons.json') {
      sendJson(res, 200, buildAddonsIndex(baseUrl), 3600);
      return;
    }

    if (pathname === '/manifest.json') {
      const manifest = getStremioManifest('hdmaster');
      if (!manifest) {
        sendJson(res, 404, { error: 'Default manifest not found' });
        return;
      }
      sendJson(res, 200, manifest, 3600);
      return;
    }

    // Default aggregator stream route: /stream/:type/:id.json
    let match = pathname.match(/^\/stream\/([^/]+)\/(.+?)\.json$/i);
    if (match) {
      const result = await getStremioStreams('hdmaster', match[1], match[2]);
      if (!result) {
        sendJson(res, 404, { error: 'Addon not found' });
        return;
      }
      sendJson(res, 200, result, 300);
      return;
    }

    // Per-provider manifest route: /:provider/manifest.json
    match = pathname.match(/^\/([^/]+)\/manifest\.json$/i);
    if (match) {
      const manifest = getStremioManifest(match[1]);
      if (!manifest) {
        sendJson(res, 404, { error: `Unknown addon: ${match[1]}` });
        return;
      }
      sendJson(res, 200, manifest, 3600);
      return;
    }

    // Per-provider stream route: /:provider/stream/:type/:id.json
    match = pathname.match(/^\/([^/]+)\/stream\/([^/]+)\/(.+?)\.json$/i);
    if (match) {
      const result = await getStremioStreams(match[1], match[2], match[3]);
      if (!result) {
        sendJson(res, 404, { error: `Unknown addon: ${match[1]}` });
        return;
      }
      sendJson(res, 200, result, 300);
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    console.error('[Stremio Addon] Request error:', err);
    sendJson(res, 500, { error: 'Internal Server Error', streams: [] });
  }
}

module.exports = handleRequest;
