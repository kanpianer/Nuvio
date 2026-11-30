/**
 * Beta.cno.to (Sky) Scraper for Nuvio
 * Source: https://beta.cno.to
 * Supports the direct 1080P HLS anime catalog (/library.json + /hls/<folder>/E<ep>/master.m3u8).
 * Note: Live-action /screen/master/ streams on beta.cno.to are protected by the sky:gate (/screen-api/pass.txt)
 * anti-bot challenge and are intentionally not bypassed.
 */

const { getTmdbMetadata, getTmdbSeasonInfo } = require('../tmdb.js');
const {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  scoreTitleMatch,
  extractSeasonFromTitle,
  parseMasterPlaylistQuality
} = require('../utils.js');

const BASE_URL = 'https://beta.cno.to';
const CATALOG_TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 10000;

const PLAYBACK_HEADERS = {
  'User-Agent': DEFAULT_USER_AGENT,
  'Referer': `${BASE_URL}/`,
  'Origin': BASE_URL
};

let cachedCatalog = null;
let cachedCatalogAt = 0;

/**
 * Load and cache the CNO anime library catalog.
 * @returns {Promise<Array>}
 */
async function getCatalog() {
  if (cachedCatalog && Date.now() - cachedCatalogAt < CATALOG_TTL_MS) {
    return cachedCatalog;
  }

  try {
    const res = await fetchWithTimeout(`${BASE_URL}/library.json`, { headers: PLAYBACK_HEADERS }, TIMEOUT_MS);
    if (!res.ok) return cachedCatalog || [];
    const data = await res.json();
    const titles = Array.isArray(data && data.titles) ? data.titles : [];
    if (titles.length > 0) {
      cachedCatalog = titles;
      cachedCatalogAt = Date.now();
    }
    return titles;
  } catch (e) {
    return cachedCatalog || [];
  }
}

/**
 * Extract anime season number and base title (handles "Season 2", "2nd Season", "Part 2", etc.).
 * @param {string} title
 * @returns {{ season: number|null, baseTitle: string }}
 */
function parseAnimeSeason(title) {
  const raw = String(title || '').trim();
  const baseParsed = extractSeasonFromTitle(raw);
  if (baseParsed.season !== null) {
    return baseParsed;
  }

  const ordinalMatch = raw.match(/\s*[-:]?\s*\b(\d+)(?:st|nd|rd|th)\s+season\b/i);
  if (ordinalMatch) {
    return {
      season: parseInt(ordinalMatch[1], 10),
      baseTitle: raw.replace(ordinalMatch[0], ' ').replace(/\s+/g, ' ').trim()
    };
  }

  const jpMatch = raw.match(/\s*第(\d+)期/);
  if (jpMatch) {
    return {
      season: parseInt(jpMatch[1], 10),
      baseTitle: raw.replace(jpMatch[0], ' ').replace(/\s+/g, ' ').trim()
    };
  }

  return { season: null, baseTitle: raw };
}

/**
 * Score and find the best matching CNO anime library entry for TMDB metadata.
 * @param {Array} catalog
 * @param {Object} meta
 * @param {number|null} targetSeason
 * @param {number} targetEpisode
 * @param {Object|null} seasonInfo
 * @returns {{ entry: Object, episode: number }|null}
 */
