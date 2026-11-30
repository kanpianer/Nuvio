/**
 * Fli.cx Scraper for Nuvio
 * Source: https://fli.cx
 * Extracts Dedicated (Fli.cx) and External (Vega, Sirius, Aldebaran, Rigel, Altair, Spica, Arcturus) 1080P/4K streams.
 */

const { getTmdbMetadata } = require('../tmdb.js');
const {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  extractQualityFromText,
  parseMasterPlaylistQuality
} = require('../utils.js');

const BASE_URL = 'https://fli.cx';
const API_TIMEOUT_MS = 9000;
const PLAYLIST_TIMEOUT_MS = 7000;

const PLAYBACK_HEADERS = {
  'User-Agent': DEFAULT_USER_AGENT,
  'Origin': BASE_URL,
  'Referer': `${BASE_URL}/`
};

// Ordered to match Fli.cx server menu (Dedicated + External)
const SERVER_PRIORITY = [
  'flicx',
  'fli.cx',
  'vega',
  'sirius',
  'aldebaran',
  'rigel',
  'altair',
  'spica',
  'arcturus'
];

const SERVER_DISPLAY_NAMES = {
  flicx: 'Fli.cx',
  'fli.cx': 'Fli.cx',
  vega: 'Vega',
  sirius: 'Sirius',
  aldebaran: 'Aldebaran',
  rigel: 'Rigel',
  altair: 'Altair',
  spica: 'Spica',
  arcturus: 'Arcturus'
};

/**
 * Resolve relative Fli.cx paths to absolute URLs.
 * @param {string} src
 * @returns {string}
 */
function resolveFlicxUrl(src) {
  if (!src) return '';
  if (/^https?:\/\//i.test(src)) return src;
  return `${BASE_URL}${src.startsWith('/') ? '' : '/'}${src}`;
}

/**
 * Fetch and normalize VTT subtitles from Fli.cx, keeping up to 2 tracks per language.
 * @param {string} imdbId
 * @param {'movie'|'tv'} mediaType
 * @param {number|null} season
 * @param {number|null} episode
 * @returns {Promise<Array>}
 */
async function fetchFlicxSubtitles(imdbId, mediaType, season, episode) {
  const url =
    mediaType === 'tv'
      ? `${BASE_URL}/api/subtitles/${encodeURIComponent(imdbId)}/${season}/${episode}`
      : `${BASE_URL}/api/subtitles/${encodeURIComponent(imdbId)}`;

  try {
    const res = await fetchWithTimeout(url, { headers: PLAYBACK_HEADERS }, API_TIMEOUT_MS);
    if (!res.ok) return [];
    const data = await res.json();
    if (!data || !Array.isArray(data.tracks)) return [];

    const countsByLang = new Map();
    const tracks = [];
    for (const track of data.tracks) {
      if (!track || !track.src || !track.language) continue;
      const lang = String(track.language).trim().toLowerCase();
      const count = countsByLang.get(lang) || 0;
      if (count >= 2) continue;
      countsByLang.set(lang, count + 1);

      const labelParts = [lang.toUpperCase()];
      if (track.sdh) labelParts.push('SDH');
      if (track.label) labelParts.push(String(track.label).trim());

      tracks.push({
        url: resolveFlicxUrl(track.src),
        language: lang,
        name: labelParts.join(' · '),
        headers: PLAYBACK_HEADERS
      });
    }
    return tracks;
  } catch (e) {
    return [];
  }
}

/**
 * Validate a candidate Fli.cx HLS source and verify it serves 1080P+ video.
 * @param {Object} source
 * @returns {Promise<{serverKey: string, displayName: string, groupLabel: string, url: string, quality: string}|null>}
 */
async function verifySource(source) {
  const rawName = String(source.name || '').trim().toLowerCase();
  if (!SERVER_DISPLAY_NAMES[rawName]) return null;
  if (source.kind !== 'hls' || !source.src || source.has === false) return null;

  // Reject streams explicitly tagged below 1080p before fetching the playlist
  const declaredQuality = extractQualityFromText(source.quality);
  if (declaredQuality && !['4K', '1440p', '1080p'].includes(declaredQuality)) {
    return null;
  }

  const streamUrl = resolveFlicxUrl(source.src);
  if (!streamUrl) return null;

  try {
    const res = await fetchWithTimeout(streamUrl, { headers: PLAYBACK_HEADERS }, PLAYLIST_TIMEOUT_MS);
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.includes('#EXTM3U')) return null;

    const playlistQuality = parseMasterPlaylistQuality(text);
    const quality = playlistQuality || declaredQuality;
    if (!['4K', '1440p', '1080p'].includes(quality)) {
      return null;
    }

    const displayName = SERVER_DISPLAY_NAMES[rawName];
    const groupLabel = source.group === 'dedicated' ? 'Dedicated' : 'External';
    const canonicalKey = rawName === 'fli.cx' ? 'flicx' : rawName;

    return {
      serverKey: canonicalKey,
      displayName,
      groupLabel,
      url: streamUrl,
      quality
    };
  } catch (e) {
    return null;
  }
}

