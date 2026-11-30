/**
 * Shared TMDB metadata helper returning both English and Simplified Chinese titles.
 */

const { fetchWithTimeout } = require('./utils.js');

const TMDB_API_KEY = '439c478a771f35c05022f9feabcca01c';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

/**
 * Resolve an IMDb ID (tt...) to a numeric TMDB ID if needed.
 * @param {string|number} rawId
 * @param {boolean} isTv
 * @returns {Promise<number|null>}
 */
async function resolveTmdbId(rawId, isTv) {
  const idStr = String(rawId || '').trim();
  if (!idStr) return null;

  if (/^tt\d+/i.test(idStr)) {
    const findUrl = `${TMDB_BASE_URL}/find/${encodeURIComponent(idStr)}?api_key=${TMDB_API_KEY}&external_source=imdb_id`;
    try {
      const res = await fetchWithTimeout(findUrl, {}, 8000);
      if (!res.ok) return null;
      const data = await res.json();
      const list = isTv ? data.tv_results : data.movie_results;
      if (Array.isArray(list) && list.length > 0 && list[0].id) {
        return Number(list[0].id);
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  const parsed = parseInt(idStr, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Fetch TMDB item metadata in a given language.
 * @param {number} tmdbId
 * @param {'movie'|'tv'} endpoint
 * @param {string} language
 * @param {boolean} [includeExternalIds]
 * @returns {Promise<Object|null>}
 */
async function fetchTmdbLang(tmdbId, endpoint, language, includeExternalIds = false) {
  const extra = includeExternalIds ? '&append_to_response=external_ids' : '';
  const url = `${TMDB_BASE_URL}/${endpoint}/${tmdbId}?api_key=${TMDB_API_KEY}&language=${language}${extra}`;
  try {
    const res = await fetchWithTimeout(url, {}, 8000);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Fetch TMDB season metadata (used for multi-season TV/anime matching).
 * @param {number} tmdbId
 * @param {number} seasonNumber
 * @returns {Promise<{name: string, year: number|null, episodeCount: number|null}|null>}
 */
async function getTmdbSeasonInfo(tmdbId, seasonNumber) {
  if (!tmdbId || !seasonNumber) return null;
  const url = `${TMDB_BASE_URL}/tv/${tmdbId}/season/${seasonNumber}?api_key=${TMDB_API_KEY}&language=en-US`;
  try {
    const res = await fetchWithTimeout(url, {}, 8000);
    if (!res.ok) return null;
    const data = await res.json();
    const yearMatch = String(data.air_date || '').match(/^(\d{4})/);
    return {
      name: String(data.name || '').trim(),
      year: yearMatch ? parseInt(yearMatch[1], 10) : null,
      episodeCount: Array.isArray(data.episodes) ? data.episodes.length : null
    };
  } catch (e) {
    return null;
  }
}

/**
 * Fetch bilingual TMDB metadata (en-US + zh-CN + original title + release year + imdbId).
 * @param {string|number} rawId
 * @param {string} mediaType
 * @returns {Promise<Object|null>}
 */
async function getTmdbMetadata(rawId, mediaType) {
  const isTv = mediaType === 'tv' || mediaType === 'series';
  const endpoint = isTv ? 'tv' : 'movie';
  const rawStr = String(rawId || '').trim();
  const explicitImdbId = /^tt\d+/i.test(rawStr) ? rawStr : '';

  const tmdbId = await resolveTmdbId(rawId, isTv);
  if (!tmdbId) return null;

  const [enData, zhData] = await Promise.all([
    fetchTmdbLang(tmdbId, endpoint, 'en-US', true),
    fetchTmdbLang(tmdbId, endpoint, 'zh-CN', false)
  ]);

  const primary = enData || zhData;
  if (!primary) return null;

  const enTitle = String(isTv ? (enData && enData.name) || '' : (enData && enData.title) || '').trim();
  const zhTitle = String(isTv ? (zhData && zhData.name) || '' : (zhData && zhData.title) || '').trim();
  const originalTitle = String(
    isTv ? primary.original_name || '' : primary.original_title || ''
  ).trim();

  const dateStr = isTv ? primary.first_air_date : primary.release_date;
  const yearMatch = String(dateStr || '').match(/^(\d{4})/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
  const originCountry = Array.isArray(primary.origin_country) ? primary.origin_country : [];
  const genreIds = Array.isArray(primary.genres) ? primary.genres.map(g => g.id) : [];
  const imdbId =
    explicitImdbId ||
    String((enData && enData.external_ids && enData.external_ids.imdb_id) || '').trim() ||
    '';

  const seen = new Set();
  const titles = [];
  for (const t of [enTitle, zhTitle, originalTitle]) {
    if (t && !seen.has(t)) {
      seen.add(t);
      titles.push(t);
    }
  }

  return {
    tmdbId,
    imdbId,
    mediaType: endpoint,
    enTitle,
    zhTitle,
    originalTitle,
    year,
    originCountry,
    genreIds,
    titles
  };
}

module.exports = {
  resolveTmdbId,
  getTmdbMetadata,
  getTmdbSeasonInfo
};