function selectBestAnimeMatch(catalog, meta, targetSeason, targetEpisode, seasonInfo) {
  let best = null;
  let bestScore = 0;

  const isMovie = meta.mediaType === 'movie';
  const targetTitles = [...meta.titles];
  if (seasonInfo && seasonInfo.name && !/^season\s+\d+$/i.test(seasonInfo.name)) {
    targetTitles.push(`${meta.enTitle} ${seasonInfo.name}`);
    targetTitles.push(seasonInfo.name);
  }

  for (const entry of catalog) {
    if (!entry || !entry.lib || !entry.lib.folder || !Array.isArray(entry.lib.eps)) {
      continue;
    }

    const fmt = String(entry.format || '').toUpperCase();
    if (isMovie && fmt !== 'MOVIE') continue;
    if (!isMovie && fmt === 'MOVIE') continue;
    if (fmt === 'SPECIAL' || fmt === 'MUSIC') continue;

    const { season: entrySeason, baseTitle } = parseAnimeSeason(entry.title);
    const candidateNames = [entry.title, baseTitle, entry.native].filter(Boolean);

    let maxTitleScore = 0;
    for (const tTitle of targetTitles) {
      for (const cTitle of candidateNames) {
        const s = scoreTitleMatch(tTitle, cTitle);
        if (s > maxTitleScore) maxTitleScore = s;
      }
    }

    if (maxTitleScore < 0.72) continue;

    // Year verification
    if (isMovie) {
      if (meta.year && entry.year && Math.abs(meta.year - entry.year) > 1) continue;
      if (!entry.lib.eps.includes(1)) continue;

      const yearBonus = meta.year && entry.year === meta.year ? 0.1 : 0;
      const score = maxTitleScore + yearBonus;
      if (score > bestScore) {
        bestScore = score;
        best = { entry, episode: 1 };
      }
      continue;
    }

    // TV matching
    if (!entry.lib.eps.includes(targetEpisode)) continue;

    let seasonBonus = 0;
    if (targetSeason === 1) {
      if (entrySeason !== null && entrySeason !== 1) continue;
      if (meta.year && entry.year && Math.abs(meta.year - entry.year) > 1) continue;
      if (entrySeason === 1) seasonBonus += 0.1;
      if (meta.year && entry.year === meta.year) seasonBonus += 0.1;
    } else {
      const seasonYear = seasonInfo && seasonInfo.year;
      const yearMatchesSeason = Boolean(seasonYear && entry.year && Math.abs(seasonYear - entry.year) <= 1);
      const seasonMatchesNum = entrySeason === targetSeason;

      if (entrySeason !== null && entrySeason !== targetSeason) continue;
      if (entrySeason === null && !yearMatchesSeason && !(meta.year && entry.year === meta.year && entry.lib.eps.length > 50)) {
        continue;
      }
      if (seasonMatchesNum) seasonBonus += 0.2;
      if (yearMatchesSeason) seasonBonus += 0.15;
    }

    const formatBonus = fmt === 'TV' ? 0.05 : 0;
    const totalScore = maxTitleScore + seasonBonus + formatBonus;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      best = { entry, episode: targetEpisode };
    }
  }

  return best;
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
    if (!meta || meta.titles.length === 0) {
      console.log('[CNO] Unable to fetch TMDB metadata');
      return [];
    }

    // CNO's direct /hls/ library covers Animation titles (TMDB genre ID 16)
    if (Array.isArray(meta.genreIds) && meta.genreIds.length > 0 && !meta.genreIds.includes(16)) {
      return [];
    }

    const targetSeason = meta.mediaType === 'tv' ? Number(season) || 1 : null;
    const targetEpisode = meta.mediaType === 'tv' ? Number(episode) || 1 : 1;

    const [catalog, seasonInfo] = await Promise.all([
      getCatalog(),
      meta.mediaType === 'tv' && targetSeason > 1
        ? getTmdbSeasonInfo(meta.tmdbId, targetSeason)
        : Promise.resolve(null)
    ]);

    if (!catalog.length) return [];

    const matched = selectBestAnimeMatch(catalog, meta, targetSeason, targetEpisode, seasonInfo);
    if (!matched) {
      console.log(`[CNO] No anime match found for "${meta.enTitle || meta.zhTitle}"`);
      return [];
    }

    const epPadded = String(matched.episode).padStart(4, '0');
    const masterUrl = `${BASE_URL}/hls/${encodeURIComponent(matched.entry.lib.folder)}/E${epPadded}/master.m3u8`;

    const res = await fetchWithTimeout(masterUrl, { headers: PLAYBACK_HEADERS }, TIMEOUT_MS);
    if (!res.ok) {
      console.log(`[CNO] Master playlist returned HTTP ${res.status} for ${masterUrl}`);
      return [];
    }

    const playlistText = await res.text();
    if (!playlistText.includes('#EXTM3U')) return [];

    const quality = parseMasterPlaylistQuality(playlistText);
    if (!['4K', '1440p', '1080p'].includes(quality)) {
      return [];
    }

    const displayTitle =
      meta.mediaType === 'tv'
        ? `${meta.enTitle || meta.zhTitle} S${String(targetSeason).padStart(2, '0')}E${String(targetEpisode).padStart(2, '0')}`
        : `${meta.enTitle || meta.zhTitle}${meta.year ? ` (${meta.year})` : ''}`;

    return [
      {
        name: `CNO (Sky) - ${quality}`,
        title: `${displayTitle} | Anime HLS`,
        url: masterUrl,
        quality,
        headers: PLAYBACK_HEADERS,
        provider: 'cno'
      }
    ];
  } catch (err) {
    console.error(`[CNO] Error: ${err.message}`);
    return [];
  }
}

module.exports = { getStreams };
