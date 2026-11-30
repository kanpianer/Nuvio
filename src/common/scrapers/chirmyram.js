/**
 * ChirmyRam Alist Scraper for Nuvio
 * Source: https://al.chirmyram.com
 */

const { getTmdbMetadata } = require('../tmdb.js');
const {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  scoreTitleMatch,
  extractQualityFromText,
  extractSeasonFromTitle,
  formatBytes
} = require('../utils.js');

const BASE_URL = 'https://al.chirmyram.com';
const API_TIMEOUT_MS = 8000;
const MAX_GET_CANDIDATES = 3;

const PLAYABLE_VIDEO_EXT = /\.(mkv|mp4|m4v|mov|ts|m2ts|webm)$/i;
const EXCLUDED_PATH_PREFIXES = ['/doc', '/rep'];
const ASIAN_COUNTRIES = new Set(['CN', 'HK', 'TW', 'JP', 'KR', 'TH', 'SG']);

/**
 * Sleep helper for polite retry backoff.
 * @param {number} ms
 * @returns {Promise<void>}
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Perform a POST request against the Alist API with retry on transient TLS/throttle failures.
 * @param {string} endpoint
 * @param {Object} payload
 * @param {number} [retries]
 * @returns {Promise<Object|null>}
 */
async function alistPost(endpoint, payload, retries = 3) {
  const url = `${BASE_URL}${endpoint}`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': DEFAULT_USER_AGENT
          },
          body: JSON.stringify(payload)
        },
        API_TIMEOUT_MS
      );

      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await delay(200 * (attempt + 1));
          continue;
        }
        return null;
      }

      const json = await res.json();
      if (json && json.code === 200) {
        return json.data || null;
      }

      // OneDrive throttling returns code 500 in Alist JSON
      if (json && json.code >= 500 && attempt < retries) {
        await delay(300 * (attempt + 1));
        continue;
      }
      return null;
    } catch (err) {
      if (attempt < retries) {
        await delay(200 * (attempt + 1));
        continue;
      }
      console.log(`[ChirmyRam] ${endpoint} failed: ${err.message}`);
      return null;
    }
  }
  return null;
}

/**
 * Search Alist database index under a parent path.
 * @param {string} parent
 * @param {string} keywords
 * @param {number} [scope] 0=all, 1=dirs, 2=files
 * @param {number} [perPage]
 * @returns {Promise<Array>}
 */
async function searchAlist(parent, keywords, scope = 0, perPage = 50) {
  if (!keywords || !keywords.trim()) return [];
  const data = await alistPost('/api/fs/search', {
    parent,
    keywords: keywords.trim(),
    scope,
    page: 1,
    per_page: perPage,
    password: ''
  });
  return data && Array.isArray(data.content) ? data.content : [];
}

/**
 * List entries inside an Alist directory.
 * @param {string} dirPath
 * @returns {Promise<Array>}
 */
async function listAlistDir(dirPath) {
  const data = await alistPost('/api/fs/list', {
    path: dirPath,
    password: '',
    page: 1,
    per_page: 0,
    refresh: false
  });
  return data && Array.isArray(data.content) ? data.content : [];
}

/**
 * Fetch file metadata including raw_url and sign token.
 * @param {string} filePath
 * @returns {Promise<Object|null>}
 */
async function getAlistFile(filePath) {
  return alistPost('/api/fs/get', {
    path: filePath,
    password: ''
  });
}

/**
 * Check whether an Alist path is inside excluded non-video drives.
 * @param {string} itemPath
 * @returns {boolean}
 */
function isExcludedPath(itemPath) {
  const p = String(itemPath || '').toLowerCase();
  return EXCLUDED_PATH_PREFIXES.some(prefix => p === prefix || p.startsWith(`${prefix}/`));
}

/**
 * Extract readable candidate title strings from a ChirmyRam filename or folder name.
 * Strips year/codec/group suffixes and handles "[中文名].English.Name.Year..." conventions.
 * @param {string} rawName
 * @returns {string[]}
 */
function extractNameVariants(rawName) {
  let stripped = String(rawName || '')
    .replace(PLAYABLE_VIDEO_EXT, '')
    .replace(/\bS\d{1,2}(?:E\d{1,3})?\b.*$/i, '')
    .replace(/\b(2160p|1440p|1080p|720p|480p|4k|bd1080p|bluray|bdrip|web-dl|webrip|remux|x264|x265|hevc|h264|h265)\b.*$/i, '')
    .trim();

  // Strip trailing release year while preserving year-titled works like "1917"
  const yearMatches = [];
  const yearRe = /\b(19\d{2}|20\d{2})\b/g;
  let ym;
  while ((ym = yearRe.exec(stripped)) !== null) {
    yearMatches.push(ym.index);
  }
  if (yearMatches.length > 0 && yearMatches[yearMatches.length - 1] > 2) {
    stripped = stripped.slice(0, yearMatches[yearMatches.length - 1]).trim();
  }

  const variants = [];
  const bracketMatches = stripped.match(/[\[\(【（]([^\]\)】）]+)[\]\)】）]/g) || [];
  for (const b of bracketMatches) {
    const inner = b.slice(1, -1).trim();
    if (inner) variants.push(inner);
  }

  const withoutBrackets = stripped.replace(/[\[\(【（][^\]\)】）]*[\]\)】）]/g, ' ').trim();
  if (withoutBrackets) variants.push(withoutBrackets);
  if (stripped) variants.push(stripped);

  return variants;
}

