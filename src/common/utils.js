/**
 * Shared HTTP, title-matching, and quality-parsing helpers for Nuvio scrapers.
 * Designed for React Native (Hermes / ES2016) compatibility.
 */

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

/**
 * Fetch wrapper with timeout protection and optional AbortController cancellation.
 * @param {string} url
 * @param {Object} [options]
 * @param {number} [timeoutMs]
 * @returns {Promise<Response>}
 */
function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  let timer = null;
  let controller = null;
  const fetchOptions = Object.assign({}, options);

  if (typeof AbortController !== 'undefined' && !fetchOptions.signal) {
    controller = new AbortController();
    fetchOptions.signal = controller.signal;
  }

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (controller) {
        try {
          controller.abort();
        } catch (e) {}
      }
      reject(new Error(`Request timed out after ${timeoutMs}ms: ${url}`));
    }, timeoutMs);
  });

  const requestPromise = fetch(url, fetchOptions).finally(() => {
    if (timer) clearTimeout(timer);
  });

  return Promise.race([requestPromise, timeoutPromise]);
}

/**
 * Normalize a media title for cross-punctuation comparison.
 * @param {string} str
 * @returns {string}
 */
function normalizeTitle(str) {
  if (!str) return '';
  let text = String(str).toLowerCase();
  if (typeof text.normalize === 'function') {
    try {
      text = text.normalize('NFKC');
    } catch (e) {}
  }
  return text
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check whether text contains CJK characters.
 * @param {string} str
 * @returns {boolean}
 */
function hasCjk(str) {
  return /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(str);
}

/**
 * Score similarity between a target TMDB title and a candidate title (0..1).
 * Supports both Latin word-based titles and CJK titles.
 * @param {string} targetTitle
 * @param {string} candidateTitle
 * @returns {number}
 */
function scoreTitleMatch(targetTitle, candidateTitle) {
  const a = normalizeTitle(targetTitle);
  const b = normalizeTitle(candidateTitle);
  if (!a || !b) return 0;
  if (a === b) return 1.0;

  // Compact comparison handles missing spaces (e.g. CJK or camelCase)
  const aCompact = a.replace(/\s+/g, '');
  const bCompact = b.replace(/\s+/g, '');
  if (aCompact === bCompact) return 0.98;

  if (hasCjk(aCompact) || hasCjk(bCompact)) {
    if (aCompact.length >= 2 && bCompact.includes(aCompact)) {
      return Math.min(0.95, 0.75 + (aCompact.length / bCompact.length) * 0.2);
    }
    if (bCompact.length >= 2 && aCompact.includes(bCompact)) {
      return Math.min(0.9, 0.7 + (bCompact.length / aCompact.length) * 0.2);
    }
    const aChars = new Set(aCompact.split(''));
    const bChars = new Set(bCompact.split(''));
    let overlap = 0;
    for (const ch of aChars) {
      if (bChars.has(ch)) overlap++;
    }
    const union = aChars.size + bChars.size - overlap;
    return union > 0 ? (overlap / union) * 0.75 : 0;
  }

  const aWords = a.split(' ').filter(Boolean);
  const bWords = b.split(' ').filter(Boolean);
  if (aWords.length === 0 || bWords.length === 0) return 0;

  const bSet = new Set(bWords);
  let matched = 0;
  for (const w of aWords) {
    if (bSet.has(w)) matched++;
  }

  const recall = matched / aWords.length;
  const precision = matched / bWords.length;
  if (matched === 0) return 0;

  // F1-like score with slight penalty if candidate adds many extra words
  const f1 = (2 * recall * precision) / (recall + precision);
  return Math.min(0.95, f1);
}

/**
 * Extract normalized quality label from a filename or path string.
 * Returns '4K', '1440p', '1080p', '720p', '480p', '360p', 'cam', or ''.
 * @param {string} text
 * @returns {string}
 */
function extractQualityFromText(text) {
  if (!text) return '';
  const s = String(text);

  if (/(?:^|[^a-z0-9])(2160[pi]?|4k|uhd)(?:[^a-z0-9]|$)|(?:bd|web|hd)4k/i.test(s)) {
    return '4K';
  }
  if (/(?:^|[^a-z0-9])(1440[pi]?|2k)(?:[^a-z0-9]|$)/i.test(s)) {
    return '1440p';
  }
  if (/(?:^|[^0-9])1080[pi]?(?:[^0-9]|$)|(?:^|[^a-z0-9])fhd(?:[^a-z0-9]|$)/i.test(s)) {
    return '1080p';
  }
  if (/(?:^|[^0-9])720[pi]?(?:[^0-9]|$)/i.test(s)) {
    return '720p';
  }
  if (/(?:^|[^0-9])480[pi]?(?:[^0-9]|$)|(?:^|[^a-z0-9])(sd|dvdrip)(?:[^a-z0-9]|$)/i.test(s)) {
    return '480p';
  }
  if (/(?:^|[^0-9])360[pi]?(?:[^0-9]|$)/i.test(s)) {
    return '360p';
  }
  if (/(?:^|[^a-z0-9])(cam|hdcam|telesync|hdts|tsrip)(?:[^a-z0-9]|$)/i.test(s)) {
    return 'cam';
  }

  return '';
}

/**
 * Convert simple Chinese numerals (1-99) to integer.
 * @param {string} cnStr
 * @returns {number|null}
 */
function parseChineseNumber(cnStr) {
  const digits = {
    '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
    '五': 5, '六': 6, '七': 7, '八': 8, '九': 9
  };
  if (!cnStr) return null;
  if (cnStr === '十') return 10;
  if (cnStr.includes('十')) {
    const parts = cnStr.split('十');
    const tens = parts[0] ? digits[parts[0]] : 1;
    const ones = parts[1] ? digits[parts[1]] : 0;
    if (tens === undefined || ones === undefined) return null;
    return tens * 10 + ones;
  }
  if (cnStr.length === 1 && digits[cnStr] !== undefined) {
    return digits[cnStr];
  }
  return null;
}

/**
 * Extract season number and stripped base title from a TV title or folder name.
 * @param {string} title
 * @returns {{ season: number|null, baseTitle: string }}
 */
function extractSeasonFromTitle(title) {
  const raw = String(title || '').trim();
  const patterns = [
    /\s*[-:]?\s*\bseason\s*0*(\d+)\b/i,
    /\s*[-:]?\s*第\s*0*(\d+)\s*季/,
    /\s*[-:]?\s*第\s*([一二三四五六七八九十]+)\s*季/,
    /\s*[-:]?\s*\bS0*(\d{1,2})\b/i
  ];

  for (let i = 0; i < patterns.length; i++) {
    const match = raw.match(patterns[i]);
    if (match) {
      const seasonNum = i === 2 ? parseChineseNumber(match[1]) : parseInt(match[1], 10);
      const baseTitle = raw.replace(patterns[i], ' ').replace(/\s+/g, ' ').trim();
      return {
        season: Number.isFinite(seasonNum) ? seasonNum : null,
        baseTitle
      };
    }
  }

  return { season: null, baseTitle: raw };
}

/**
 * Format byte count into human-readable file size.
 * @param {number} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (!bytes || typeof bytes !== 'number' || bytes <= 0) return '';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

/**
 * Parse highest video resolution tier from an HLS master playlist.
 * Handles both standard 16:9 and cinemascope aspect ratios (e.g. 1920x804, 3840x1600).
 * @param {string} playlistText
 * @returns {string} '4K' | '1440p' | '1080p' | '720p' | '480p' | ''
 */
function parseMasterPlaylistQuality(playlistText) {
  if (!playlistText) return '';
  const regex = /RESOLUTION=(\d+)x(\d+)/gi;
  let maxRank = 0;
  let match;
  while ((match = regex.exec(playlistText)) !== null) {
    const w = parseInt(match[1], 10);
    const h = parseInt(match[2], 10);
    if (w >= 3800 || h >= 2000) {
      if (2160 > maxRank) maxRank = 2160;
    } else if (w >= 2500 || h >= 1400) {
      if (1440 > maxRank) maxRank = 1440;
    } else if (w >= 1900 || h >= 1000) {
      if (1080 > maxRank) maxRank = 1080;
    } else if (w >= 1200 || h >= 700) {
      if (720 > maxRank) maxRank = 720;
    } else if (w > 0 || h > 0) {
      if (480 > maxRank) maxRank = 480;
    }
  }
  if (maxRank >= 2160) return '4K';
  if (maxRank >= 1440) return '1440p';
  if (maxRank >= 1080) return '1080p';
  if (maxRank >= 720) return '720p';
  if (maxRank > 0) return '480p';
  return '';
}

module.exports = {
  DEFAULT_USER_AGENT,
  fetchWithTimeout,
  normalizeTitle,
  hasCjk,
  scoreTitleMatch,
  extractQualityFromText,
  parseChineseNumber,
  extractSeasonFromTitle,
  formatBytes,
  parseMasterPlaylistQuality
};
