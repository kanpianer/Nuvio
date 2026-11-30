/**
 * Nuvio-to-Stremio Stream & ID Converter
 * Resolves Stremio /stream/:type/:id.json requests against Nuvio scrapers
 * and formats the output according to the Stremio Addon Protocol JSON schema.
 */

const path = require('path');
const { resolveTmdbId } = require('../src/common/tmdb.js');
const { getAllStremioAddons } = require('./manifests.js');

const IMDB_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const imdbToTmdbCache = new Map();

const ISO_639_1_TO_2 = {
  en: 'eng',
  zh: 'zho',
  'zh-cn': 'zho',
  'zh-tw': 'zho',
  ja: 'jpn',
  ko: 'kor',
  es: 'spa',
  fr: 'fre',
  de: 'ger',
  it: 'ita',
  pt: 'por',
  ru: 'rus',
  ar: 'ara',
  hi: 'hin',
  th: 'tha',
  vi: 'vie',
  id: 'ind',
  tr: 'tur',
  nl: 'dut',
  pl: 'pol',
  sv: 'swe',
  no: 'nor',
  da: 'dan',
  fi: 'fin',
  cs: 'cze',
  hu: 'hun',
  ro: 'rum',
  el: 'gre',
  he: 'heb',
  uk: 'ukr'
};

/**
 * Normalize subtitle language code to Stremio-friendly 3-letter ISO-639-2 code when known.
 * @param {string} rawLang
 * @returns {string}
 */
function normalizeSubtitleLang(rawLang) {
  const code = String(rawLang || '').trim().toLowerCase();
  if (!code) return 'und';
  if (ISO_639_1_TO_2[code]) return ISO_639_1_TO_2[code];
  const base = code.split(/[-_]/)[0];
  if (ISO_639_1_TO_2[base]) return ISO_639_1_TO_2[base];
  return code;
}

/**
 * Convert Nuvio subtitle entries into Stremio Subtitle JSON objects ({ id, url, lang }).
 * @param {Array} subtitles
 * @returns {Array<{id: string, url: string, lang: string}>}
 */
function convertSubtitles(subtitles) {
  if (!Array.isArray(subtitles) || subtitles.length === 0) return [];
  const seen = new Set();
  const out = [];

  for (let i = 0; i < subtitles.length; i++) {
    const sub = subtitles[i];
    if (!sub || !sub.url || seen.has(sub.url)) continue;
    seen.add(sub.url);

    const lang = normalizeSubtitleLang(sub.lang || sub.language);
    out.push({
      id: String(sub.id || `${lang}-${out.length + 1}`),
      url: String(sub.url),
      lang
    });
  }
  return out;
}

/**
 * Parse Stremio type and ID (e.g. 'tt15398776', 'tt0944947:1:1', 'tmdb:872585', 'tmdb:1399:1:1').
 * @param {string} stremioType
 * @param {string} rawId
 * @returns {{ mediaType: 'movie'|'tv', lookupId: string, season: number|null, episode: number|null }|null}
 */
function parseStremioRequest(stremioType, rawId) {
  const typeLower = String(stremioType || '').trim().toLowerCase();
  let mediaType = null;
  if (typeLower === 'movie') {
    mediaType = 'movie';
  } else if (typeLower === 'series' || typeLower === 'tv') {
    mediaType = 'tv';
  } else {
    return null;
  }

  let decoded = decodeURIComponent(String(rawId || '').trim()).replace(/\.json$/i, '');
  if (!decoded) return null;

  let isTmdbPrefix = false;
  if (/^tmdb:/i.test(decoded)) {
    isTmdbPrefix = true;
    decoded = decoded.slice(5);
  }

  const parts = decoded.split(':').filter(Boolean);
  if (parts.length === 0) return null;

  const baseId = parts[0];
  let season = null;
  let episode = null;

  if (mediaType === 'tv') {
    season = parts.length >= 2 ? parseInt(parts[1], 10) : 1;
    episode = parts.length >= 3 ? parseInt(parts[2], 10) : 1;
    if (!Number.isFinite(season) || season <= 0) season = 1;
    if (!Number.isFinite(episode) || episode <= 0) episode = 1;
  }

  if (!isTmdbPrefix && !/^tt\d+$/i.test(baseId) && !/^\d+$/.test(baseId)) {
    return null;
  }

  return {
    mediaType,
    lookupId: baseId,
    season,
    episode
  };
}

