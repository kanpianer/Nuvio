/**
 * LeMovie Scraper for Nuvio
 * Source: https://lemovie.site (via its integrated Vumeto player backend)
 * Note: embed.lemovie.site uses PNG+XOR (0xA5) segment scrambling incompatible with native players,
 * so this scraper resolves LeMovie's unscrambled Vumeto streams (Astra HLS & Orion 1080P/4K MP4).
 */

const { getTmdbMetadata } = require('../tmdb.js');
const {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  extractQualityFromText,
  parseMasterPlaylistQuality
} = require('../utils.js');

const LEMOVIE_URL = 'https://lemovie.site';
const VUMETO_URL = 'https://vumeto.xyz';
const TIMEOUT_MS = 9000;

const VUMETO_PROVIDER_NAMES = {
  'stream-library': 'Astra',
  'moviebox-0930': 'Orion',
  'vidy-miami': 'Vega',
  streamm4u: 'Flux',
  uwu: 'Kumo',
  aniembed: 'AniEmbed'
};

/**
 * Normalize quality strings including non-standard labels like '1600p'.
 * @param {string} rawQuality
 * @returns {string}
 */
function normalizeVumetoQuality(rawQuality) {
  const q = String(rawQuality || '').trim();
  if (!q) return '';
  const numMatch = q.match(/^(\d{3,4})p$/i);
  if (numMatch) {
    const px = parseInt(numMatch[1], 10);
    if (px >= 2000) return '4K';
    if (px >= 1400) return '1440p';
    if (px >= 1000) return '1080p';
    if (px >= 700) return '720p';
    return '480p';
  }
  return extractQualityFromText(q);
}

/**
 * Resolve highest HLS bandwidth from a master playlist when RESOLUTION tag is omitted.
 * @param {string} playlistText
 * @returns {number}
 */
function parseMaxBandwidth(playlistText) {
  let maxBw = 0;
  const regex = /BANDWIDTH=(\d+)/gi;
  let match;
  while ((match = regex.exec(playlistText)) !== null) {
    const bw = parseInt(match[1], 10);
    if (bw > maxBw) maxBw = bw;
  }
  return maxBw;
}

/**
 * Verify a candidate stream from Vumeto and ensure it meets 1080P+.
 * @param {Object} source
 * @param {string} providerId
 * @param {string} embedReferer
 * @param {string} displayTitle
 * @returns {Promise<Object|null>}
 */
async function validateCandidateSource(source, providerId, embedReferer, displayTitle) {
  if (!source) return null;

  // Prefer direct CDN URL; reject internal /media/... proxy routes locked to the browser player
  const candidateUrl = source.directUrl || source.url || '';
  if (!/^https?:\/\//i.test(candidateUrl)) {
    return null;
  }

  let quality = normalizeVumetoQuality(source.quality);
  if (quality && !['4K', '1440p', '1080p'].includes(quality)) {
    return null;
  }

  const isHls =
    String(source.type || '').toLowerCase().includes('mpegurl') ||
    /\.m3u8(\?|$)/i.test(candidateUrl);

  const streamHeaders = {
    'User-Agent': DEFAULT_USER_AGENT,
    'Referer': `${VUMETO_URL}/`,
    'Origin': VUMETO_URL
  };

  if (isHls) {
    try {
      const res = await fetchWithTimeout(candidateUrl, { headers: streamHeaders }, 7000);
      if (!res.ok) return null;
      const text = await res.text();
      if (!text.includes('#EXTM3U')) return null;

      const parsedQuality = parseMasterPlaylistQuality(text);
      if (parsedQuality) {
        quality = parsedQuality;
      } else if (!quality) {
        // stream-library playlists expose 1080p video_main.m3u8 at 8 Mbps without RESOLUTION tag
        const maxBw = parseMaxBandwidth(text);
        if (maxBw >= 3500000) {
          quality = '1080p';
        }
      }
    } catch (e) {
      return null;
    }
  }

  if (!['4K', '1440p', '1080p'].includes(quality)) {
    return null;
  }

  const serverLabel = VUMETO_PROVIDER_NAMES[providerId] || providerId;
  const formatTag = isHls ? 'HLS' : 'MP4';
  const langTag = source.language ? ` · ${source.language}` : '';

  return {
    name: `LeMovie (${serverLabel}) - ${quality}`,
    title: `${displayTitle}${langTag} | ${formatTag}`,
    url: candidateUrl,
    quality,
    headers: isHls ? streamHeaders : { 'User-Agent': DEFAULT_USER_AGENT },
    provider: 'lemovie'
  };
}