/**
 * Main scraper entrypoint compatible with Nuvio provider interface.
 * @param {string|number} tmdbId
 * @param {'movie'|'tv'|'series'} mediaType
 * @param {number|null} season
 * @param {number|null} episode
 * @returns {Promise<Array>}
 */
async function getStreams(tmdbId, mediaType = 'movie', season = null, episode = null) {
  try {
    const meta = await getTmdbMetadata(tmdbId, mediaType);
    if (!meta || !meta.imdbId) {
      console.log('[Flicx] Missing IMDb ID from TMDB metadata');
      return [];
    }

    const targetSeason = meta.mediaType === 'tv' ? Number(season) || 1 : null;
    const targetEpisode = meta.mediaType === 'tv' ? Number(episode) || 1 : null;

    const sourcesUrl =
      meta.mediaType === 'tv'
        ? `${BASE_URL}/api/sources/${encodeURIComponent(meta.imdbId)}?s=${targetSeason}&e=${targetEpisode}`
        : `${BASE_URL}/api/sources/${encodeURIComponent(meta.imdbId)}`;

    const [sourcesRes, subtitles] = await Promise.all([
      fetchWithTimeout(sourcesUrl, { headers: PLAYBACK_HEADERS }, API_TIMEOUT_MS),
      fetchFlicxSubtitles(meta.imdbId, meta.mediaType, targetSeason, targetEpisode)
    ]);

    if (!sourcesRes.ok) {
      console.log(`[Flicx] Sources API returned HTTP ${sourcesRes.status}`);
      return [];
    }

    const payload = await sourcesRes.json();
    const rawSources = Array.isArray(payload && payload.sources) ? payload.sources : [];
    if (rawSources.length === 0) return [];

    // Filter to screenshot servers only
    const candidates = rawSources.filter(s => {
      const key = String((s && s.name) || '').trim().toLowerCase();
      return Boolean(SERVER_DISPLAY_NAMES[key]);
    });
    if (candidates.length === 0) return [];

    const verifiedList = await Promise.all(candidates.map(verifySource));

    // Keep one best working stream per screenshot server name (e.g. avoid duplicate Fli.cx URLs)
    const bestByServer = new Map();
    const rankMap = { '4K': 3, '1440p': 2, '1080p': 1 };

    for (const item of verifiedList) {
      if (!item) continue;
      const existing = bestByServer.get(item.serverKey);
      if (!existing || (rankMap[item.quality] || 0) > (rankMap[existing.quality] || 0)) {
        bestByServer.set(item.serverKey, item);
      }
    }

    const displayTitle =
      meta.mediaType === 'tv'
        ? `${meta.enTitle || meta.zhTitle} S${String(targetSeason).padStart(2, '0')}E${String(targetEpisode).padStart(2, '0')}`
        : `${meta.enTitle || meta.zhTitle}${meta.year ? ` (${meta.year})` : ''}`;

    const ordered = Array.from(bestByServer.values()).sort((a, b) => {
      const idxA = SERVER_PRIORITY.indexOf(a.serverKey);
      const idxB = SERVER_PRIORITY.indexOf(b.serverKey);
      return idxA - idxB;
    });

    return ordered.map(item => ({
      name:
        item.displayName === 'Fli.cx'
          ? `Fli.cx - ${item.quality}`
          : `Fli.cx (${item.displayName}) - ${item.quality}`,
      title: `${displayTitle} | ${item.groupLabel} | HLS`,
      url: item.url,
      quality: item.quality,
      headers: PLAYBACK_HEADERS,
      provider: 'flicx',
      subtitles
    }));
  } catch (err) {
    console.error(`[Flicx] Error: ${err.message}`);
    return [];
  }
}

module.exports = { getStreams };