/**
 * Resolve IMDb or numeric TMDB ID with in-memory TTL cache.
 * @param {string} lookupId
 * @param {'movie'|'tv'} mediaType
 * @returns {Promise<number|null>}
 */
async function resolveCachedTmdbId(lookupId, mediaType) {
  if (/^\d+$/.test(lookupId)) {
    const num = parseInt(lookupId, 10);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  const cacheKey = `${mediaType}:${lookupId.toLowerCase()}`;
  const cached = imdbToTmdbCache.get(cacheKey);
  if (cached && Date.now() - cached.at < IMDB_CACHE_TTL_MS) {
    return cached.tmdbId;
  }

  const tmdbId = await resolveTmdbId(lookupId, mediaType === 'tv');
  if (tmdbId) {
    imdbToTmdbCache.set(cacheKey, { tmdbId, at: Date.now() });
  }
  return tmdbId;
}

/**
 * Convert a normalized Nuvio stream object into a Stremio Stream JSON object.
 * @param {Object} stream
 * @param {string} providerId
 * @returns {Object}
 */
function toStremioStream(stream, providerId = 'hdmaster') {
  const quality = stream.quality ? String(stream.quality).trim() : 'HD';
  const rawName = String(stream.name || 'Nuvio HD').trim();
  const hasQualityInName = new RegExp(`\\b${quality.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(rawName);
  const stremioName = hasQualityInName ? rawName : `${rawName}\n${quality}`;

  const titleLines = [];
  if (stream.title) {
    titleLines.push(String(stream.title).trim());
  }
  const metaParts = [];
  if (quality) metaParts.push(`📺 ${quality}`);
  if (stream.size && !String(stream.title || '').includes(String(stream.size))) {
    metaParts.push(`💾 ${stream.size}`);
  }
  const subtitles = convertSubtitles(stream.subtitles);
  if (subtitles.length > 0) {
    metaParts.push(`💬 ${subtitles.length} subs`);
  }
  if (metaParts.length > 0) {
    titleLines.push(metaParts.join('  |  '));
  }

  const hasCustomHeaders = Boolean(stream.headers && typeof stream.headers === 'object' && Object.keys(stream.headers).length > 0);
  const isMkv = /\.mkv(\?|$)/i.test(String(stream.url || ''));

  const behaviorHints = {
    notWebReady: hasCustomHeaders || isMkv,
    bingeGroup: `nuvio-${providerId}-${quality.toLowerCase()}`
  };

  if (hasCustomHeaders) {
    behaviorHints.proxyHeaders = {
      request: Object.assign({}, stream.headers)
    };
  }

  const out = {
    name: stremioName,
    title: titleLines.join('\n') || rawName,
    url: stream.url,
    behaviorHints
  };

  if (subtitles.length > 0) {
    out.subtitles = subtitles;
  }

  return out;
}

/**
 * Load a whitelisted Nuvio scraper module by provider ID.
 * @param {string} providerId
 * @returns {Object|null}
 */
function loadProvider(providerId) {
  const addons = getAllStremioAddons();
  const entry = addons.find(a => a.id === providerId);
  if (!entry) return null;

  const modulePath = path.join(__dirname, '..', 'src', entry.id, 'index.js');
  return require(modulePath);
}

/**
 * Execute a Nuvio provider and return Stremio-formatted { streams: [...] } payload.
 * @param {string} providerId
 * @param {string} stremioType
 * @param {string} rawId
 * @returns {Promise<{ streams: Array }|null>} Returns null if providerId is invalid.
 */
async function getStremioStreams(providerId, stremioType, rawId) {
  const provider = loadProvider(providerId);
  if (!provider || typeof provider.getStreams !== 'function') {
    return null;
  }

  const parsed = parseStremioRequest(stremioType, rawId);
  if (!parsed) {
    return { streams: [] };
  }

  const tmdbId = await resolveCachedTmdbId(parsed.lookupId, parsed.mediaType);
  if (!tmdbId) {
    return { streams: [] };
  }

  const nuvioStreams = await provider.getStreams(
    String(tmdbId),
    parsed.mediaType,
    parsed.season,
    parsed.episode
  );

  const streams = (Array.isArray(nuvioStreams) ? nuvioStreams : [])
    .filter(s => s && s.url)
    .map(s => toStremioStream(s, providerId));

  return { streams };
}

module.exports = {
  parseStremioRequest,
  resolveCachedTmdbId,
  convertSubtitles,
  toStremioStream,
  getStremioStreams
};