/**
 * Score how well an Alist item name or parent directory matches TMDB metadata.
 * @param {string} name
 * @param {string} parentPath
 * @param {Object} meta
 * @returns {number}
 */
function scoreCandidateMatch(name, parentPath, meta) {
  const variants = extractNameVariants(name);
  const parentBase = String(parentPath || '').split('/').filter(Boolean).pop() || '';
  if (parentBase && parentBase.length > 2) {
    variants.push(...extractNameVariants(parentBase));
  }

  let bestTitleScore = 0;
  for (const target of meta.titles) {
    for (const v of variants) {
      const s = scoreTitleMatch(target, v);
      if (s > bestTitleScore) bestTitleScore = s;
    }
  }

  if (bestTitleScore < 0.65) return 0;

  // Check year alignment when a year is present in filename/folder
  const yearMatch = `${name} ${parentBase}`.match(/\b(19\d{2}|20\d{2})\b/);
  if (meta.year && yearMatch) {
    const itemYear = parseInt(yearMatch[1], 10);
    if (meta.mediaType === 'movie' && Math.abs(meta.year - itemYear) > 1) {
      return 0;
    }
    if (meta.mediaType === 'tv' && itemYear < meta.year - 1) {
      return 0;
    }
    if (Math.abs(meta.year - itemYear) <= 1) {
      bestTitleScore += meta.year === itemYear ? 0.1 : 0.05;
    }
  }

  return bestTitleScore;
}

/**
 * Check whether a file matches the requested season and episode.
 * @param {string} fileName
 * @param {string} parentPath
 * @param {number} targetSeason
 * @param {number} targetEpisode
 * @returns {boolean}
 */
function matchesEpisodeFile(fileName, parentPath, targetSeason, targetEpisode) {
  const name = String(fileName || '');
  const parent = String(parentPath || '');

  // Explicit SxxExx or NxNN in filename
  const seMatch = name.match(/\bS0*(\d{1,2})[._\-\s]*E0*(\d{1,3})\b/i)
    || name.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  if (seMatch) {
    return parseInt(seMatch[1], 10) === targetSeason && parseInt(seMatch[2], 10) === targetEpisode;
  }

  // Season context from parent path (e.g. S01, 第1季)
  const parentSeasonMatch = parent.match(/(?:\bS0*(\d{1,2})\b|第\s*0*(\d{1,2})\s*季)/i);
  const parentSeason = parentSeasonMatch
    ? parseInt(parentSeasonMatch[1] || parentSeasonMatch[2], 10)
    : null;

  if (parentSeason !== null && parentSeason !== targetSeason) {
    return false;
  }
  if (parentSeason === null && targetSeason > 1) {
    return false;
  }

  const epPatterns = [
    /\bEP?0*(\d{1,3})\b/i,
    /第\s*0*(\d{1,3})\s*[集话話]/,
    /\[0*(\d{1,3})\](?!\d)/,
    /(?:^|[\s._-])0*(\d{1,3})\.(?:mkv|mp4|m4v|mov|ts|m2ts|webm)$/i
  ];
  for (const pat of epPatterns) {
    const m = name.match(pat);
    if (m && parseInt(m[1], 10) === targetEpisode) {
      return true;
    }
  }

  return false;
}

/**
 * Check whether a folder matches the target TV season (or is a series root folder).
 * @param {string} folderName
 * @param {number} targetSeason
 * @returns {'exact'|'root'|'mismatch'}
 */
function classifyTvFolderSeason(folderName, targetSeason) {
  const { season } = extractSeasonFromTitle(folderName);
  if (season === null) return 'root';
  return season === targetSeason ? 'exact' : 'mismatch';
}

/**
 * Determine normalized quality from file name and parent path, skipping low/unknown quality.
 * @param {string} name
 * @param {string} parentPath
 * @returns {{ quality: string, rank: number }|null}
 */