/**
 * Resolve one Vumeto provider endpoint for a title.
 * @param {string} providerId
 * @param {string} resolveBaseUrl
 * @param {string} embedUrl
 * @param {string} session
 * @param {string} displayTitle
 * @returns {Promise<Array>}
 */
async function resolveProvider(providerId, resolveBaseUrl, embedUrl, session, displayTitle) {
  try {
    const url = `${resolveBaseUrl}&provider=${encodeURIComponent(providerId)}`;
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Referer': embedUrl,
          'X-Vumeto-Session': session
        }
      },
      TIMEOUT_MS
    );
    if (!res.ok) return [];
    const data = await res.json();
    const sources = Array.isArray(data && data.sources) ? data.sources : [];
    if (sources.length === 0) return [];

    const validated = await Promise.all(
      sources.map(src => validateCandidateSource(src, providerId, embedUrl, displayTitle))
    );
    return validated.filter(Boolean);
  } catch (e) {
    return [];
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
    if (!meta || !meta.tmdbId) {
      console.log('[LeMovie] Unable to fetch TMDB metadata');
      return [];
    }

    const targetSeason = meta.mediaType === 'tv' ? Number(season) || 1 : null;
    const targetEpisode = meta.mediaType === 'tv' ? Number(episode) || 1 : null;

    const embedUrl =
      meta.mediaType === 'tv'
        ? `${VUMETO_URL}/embed/tv/${meta.tmdbId}/${targetSeason}/${targetEpisode}`
        : `${VUMETO_URL}/embed/movie/${meta.tmdbId}`;

    const embedRes = await fetchWithTimeout(
      embedUrl,
      {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Referer': `${LEMOVIE_URL}/`
        }
      },
      TIMEOUT_MS
    );

    if (!embedRes.ok) {
      console.log(`[LeMovie] Embed session returned HTTP ${embedRes.status}`);
      return [];
    }

    const html = await embedRes.text();
    const sessionMatch = html.match(/name=["']vumeto-session["'][^>]*content=["']([^"']+)["']/i);
    if (!sessionMatch) {
      console.log('[LeMovie] Missing vumeto-session token');
      return [];
    }

    const session = sessionMatch[1];
    const providersMatch = html.match(/data-providers=["']([^"']+)["']/i);
    const availableProviders = providersMatch
      ? providersMatch[1].split(',').map(p => p.trim()).filter(Boolean)
      : ['stream-library', 'moviebox-0930'];

    const resolveBaseUrl =
      meta.mediaType === 'tv'
        ? `${VUMETO_URL}/_player/resolve?type=tv&id=${meta.tmdbId}&season=${targetSeason}&episode=${targetEpisode}`
        : `${VUMETO_URL}/_player/resolve?type=movie&id=${meta.tmdbId}`;

    const displayTitle =
      meta.mediaType === 'tv'
        ? `${meta.enTitle || meta.zhTitle} S${String(targetSeason).padStart(2, '0')}E${String(targetEpisode).padStart(2, '0')}`
        : `${meta.enTitle || meta.zhTitle}${meta.year ? ` (${meta.year})` : ''}`;

    const settled = await Promise.all(
      availableProviders.map(p =>
        resolveProvider(p, resolveBaseUrl, embedUrl, session, displayTitle)
      )
    );

    return settled.flat();
  } catch (err) {
    console.error(`[LeMovie] Error: ${err.message}`);
    return [];
  }
}

module.exports = { getStreams };
