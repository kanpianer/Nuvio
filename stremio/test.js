/**
 * Verification Suite for Stremio Addon HTTP Service & JSON Schema
 */

const http = require('http');
const assert = require('assert');
const handleRequest = require('./handler.js');
const { parseStremioRequest, toStremioStream } = require('./converter.js');

async function fetchJson(url) {
  const res = await fetch(url);
  const cors = res.headers.get('access-control-allow-origin');
  const data = await res.json();
  return { status: res.status, cors, data };
}

function runUnitChecks() {
  console.log('🧪 Running Stremio parser & stream converter unit checks...');

  const movieImdb = parseStremioRequest('movie', 'tt15398776');
  assert.deepStrictEqual(movieImdb, {
    mediaType: 'movie',
    lookupId: 'tt15398776',
    season: null,
    episode: null
  });

  const seriesImdb = parseStremioRequest('series', 'tt0944947:2:5');
  assert.deepStrictEqual(seriesImdb, {
    mediaType: 'tv',
    lookupId: 'tt0944947',
    season: 2,
    episode: 5
  });

  const tmdbSeries = parseStremioRequest('series', 'tmdb:1399:1:3');
  assert.deepStrictEqual(tmdbSeries, {
    mediaType: 'tv',
    lookupId: '1399',
    season: 1,
    episode: 3
  });

  const converted = toStremioStream({
    name: 'Fli.cx Dedicated',
    title: 'Deadpool & Wolverine (2024)',
    url: 'https://s.fli.cx/example/master.m3u8',
    quality: '4K',
    size: '12.4 GB',
    headers: { Referer: 'https://fli.cx/', Origin: 'https://fli.cx' },
    subtitles: [
      { url: 'https://fli.cx/sub/en.vtt', language: 'en', name: 'English' },
      { url: 'https://fli.cx/sub/zh.vtt', language: 'zh-CN', name: 'Chinese' }
    ]
  }, 'flicx_hd');

  assert.strictEqual(converted.name, 'Fli.cx Dedicated\n4K');
  assert.strictEqual(converted.url, 'https://s.fli.cx/example/master.m3u8');
  assert.strictEqual(converted.behaviorHints.notWebReady, true);
  assert.deepStrictEqual(converted.behaviorHints.proxyHeaders.request, {
    Referer: 'https://fli.cx/',
    Origin: 'https://fli.cx'
  });
  assert.strictEqual(converted.subtitles.length, 2);
  assert.strictEqual(converted.subtitles[0].lang, 'eng');
  assert.strictEqual(converted.subtitles[1].lang, 'zho');

  console.log('✅ Unit checks passed.\n');
}

async function runHttpTests() {
  const server = http.createServer((req, res) => handleRequest(req, res));

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`🌐 Ephemeral Stremio test server started at ${baseUrl}`);

  try {
    // 1. Default Manifest
    const manifestRes = await fetchJson(`${baseUrl}/manifest.json`);
    assert.strictEqual(manifestRes.status, 200);
    assert.strictEqual(manifestRes.cors, '*');
    assert.strictEqual(manifestRes.data.id, 'org.nuvio.hd.hdmaster');
    assert(manifestRes.data.types.includes('series'));
    assert(!manifestRes.data.types.includes('tv'));
    console.log('✅ GET /manifest.json verified');

    // 2. Addons Index
    const addonsRes = await fetchJson(`${baseUrl}/addons.json`);
    assert.strictEqual(addonsRes.status, 200);
    assert.strictEqual(addonsRes.data.addons.length, 10);
    console.log(`✅ GET /addons.json verified (${addonsRes.data.addons.length} addons)`);

    // 3. Per-provider Manifest
    const flicxManifest = await fetchJson(`${baseUrl}/flicx_hd/manifest.json`);
    assert.strictEqual(flicxManifest.status, 200);
    assert.strictEqual(flicxManifest.data.id, 'org.nuvio.hd.flicx_hd');
    console.log('✅ GET /flicx_hd/manifest.json verified');

    // 4. Unknown provider 404
    const notFound = await fetchJson(`${baseUrl}/does_not_exist/manifest.json`);
    assert.strictEqual(notFound.status, 404);
    console.log('✅ GET /unknown/manifest.json returns 404');

    // 5. Movie stream via IMDb ID (Deadpool & Wolverine: tt6263850)
    console.log('🧪 Testing GET /flicx_hd/stream/movie/tt6263850.json ...');
    const movieStreamRes = await fetchJson(`${baseUrl}/flicx_hd/stream/movie/tt6263850.json`);
    assert.strictEqual(movieStreamRes.status, 200);
    assert(Array.isArray(movieStreamRes.data.streams), 'Expected streams array');
    assert(movieStreamRes.data.streams.length > 0, 'Expected at least 1 Fli.cx stream for tt6263850');
    const firstStream = movieStreamRes.data.streams[0];
    assert(firstStream.url && firstStream.name && firstStream.behaviorHints);
    console.log(`✅ Returned ${movieStreamRes.data.streams.length} Stremio movie stream(s), sample:`, JSON.stringify({
      name: firstStream.name,
      title: firstStream.title,
      url: firstStream.url.slice(0, 60) + '...',
      subtitlesCount: (firstStream.subtitles || []).length,
      behaviorHints: firstStream.behaviorHints
    }));

    // 6. Series stream via tmdb: prefix + S:E (Game of Thrones S1E1: tmdb:1399:1:1 via hdmaster)
    console.log('🧪 Testing GET /stream/series/tmdb:1399:1:1.json (HD Master)...');
    const seriesStreamRes = await fetchJson(`${baseUrl}/stream/series/tmdb:1399:1:1.json`);
    assert.strictEqual(seriesStreamRes.status, 200);
    assert(Array.isArray(seriesStreamRes.data.streams), 'Expected streams array');
    assert(seriesStreamRes.data.streams.length > 0, 'Expected at least 1 HD Master stream for tmdb:1399:1:1');
    console.log(`✅ Returned ${seriesStreamRes.data.streams.length} Stremio series stream(s) from HD Master`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  runUnitChecks();
  await runHttpTests();
  console.log('\n🎉 All Stremio Addon JSON & HTTP checks passed!\n');
}

main().catch((err) => {
  console.error('❌ Stremio test failed:', err);
  process.exit(1);
});