function getAcceptedQuality(name, parentPath) {
  const q = extractQualityFromText(name) || extractQualityFromText(parentPath);
  if (q === '4K') return { quality: '4K', rank: 2160 };
  if (q === '1440p') return { quality: '1440p', rank: 1440 };
  if (q === '1080p') return { quality: '1080p', rank: 1080 };
  return null;
}

/**
 * Encode an Alist file path safely per segment for /d/<path> fallback URLs.
 * @param {string} fullPath
 * @returns {string}
 */
function encodePathSegments(fullPath) {
  return String(fullPath || '')
    .split('/')
    .map(seg => encodeURIComponent(seg))
    .join('/');
}

/**
 * Determine preferred Alist search roots based on TMDB metadata.
 * @param {Object} meta
 * @returns {string[]}
 */
function getSearchRoots(meta) {
  const isAnimation = Array.isArray(meta.genreIds) && meta.genreIds.includes(16);
  if (meta.mediaType === 'movie') {
    return isAnimation ? ['/ani', '/mov'] : ['/mov', '/ani'];
  }
  const isAsian = Array.isArray(meta.originCountry)
    && meta.originCountry.some(c => ASIAN_COUNTRIES.has(c));
  if (isAnimation) {
    return ['/ani', isAsian ? '/tlv1' : '/tlv2'];
  }
  return isAsian ? ['/tlv1', '/tlv2', '/ani'] : ['/tlv2', '/tlv1', '/ani'];
}

/**
 * Gather movie file candidates from Alist search (and fallback folder listing).
 * @param {Object} meta
 * @returns {Promise<Array>}
 */
async function findMovieCandidates(meta) {
  const roots = getSearchRoots(meta);
  const candidates = [];
  const dirFallbacks = [];
  const seenPaths = new Set();

  for (const root of roots) {
    for (const title of meta.titles) {
      const results = await searchAlist(root, title, 0, 50);
      for (const item of results) {
        if (!item || !item.name || isExcludedPath(item.parent)) continue;
        const fullPath = `${item.parent === '/' ? '' : item.parent}/${item.name}`;
        if (seenPaths.has(fullPath)) continue;
        seenPaths.add(fullPath);

        if (item.is_dir) {
          const score = scoreCandidateMatch(item.name, item.parent, meta);
          if (score > 0) dirFallbacks.push({ fullPath, name: item.name, parent: item.parent, score });
        } else if (PLAYABLE_VIDEO_EXT.test(item.name)) {
          const score = scoreCandidateMatch(item.name, item.parent, meta);
          const qInfo = getAcceptedQuality(item.name, item.parent);
          if (score > 0 && qInfo) {
            candidates.push({
              fullPath,
              name: item.name,
              parent: item.parent,
              size: item.size,
              score,
              quality: qInfo.quality,
              rank: qInfo.rank
            });
          }
        }
      }
      if (candidates.length > 0) break;
    }
    if (candidates.length > 0) break;
  }

  // Fallback: inspect top matched movie folder if direct search found no tagged video files
  if (candidates.length === 0 && dirFallbacks.length > 0) {
    dirFallbacks.sort((a, b) => b.score - a.score);
    const topDir = dirFallbacks[0];
    const entries = await listAlistDir(topDir.fullPath);
    for (const entry of entries) {
      if (entry.is_dir || !PLAYABLE_VIDEO_EXT.test(entry.name)) continue;
      const qInfo = getAcceptedQuality(entry.name, topDir.fullPath);
      if (!qInfo) continue;
      candidates.push({
        fullPath: `${topDir.fullPath}/${entry.name}`,
        name: entry.name,
        parent: topDir.fullPath,
        size: entry.size,
        score: topDir.score,
        quality: qInfo.quality,
        rank: qInfo.rank
      });
    }
  }

  return candidates;
}

/**
 * Gather TV episode file candidates from Alist search (with season folder fallback).
 * @param {Object} meta
 * @param {number} targetSeason
 * @param {number} targetEpisode
 * @returns {Promise<Array>}
 */
