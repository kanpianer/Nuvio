/**
 * PPnix Scraper for Nuvio
 * Source: https://www.ppnix.com
 */

const cheerio = require('cheerio-without-node-native');
const { getTmdbMetadata } = require('../tmdb.js');
const {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  scoreTitleMatch,
  extractQualityFromText,
  extractSeasonFromTitle
} = require('../utils.js');

const BASE_URL = 'https://www.ppnix.com';
const REQUEST_TIMEOUT_MS = 10000;

const COMMON_HEADERS = {
  'User-Agent': DEFAULT_USER_AGENT,
  'Referer': `${BASE_URL}/`,
  'Origin': BASE_URL
};

const SUBTITLE_LABELS = {
  en: 'English',
  cn: '简体中文',
  tw: '繁體中文'
};

/**
 * Search PPnix and return parsed card entries.
 * @param {string} query
 * @param {boolean} useChinesePath
 * @returns {Promise<Array>}
 */
async function searchPpnix(query, useChinesePath) {
  const sanitized = String(query || '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!sanitized) return [];

  const prefix = useChinesePath ? '/cn' : '';
  const url = `${BASE_URL}${prefix}/search/${encodeURIComponent(sanitized)}--.html`;

  try {
    const res = await fetchWithTimeout(url, { headers: COMMON_HEADERS }, REQUEST_TIMEOUT_MS);
    if (!res.ok) return [];
    const html = await res.text();
    const $ = cheerio.load(html);

    const items = [];
    $('.lists-content ul li').each((_, el) => {
      const link = $(el).find('a.thumbnail').attr('href') || $(el).find('h2 a').attr('href') || '';
      if (!link) return;

      const mediaType = /\/tv\//.test(link) ? 'tv' : /\/movie\//.test(link) ? 'movie' : '';
      if (!mediaType) return;

      const title = ($(el).find('h2 a').attr('title') || $(el).find('h2 a').text() || '').trim();
      const yearRaw = $(el).find('.countrie span.orange').text().trim();
      const yearMatch = yearRaw.match(/^(\d{4})$/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

      if (title) {
        items.push({ href: link, mediaType, title, year });
      }
    });

    return items;
  } catch (err) {
    console.log(`[PPnix] Search failed for "${sanitized}": ${err.message}`);
    return [];
  }
}

/**
 * Score and select the best matching PPnix search result.
 * @param {Array} items
 * @param {Object} meta
 * @param {number} targetSeason
 * @returns {Object|null}
 */
function selectBestMatch(items, meta, targetSeason) {
  let best = null;
  let bestScore = 0;

  for (const item of items) {
    if (item.mediaType !== meta.mediaType) continue;

    let candidateTitle = item.title;
    let seasonBonus = 0;

    if (meta.mediaType === 'tv') {
      const parsed = extractSeasonFromTitle(item.title);
      candidateTitle = parsed.baseTitle;

      if (parsed.season !== null) {
        if (parsed.season !== targetSeason) continue;
        seasonBonus = 0.15;
      } else if (targetSeason > 1) {
        continue;
      }
    }

    let maxTitleScore = 0;
    for (const targetTitle of meta.titles) {
      const s = scoreTitleMatch(targetTitle, candidateTitle);
      if (s > maxTitleScore) maxTitleScore = s;
    }

    if (maxTitleScore < 0.7) continue;

    if (meta.year && item.year) {
      if (meta.mediaType === 'movie') {
        if (Math.abs(meta.year - item.year) > 1) continue;
      } else if (targetSeason === 1) {
        if (Math.abs(meta.year - item.year) > 1) continue;
      } else if (item.year < meta.year - 1) {
        continue;
      }
    }

    let yearBonus = 0;
    if (meta.year && item.year && Math.abs(meta.year - item.year) <= 1) {
      yearBonus = meta.year === item.year ? 0.1 : 0.05;
    }

    const totalScore = maxTitleScore + seasonBonus + yearBonus;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      best = item;
    }
  }

  return best;
}

/**
 * Parse inline player metadata from a PPnix detail page.
 * @param {string} html
 * @returns {{ infoid: string, subLangs: string[], params: string[] }|null}
 */
function parseDetailScript(html) {
  const infoIdMatch = html.match(/infoid\s*=\s*(\d+)/);
  const m3u8Match = html.match(/m3u8\s*=\s*\[([^\]]*)\]/);
  if (!infoIdMatch || !m3u8Match) return null;

  const params = [];
  const tokenRegex = /['"]([^'"]+)['"]/g;
  let m;
  while ((m = tokenRegex.exec(m3u8Match[1])) !== null) {
    params.push(m[1]);
  }
  if (params.length === 0) return null;

  const subMatch = html.match(/sub\s*=\s*['"]([^'"]*)['"]/);
  const subLangs = subMatch
    ? subMatch[1].split('|').map(s => s.trim()).filter(Boolean)
    : [];

  return {
    infoid: infoIdMatch[1],
    subLangs,
    params
  };
}

/**
 * Resolve stream quality from playlist content or param label.
 * @param {string} playlistText
 * @param {string} param
 * @returns {string}
 */