async function findTvCandidates(meta, targetSeason, targetEpisode) {
  const roots = getSearchRoots(meta);
  const epTag = `S${String(targetSeason).padStart(2, '0')}E${String(targetEpisode).padStart(2, '0')}`;
  const candidates = [];
  const seenPaths = new Set();

  // Phase 1: Targeted episode search ("Title S01E01")
  for (const root of roots) {
    for (const title of meta.titles) {
      const results = await searchAlist(root, `${title} ${epTag}`, 2, 30);
      for (const item of results) {
        if (!item || item.is_dir || !PLAYABLE_VIDEO_EXT.test(item.name) || isExcludedPath(item.parent)) {
          continue;
        }
        const fullPath = `${item.parent === '/' ? '' : item.parent}/${item.name}`;
        if (seenPaths.has(fullPath)) continue;
        seenPaths.add(fullPath);

        if (!matchesEpisodeFile(item.name, item.parent, targetSeason, targetEpisode)) continue;
        const score = scoreCandidateMatch(item.name, item.parent, meta);
        const qInfo = getAcceptedQuality(item.name, item.parent);
        if (score > 0 && qInfo) {
          candidates.push({
            fullPath,
            name: item.name,
            parent: item.parent,
            size: item.size,
            score,
            quality: qInfo.quality,
            rank: qInfo.rank
          });
        }
      }
      if (candidates.length > 0) break;
    }
    if (candidates.length > 0) break;
  }

  if (candidates.length > 0) return candidates;

  // Phase 2: Search series/season folders and inspect matching season folder
  const dirMatches = [];
  for (const root of roots) {
    for (const title of meta.titles) {
      const dirs = await searchAlist(root, title, 1, 30);
      for (const dir of dirs) {
        if (!dir || !dir.is_dir || isExcludedPath(dir.parent)) continue;
        if (/FLAC|原声带|OST/i.test(dir.name)) continue;

        const seasonState = classifyTvFolderSeason(dir.name, targetSeason);
        if (seasonState === 'mismatch') continue;

        const score = scoreCandidateMatch(dir.name, dir.parent, meta);
        if (score > 0) {
          dirMatches.push({
            fullPath: `${dir.parent === '/' ? '' : dir.parent}/${dir.name}`,
            name: dir.name,
            seasonState,
            score: score + (seasonState === 'exact' ? 0.2 : 0)
          });
        }
      }
      if (dirMatches.length > 0) break;
    }
    if (dirMatches.length > 0) break;
  }

  if (dirMatches.length === 0) return candidates;

  dirMatches.sort((a, b) => b.score - a.score);
  const chosenDir = dirMatches[0];
  let entries = await listAlistDir(chosenDir.fullPath);

  // If root series folder contains season subfolders, descend into matching season
  if (chosenDir.seasonState === 'root') {
    const seasonSub = entries.find(
      e => e.is_dir && !/FLAC|原声带|OST/i.test(e.name) && classifyTvFolderSeason(e.name, targetSeason) === 'exact'
    );
    if (seasonSub) {
      chosenDir.fullPath = `${chosenDir.fullPath}/${seasonSub.name}`;
      entries = await listAlistDir(chosenDir.fullPath);
    }
  }

  for (const entry of entries) {
    if (entry.is_dir || !PLAYABLE_VIDEO_EXT.test(entry.name)) continue;
    if (!matchesEpisodeFile(entry.name, chosenDir.fullPath, targetSeason, targetEpisode)) continue;
    const qInfo = getAcceptedQuality(entry.name, chosenDir.fullPath);
    if (!qInfo) continue;

    candidates.push({
      fullPath: `${chosenDir.fullPath}/${entry.name}`,
      name: entry.name,
      parent: chosenDir.fullPath,
      size: entry.size,
      score: chosenDir.score,
      quality: qInfo.quality,
      rank: qInfo.rank
    });
  }

  return candidates;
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
      console.log('[ChirmyRam] Unable to fetch TMDB metadata');
      return [];
    }

    const candidates = meta.mediaType === 'tv'
      ? await findTvCandidates(meta, Number(season) || 1, Number(episode) || 1)
      : await findMovieCandidates(meta);

    if (candidates.length === 0) {
      console.log(`[ChirmyRam] No 1080P+ streams found for "${meta.enTitle || meta.zhTitle}"`);
      return [];
    }

    candidates.sort((a, b) => (b.rank - a.rank) || (b.score - a.score));
    const topCandidates = candidates.slice(0, MAX_GET_CANDIDATES);

    const streams = [];
    for (const item of topCandidates) {
      const fileInfo = await getAlistFile(item.fullPath);
      if (!fileInfo) continue;

      let streamUrl = '';
      if (fileInfo.raw_url && /^https?:\/\//i.test(fileInfo.raw_url)) {
        streamUrl = fileInfo.raw_url;
      } else if (fileInfo.sign) {
        streamUrl = `${BASE_URL}/d${encodePathSegments(item.fullPath)}?sign=${encodeURIComponent(fileInfo.sign)}`;
      }
      if (!streamUrl) continue;

      const sizeText = formatBytes(fileInfo.size || item.size);
      streams.push({
        name: `ChirmyRam - ${item.quality}`,
        title: `${item.name}${sizeText ? `\n${sizeText}` : ''}`,
        url: streamUrl,
        quality: item.quality,
        size: sizeText || undefined,
        headers: {
          'User-Agent': DEFAULT_USER_AGENT
        },
        provider: 'chirmyram'
      });
    }

    return streams;
  } catch (err) {
    console.error(`[ChirmyRam] Error: ${err.message}`);
    return [];
  }
}

module.exports = { getStreams };