function resolvePlaylistQuality(playlistText, param) {
  const paramQuality = extractQualityFromText(param);
  if (paramQuality) return paramQuality;

  // Check master playlist variants if present
  const resMatches = playlistText.match(/RESOLUTION=\d+x(\d+)/gi) || [];
  let maxHeight = 0;
  for (const entry of resMatches) {
    const hMatch = entry.match(/x(\d+)/i);
    if (hMatch) {
      const h = parseInt(hMatch[1], 10);
      if (h > maxHeight) maxHeight = h;
    }
  }
  if (maxHeight >= 2000) return '4K';
  if (maxHeight >= 1400) return '1440p';
  if (maxHeight >= 1000) return '1080p';
  if (maxHeight >= 700) return '720p';
  if (maxHeight > 0) return '480p';

  // PPnix direct TV episode playlists (m3u8=['1','2',...]) serve 1080p HLS streams
  if (/^\d+$/.test(String(param || '').trim())) {
    return '1080p';
  }

  return '';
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
      console.log('[PPnix] Unable to fetch TMDB metadata');
      return [];
    }

    const targetSeason = meta.mediaType === 'tv' ? Number(season) || 1 : null;
    const targetEpisode = meta.mediaType === 'tv' ? Number(episode) || 1 : null;

    let bestMatch = null;
    if (meta.enTitle) {
      const enItems = await searchPpnix(meta.enTitle, false);
      bestMatch = selectBestMatch(enItems, meta, targetSeason);
    }

    if (!bestMatch && meta.zhTitle) {
      const zhItems = await searchPpnix(meta.zhTitle, true);
      bestMatch = selectBestMatch(zhItems, meta, targetSeason);
    }

    if (!bestMatch && meta.originalTitle && meta.originalTitle !== meta.enTitle) {
      const origItems = await searchPpnix(meta.originalTitle, false);
      bestMatch = selectBestMatch(origItems, meta, targetSeason);
    }

    if (!bestMatch) {
      console.log(`[PPnix] No match found for "${meta.enTitle || meta.zhTitle}"`);
      return [];
    }

    const detailUrl = bestMatch.href.startsWith('http')
      ? bestMatch.href
      : `${BASE_URL}${bestMatch.href}`;

    const detailRes = await fetchWithTimeout(detailUrl, { headers: COMMON_HEADERS }, REQUEST_TIMEOUT_MS);
    if (!detailRes.ok) return [];

    const detailHtml = await detailRes.text();
    const parsed = parseDetailScript(detailHtml);
    if (!parsed) {
      console.log(`[PPnix] Failed to parse stream metadata on ${detailUrl}`);
      return [];
    }

    let selectedParams = parsed.params;
    if (meta.mediaType === 'tv') {
      const epStr = String(targetEpisode);
      const epPadded = epStr.padStart(2, '0');
      const matchedParam = parsed.params.find(p => p === epStr || p === epPadded);
      if (!matchedParam) {
        console.log(`[PPnix] Episode ${targetEpisode} not found in playlist [${parsed.params.join(',')}]`);
        return [];
      }
      selectedParams = [matchedParam];
    }

    const playbackHeaders = {
      'User-Agent': DEFAULT_USER_AGENT,
      'Referer': detailUrl,
      'Origin': BASE_URL
    };

    const streams = [];
    for (const param of selectedParams) {
      const m3u8Url = `${BASE_URL}/info/m3u8/${parsed.infoid}/${encodeURIComponent(param)}.m3u8`;

      let playlistText = '';
      try {
        const m3u8Res = await fetchWithTimeout(
          m3u8Url,
          { headers: playbackHeaders },
          REQUEST_TIMEOUT_MS
        );
        if (!m3u8Res.ok) continue;
        playlistText = await m3u8Res.text();
        if (!playlistText.includes('#EXTM3U')) continue;
      } catch (e) {
        console.log(`[PPnix] Failed to verify playlist ${m3u8Url}: ${e.message}`);
        continue;
      }

      const quality = resolvePlaylistQuality(playlistText, param);
      if (!quality) continue;

      const subtitles = parsed.subLangs.map(lang => ({
        url: `${BASE_URL}/info/subtitle/${parsed.infoid}/${encodeURIComponent(param)}/${encodeURIComponent(lang)}.srt`,
        language: lang,
        name: SUBTITLE_LABELS[lang] || lang.toUpperCase(),
        headers: playbackHeaders
      }));

      const displayTitle =
        meta.mediaType === 'tv'
          ? `${meta.enTitle || meta.zhTitle} S${String(targetSeason).padStart(2, '0')}E${String(targetEpisode).padStart(2, '0')}`
          : `${meta.enTitle || meta.zhTitle}${meta.year ? ` (${meta.year})` : ''}`;

      streams.push({
        name: `PPnix - ${quality}`,
        title: `${displayTitle} | HLS`,
        url: m3u8Url,
        quality,
        headers: playbackHeaders,
        provider: 'ppnix',
        subtitles
      });
    }

    return streams;
  } catch (err) {
    console.error(`[PPnix] Error: ${err.message}`);
    return [];
  }
}

module.exports = { getStreams };
