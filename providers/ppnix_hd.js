/**
 * ppnix_hd - Built for Nuvio (1080P+ Only)
 * Generated: 2026-11-30T18:22:43.626Z
 */
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/common/filter.js
var require_filter = __commonJS({
  "src/common/filter.js"(exports2, module2) {
    function analyzeQuality(stream) {
      if (!stream || !stream.url) {
        return { valid: false, quality: "invalid", rank: 0 };
      }
      const rawQuality = String(stream.quality || "").trim();
      const qLower = rawQuality.toLowerCase();
      const nameLower = String(stream.name || "").toLowerCase().replace(/4khdhub/g, "").replace(/4k-hdhub/g, "");
      const titleLower = String(stream.title || "").toLowerCase();
      const urlLower = String(stream.url || "").toLowerCase();
      if (["4k", "2160p", "2160", "uhd"].some((k) => qLower === k || qLower.startsWith("2160") || qLower.startsWith("4k"))) {
        return { valid: true, quality: "4K", rank: 2160 };
      }
      if (["1440p", "1440", "2k"].some((k) => qLower === k || qLower.startsWith("1440"))) {
        return { valid: true, quality: "1440p", rank: 1440 };
      }
      if (["1080p", "1080", "fhd", "1080i"].some((k) => qLower === k || qLower.startsWith("1080"))) {
        return { valid: true, quality: "1080p", rank: 1080 };
      }
      const lowQualities = ["720p", "720", "480p", "480", "360p", "360", "240p", "240", "sd", "cam", "ts", "telesync", "hdts", "dvdrip"];
      if (lowQualities.some((k) => qLower.includes(k))) {
        return { valid: false, quality: qLower, rank: 0 };
      }
      if (/\b(4k|2160p|2160)\b/i.test(nameLower) || /\b(4k|2160p|2160)\b/i.test(titleLower)) {
        return { valid: true, quality: "4K", rank: 2160 };
      }
      if (/\b(1440p|1440|2k)\b/i.test(nameLower) || /\b(1440p|1440|2k)\b/i.test(titleLower)) {
        return { valid: true, quality: "1440p", rank: 1440 };
      }
      if (/\b(1080p|1080|fhd)\b/i.test(nameLower) || /\b(1080p|1080|fhd)\b/i.test(titleLower)) {
        return { valid: true, quality: "1080p", rank: 1080 };
      }
      if (/(2160p|4k|\b2160\b)/i.test(urlLower)) {
        return { valid: true, quality: "4K", rank: 2160 };
      }
      if (/(1080p|fhd|\b1080\b)/i.test(urlLower)) {
        return { valid: true, quality: "1080p", rank: 1080 };
      }
      if (urlLower.includes("master.m3u8") && !lowQualities.some((k) => nameLower.includes(k) || urlLower.includes(k))) {
        return { valid: true, quality: "1080p", rank: 1080 };
      }
      return { valid: false, quality: qLower || "unknown", rank: 0 };
    }
    function getCanonicalUrlKey(url) {
      if (!url)
        return "";
      try {
        const trimmed = String(url).trim();
        const qIndex = trimmed.indexOf("?");
        if (qIndex === -1)
          return trimmed;
        const base = trimmed.substring(0, qIndex);
        const query = trimmed.substring(qIndex + 1);
        const idMatch = query.match(/(?:^|&)(UniqueId|id)=([^&]+)/i);
        if (idMatch) {
          return `${base}?${idMatch[1].toLowerCase()}=${idMatch[2]}`;
        }
        return base;
      } catch (e) {
        return url;
      }
    }
    function filterAndDeduplicate2(streams) {
      if (!Array.isArray(streams) || streams.length === 0) {
        return [];
      }
      const seenUrls = /* @__PURE__ */ new Set();
      const seenCanonicalKeys = /* @__PURE__ */ new Set();
      const filtered = [];
      for (const stream of streams) {
        if (!stream || !stream.url)
          continue;
        const qualityInfo = analyzeQuality(stream);
        if (!qualityInfo.valid || qualityInfo.rank < 1080) {
          continue;
        }
        const rawUrl = String(stream.url).trim();
        if (seenUrls.has(rawUrl)) {
          continue;
        }
        const canonicalKey = getCanonicalUrlKey(rawUrl);
        if (canonicalKey && canonicalKey.length > 20 && seenCanonicalKeys.has(canonicalKey)) {
          continue;
        }
        seenUrls.add(rawUrl);
        if (canonicalKey) {
          seenCanonicalKeys.add(canonicalKey);
        }
        filtered.push({
          name: stream.name || "HD Stream",
          title: stream.title || "HD Video",
          url: rawUrl,
          quality: qualityInfo.quality,
          size: stream.size,
          headers: stream.headers || void 0,
          subtitles: Array.isArray(stream.subtitles) ? stream.subtitles : void 0,
          _rank: qualityInfo.rank
        });
      }
      filtered.sort((a, b) => (b._rank || 0) - (a._rank || 0));
      return filtered.map((s) => {
        const res = Object.assign({}, s);
        delete res._rank;
        return res;
      });
    }
    module2.exports = {
      analyzeQuality,
      filterAndDeduplicate: filterAndDeduplicate2
    };
  }
});

// src/common/utils.js
var require_utils = __commonJS({
  "src/common/utils.js"(exports2, module2) {
    var DEFAULT_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
    function fetchWithTimeout(url, options = {}, timeoutMs = 1e4) {
      let timer = null;
      let controller = null;
      const fetchOptions = Object.assign({}, options);
      if (typeof AbortController !== "undefined" && !fetchOptions.signal) {
        controller = new AbortController();
        fetchOptions.signal = controller.signal;
      }
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          if (controller) {
            try {
              controller.abort();
            } catch (e) {
            }
          }
          reject(new Error(`Request timed out after ${timeoutMs}ms: ${url}`));
        }, timeoutMs);
      });
      const requestPromise = fetch(url, fetchOptions).finally(() => {
        if (timer)
          clearTimeout(timer);
      });
      return Promise.race([requestPromise, timeoutPromise]);
    }
    function normalizeTitle(str) {
      if (!str)
        return "";
      let text = String(str).toLowerCase();
      if (typeof text.normalize === "function") {
        try {
          text = text.normalize("NFKC");
        } catch (e) {
        }
      }
      return text.replace(/['’`]/g, "").replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, " ").replace(/\s+/g, " ").trim();
    }
    function hasCjk(str) {
      return /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(str);
    }
    function scoreTitleMatch(targetTitle, candidateTitle) {
      const a = normalizeTitle(targetTitle);
      const b = normalizeTitle(candidateTitle);
      if (!a || !b)
        return 0;
      if (a === b)
        return 1;
      const aCompact = a.replace(/\s+/g, "");
      const bCompact = b.replace(/\s+/g, "");
      if (aCompact === bCompact)
        return 0.98;
      if (hasCjk(aCompact) || hasCjk(bCompact)) {
        if (aCompact.length >= 2 && bCompact.includes(aCompact)) {
          return Math.min(0.95, 0.75 + aCompact.length / bCompact.length * 0.2);
        }
        if (bCompact.length >= 2 && aCompact.includes(bCompact)) {
          return Math.min(0.9, 0.7 + bCompact.length / aCompact.length * 0.2);
        }
        const aChars = new Set(aCompact.split(""));
        const bChars = new Set(bCompact.split(""));
        let overlap = 0;
        for (const ch of aChars) {
          if (bChars.has(ch))
            overlap++;
        }
        const union = aChars.size + bChars.size - overlap;
        return union > 0 ? overlap / union * 0.75 : 0;
      }
      const aWords = a.split(" ").filter(Boolean);
      const bWords = b.split(" ").filter(Boolean);
      if (aWords.length === 0 || bWords.length === 0)
        return 0;
      const bSet = new Set(bWords);
      let matched = 0;
      for (const w of aWords) {
        if (bSet.has(w))
          matched++;
      }
      const recall = matched / aWords.length;
      const precision = matched / bWords.length;
      if (matched === 0)
        return 0;
      const f1 = 2 * recall * precision / (recall + precision);
      return Math.min(0.95, f1);
    }
    function extractQualityFromText(text) {
      if (!text)
        return "";
      const s = String(text);
      if (/(?:^|[^a-z0-9])(2160[pi]?|4k|uhd)(?:[^a-z0-9]|$)|(?:bd|web|hd)4k/i.test(s)) {
        return "4K";
      }
      if (/(?:^|[^a-z0-9])(1440[pi]?|2k)(?:[^a-z0-9]|$)/i.test(s)) {
        return "1440p";
      }
      if (/(?:^|[^0-9])1080[pi]?(?:[^0-9]|$)|(?:^|[^a-z0-9])fhd(?:[^a-z0-9]|$)/i.test(s)) {
        return "1080p";
      }
      if (/(?:^|[^0-9])720[pi]?(?:[^0-9]|$)/i.test(s)) {
        return "720p";
      }
      if (/(?:^|[^0-9])480[pi]?(?:[^0-9]|$)|(?:^|[^a-z0-9])(sd|dvdrip)(?:[^a-z0-9]|$)/i.test(s)) {
        return "480p";
      }
      if (/(?:^|[^0-9])360[pi]?(?:[^0-9]|$)/i.test(s)) {
        return "360p";
      }
      if (/(?:^|[^a-z0-9])(cam|hdcam|telesync|hdts|tsrip)(?:[^a-z0-9]|$)/i.test(s)) {
        return "cam";
      }
      return "";
    }
    function parseChineseNumber(cnStr) {
      const digits = {
        "\u96F6": 0,
        "\u4E00": 1,
        "\u4E8C": 2,
        "\u4E24": 2,
        "\u4E09": 3,
        "\u56DB": 4,
        "\u4E94": 5,
        "\u516D": 6,
        "\u4E03": 7,
        "\u516B": 8,
        "\u4E5D": 9
      };
      if (!cnStr)
        return null;
      if (cnStr === "\u5341")
        return 10;
      if (cnStr.includes("\u5341")) {
        const parts = cnStr.split("\u5341");
        const tens = parts[0] ? digits[parts[0]] : 1;
        const ones = parts[1] ? digits[parts[1]] : 0;
        if (tens === void 0 || ones === void 0)
          return null;
        return tens * 10 + ones;
      }
      if (cnStr.length === 1 && digits[cnStr] !== void 0) {
        return digits[cnStr];
      }
      return null;
    }
    function extractSeasonFromTitle(title) {
      const raw = String(title || "").trim();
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
          const baseTitle = raw.replace(patterns[i], " ").replace(/\s+/g, " ").trim();
          return {
            season: Number.isFinite(seasonNum) ? seasonNum : null,
            baseTitle
          };
        }
      }
      return { season: null, baseTitle: raw };
    }
    function formatBytes(bytes) {
      if (!bytes || typeof bytes !== "number" || bytes <= 0)
        return "";
      const gb = bytes / (1024 * 1024 * 1024);
      if (gb >= 1)
        return `${gb.toFixed(2)} GB`;
      const mb = bytes / (1024 * 1024);
      return `${mb.toFixed(1)} MB`;
    }
    function parseMasterPlaylistQuality(playlistText) {
      if (!playlistText)
        return "";
      const regex = /RESOLUTION=(\d+)x(\d+)/gi;
      let maxRank = 0;
      let match;
      while ((match = regex.exec(playlistText)) !== null) {
        const w = parseInt(match[1], 10);
        const h = parseInt(match[2], 10);
        if (w >= 3800 || h >= 2e3) {
          if (2160 > maxRank)
            maxRank = 2160;
        } else if (w >= 2500 || h >= 1400) {
          if (1440 > maxRank)
            maxRank = 1440;
        } else if (w >= 1900 || h >= 1e3) {
          if (1080 > maxRank)
            maxRank = 1080;
        } else if (w >= 1200 || h >= 700) {
          if (720 > maxRank)
            maxRank = 720;
        } else if (w > 0 || h > 0) {
          if (480 > maxRank)
            maxRank = 480;
        }
      }
      if (maxRank >= 2160)
        return "4K";
      if (maxRank >= 1440)
        return "1440p";
      if (maxRank >= 1080)
        return "1080p";
      if (maxRank >= 720)
        return "720p";
      if (maxRank > 0)
        return "480p";
      return "";
    }
    module2.exports = {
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
  }
});

// src/common/tmdb.js
var require_tmdb = __commonJS({
  "src/common/tmdb.js"(exports2, module2) {
    var { fetchWithTimeout } = require_utils();
    var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
    var TMDB_BASE_URL = "https://api.themoviedb.org/3";
    function resolveTmdbId(rawId, isTv) {
      return __async(this, null, function* () {
        const idStr = String(rawId || "").trim();
        if (!idStr)
          return null;
        if (/^tt\d+/i.test(idStr)) {
          const findUrl = `${TMDB_BASE_URL}/find/${encodeURIComponent(idStr)}?api_key=${TMDB_API_KEY}&external_source=imdb_id`;
          try {
            const res = yield fetchWithTimeout(findUrl, {}, 8e3);
            if (!res.ok)
              return null;
            const data = yield res.json();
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
      });
    }
    function fetchTmdbLang(tmdbId, endpoint, language, includeExternalIds = false) {
      return __async(this, null, function* () {
        const extra = includeExternalIds ? "&append_to_response=external_ids" : "";
        const url = `${TMDB_BASE_URL}/${endpoint}/${tmdbId}?api_key=${TMDB_API_KEY}&language=${language}${extra}`;
        try {
          const res = yield fetchWithTimeout(url, {}, 8e3);
          if (!res.ok)
            return null;
          return yield res.json();
        } catch (e) {
          return null;
        }
      });
    }
    function getTmdbSeasonInfo(tmdbId, seasonNumber) {
      return __async(this, null, function* () {
        if (!tmdbId || !seasonNumber)
          return null;
        const url = `${TMDB_BASE_URL}/tv/${tmdbId}/season/${seasonNumber}?api_key=${TMDB_API_KEY}&language=en-US`;
        try {
          const res = yield fetchWithTimeout(url, {}, 8e3);
          if (!res.ok)
            return null;
          const data = yield res.json();
          const yearMatch = String(data.air_date || "").match(/^(\d{4})/);
          return {
            name: String(data.name || "").trim(),
            year: yearMatch ? parseInt(yearMatch[1], 10) : null,
            episodeCount: Array.isArray(data.episodes) ? data.episodes.length : null
          };
        } catch (e) {
          return null;
        }
      });
    }
    function getTmdbMetadata(rawId, mediaType) {
      return __async(this, null, function* () {
        const isTv = mediaType === "tv" || mediaType === "series";
        const endpoint = isTv ? "tv" : "movie";
        const rawStr = String(rawId || "").trim();
        const explicitImdbId = /^tt\d+/i.test(rawStr) ? rawStr : "";
        const tmdbId = yield resolveTmdbId(rawId, isTv);
        if (!tmdbId)
          return null;
        const [enData, zhData] = yield Promise.all([
          fetchTmdbLang(tmdbId, endpoint, "en-US", true),
          fetchTmdbLang(tmdbId, endpoint, "zh-CN", false)
        ]);
        const primary = enData || zhData;
        if (!primary)
          return null;
        const enTitle = String(isTv ? enData && enData.name || "" : enData && enData.title || "").trim();
        const zhTitle = String(isTv ? zhData && zhData.name || "" : zhData && zhData.title || "").trim();
        const originalTitle = String(
          isTv ? primary.original_name || "" : primary.original_title || ""
        ).trim();
        const dateStr = isTv ? primary.first_air_date : primary.release_date;
        const yearMatch = String(dateStr || "").match(/^(\d{4})/);
        const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
        const originCountry = Array.isArray(primary.origin_country) ? primary.origin_country : [];
        const genreIds = Array.isArray(primary.genres) ? primary.genres.map((g) => g.id) : [];
        const imdbId = explicitImdbId || String(enData && enData.external_ids && enData.external_ids.imdb_id || "").trim() || "";
        const seen = /* @__PURE__ */ new Set();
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
      });
    }
    module2.exports = {
      resolveTmdbId,
      getTmdbMetadata,
      getTmdbSeasonInfo
    };
  }
});

// src/common/scrapers/ppnix.js
var require_ppnix = __commonJS({
  "src/common/scrapers/ppnix.js"(exports2, module2) {
    var cheerio = require("cheerio-without-node-native");
    var { getTmdbMetadata } = require_tmdb();
    var {
      DEFAULT_USER_AGENT,
      fetchWithTimeout,
      scoreTitleMatch,
      extractQualityFromText,
      extractSeasonFromTitle
    } = require_utils();
    var BASE_URL = "https://www.ppnix.com";
    var REQUEST_TIMEOUT_MS = 1e4;
    var COMMON_HEADERS = {
      "User-Agent": DEFAULT_USER_AGENT,
      "Referer": `${BASE_URL}/`,
      "Origin": BASE_URL
    };
    var SUBTITLE_LABELS = {
      en: "English",
      cn: "\u7B80\u4F53\u4E2D\u6587",
      tw: "\u7E41\u9AD4\u4E2D\u6587"
    };
    function searchPpnix(query, useChinesePath) {
      return __async(this, null, function* () {
        const sanitized = String(query || "").replace(/-/g, " ").replace(/\s+/g, " ").trim();
        if (!sanitized)
          return [];
        const prefix = useChinesePath ? "/cn" : "";
        const url = `${BASE_URL}${prefix}/search/${encodeURIComponent(sanitized)}--.html`;
        try {
          const res = yield fetchWithTimeout(url, { headers: COMMON_HEADERS }, REQUEST_TIMEOUT_MS);
          if (!res.ok)
            return [];
          const html = yield res.text();
          const $ = cheerio.load(html);
          const items = [];
          $(".lists-content ul li").each((_, el) => {
            const link = $(el).find("a.thumbnail").attr("href") || $(el).find("h2 a").attr("href") || "";
            if (!link)
              return;
            const mediaType = /\/tv\//.test(link) ? "tv" : /\/movie\//.test(link) ? "movie" : "";
            if (!mediaType)
              return;
            const title = ($(el).find("h2 a").attr("title") || $(el).find("h2 a").text() || "").trim();
            const yearRaw = $(el).find(".countrie span.orange").text().trim();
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
      });
    }
    function selectBestMatch(items, meta, targetSeason) {
      let best = null;
      let bestScore = 0;
      for (const item of items) {
        if (item.mediaType !== meta.mediaType)
          continue;
        let candidateTitle = item.title;
        let seasonBonus = 0;
        if (meta.mediaType === "tv") {
          const parsed = extractSeasonFromTitle(item.title);
          candidateTitle = parsed.baseTitle;
          if (parsed.season !== null) {
            if (parsed.season !== targetSeason)
              continue;
            seasonBonus = 0.15;
          } else if (targetSeason > 1) {
            continue;
          }
        }
        let maxTitleScore = 0;
        for (const targetTitle of meta.titles) {
          const s = scoreTitleMatch(targetTitle, candidateTitle);
          if (s > maxTitleScore)
            maxTitleScore = s;
        }
        if (maxTitleScore < 0.7)
          continue;
        if (meta.year && item.year) {
          if (meta.mediaType === "movie") {
            if (Math.abs(meta.year - item.year) > 1)
              continue;
          } else if (targetSeason === 1) {
            if (Math.abs(meta.year - item.year) > 1)
              continue;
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
    function parseDetailScript(html) {
      const infoIdMatch = html.match(/infoid\s*=\s*(\d+)/);
      const m3u8Match = html.match(/m3u8\s*=\s*\[([^\]]*)\]/);
      if (!infoIdMatch || !m3u8Match)
        return null;
      const params = [];
      const tokenRegex = /['"]([^'"]+)['"]/g;
      let m;
      while ((m = tokenRegex.exec(m3u8Match[1])) !== null) {
        params.push(m[1]);
      }
      if (params.length === 0)
        return null;
      const subMatch = html.match(/sub\s*=\s*['"]([^'"]*)['"]/);
      const subLangs = subMatch ? subMatch[1].split("|").map((s) => s.trim()).filter(Boolean) : [];
      return {
        infoid: infoIdMatch[1],
        subLangs,
        params
      };
    }
    function resolvePlaylistQuality(playlistText, param) {
      const paramQuality = extractQualityFromText(param);
      if (paramQuality)
        return paramQuality;
      const resMatches = playlistText.match(/RESOLUTION=\d+x(\d+)/gi) || [];
      let maxHeight = 0;
      for (const entry of resMatches) {
        const hMatch = entry.match(/x(\d+)/i);
        if (hMatch) {
          const h = parseInt(hMatch[1], 10);
          if (h > maxHeight)
            maxHeight = h;
        }
      }
      if (maxHeight >= 2e3)
        return "4K";
      if (maxHeight >= 1400)
        return "1440p";
      if (maxHeight >= 1e3)
        return "1080p";
      if (maxHeight >= 700)
        return "720p";
      if (maxHeight > 0)
        return "480p";
      if (/^\d+$/.test(String(param || "").trim())) {
        return "1080p";
      }
      return "";
    }
    function getStreams2(tmdbId, mediaType = "movie", season = null, episode = null) {
      return __async(this, null, function* () {
        try {
          const meta = yield getTmdbMetadata(tmdbId, mediaType);
          if (!meta || meta.titles.length === 0) {
            console.log("[PPnix] Unable to fetch TMDB metadata");
            return [];
          }
          const targetSeason = meta.mediaType === "tv" ? Number(season) || 1 : null;
          const targetEpisode = meta.mediaType === "tv" ? Number(episode) || 1 : null;
          let bestMatch = null;
          if (meta.enTitle) {
            const enItems = yield searchPpnix(meta.enTitle, false);
            bestMatch = selectBestMatch(enItems, meta, targetSeason);
          }
          if (!bestMatch && meta.zhTitle) {
            const zhItems = yield searchPpnix(meta.zhTitle, true);
            bestMatch = selectBestMatch(zhItems, meta, targetSeason);
          }
          if (!bestMatch && meta.originalTitle && meta.originalTitle !== meta.enTitle) {
            const origItems = yield searchPpnix(meta.originalTitle, false);
            bestMatch = selectBestMatch(origItems, meta, targetSeason);
          }
          if (!bestMatch) {
            console.log(`[PPnix] No match found for "${meta.enTitle || meta.zhTitle}"`);
            return [];
          }
          const detailUrl = bestMatch.href.startsWith("http") ? bestMatch.href : `${BASE_URL}${bestMatch.href}`;
          const detailRes = yield fetchWithTimeout(detailUrl, { headers: COMMON_HEADERS }, REQUEST_TIMEOUT_MS);
          if (!detailRes.ok)
            return [];
          const detailHtml = yield detailRes.text();
          const parsed = parseDetailScript(detailHtml);
          if (!parsed) {
            console.log(`[PPnix] Failed to parse stream metadata on ${detailUrl}`);
            return [];
          }
          let selectedParams = parsed.params;
          if (meta.mediaType === "tv") {
            const epStr = String(targetEpisode);
            const epPadded = epStr.padStart(2, "0");
            const matchedParam = parsed.params.find((p) => p === epStr || p === epPadded);
            if (!matchedParam) {
              console.log(`[PPnix] Episode ${targetEpisode} not found in playlist [${parsed.params.join(",")}]`);
              return [];
            }
            selectedParams = [matchedParam];
          }
          const playbackHeaders = {
            "User-Agent": DEFAULT_USER_AGENT,
            "Referer": detailUrl,
            "Origin": BASE_URL
          };
          const streams = [];
          for (const param of selectedParams) {
            const m3u8Url = `${BASE_URL}/info/m3u8/${parsed.infoid}/${encodeURIComponent(param)}.m3u8`;
            let playlistText = "";
            try {
              const m3u8Res = yield fetchWithTimeout(
                m3u8Url,
                { headers: playbackHeaders },
                REQUEST_TIMEOUT_MS
              );
              if (!m3u8Res.ok)
                continue;
              playlistText = yield m3u8Res.text();
              if (!playlistText.includes("#EXTM3U"))
                continue;
            } catch (e) {
              console.log(`[PPnix] Failed to verify playlist ${m3u8Url}: ${e.message}`);
              continue;
            }
            const quality = resolvePlaylistQuality(playlistText, param);
            if (!quality)
              continue;
            const subtitles = parsed.subLangs.map((lang) => ({
              url: `${BASE_URL}/info/subtitle/${parsed.infoid}/${encodeURIComponent(param)}/${encodeURIComponent(lang)}.srt`,
              language: lang,
              name: SUBTITLE_LABELS[lang] || lang.toUpperCase(),
              headers: playbackHeaders
            }));
            const displayTitle = meta.mediaType === "tv" ? `${meta.enTitle || meta.zhTitle} S${String(targetSeason).padStart(2, "0")}E${String(targetEpisode).padStart(2, "0")}` : `${meta.enTitle || meta.zhTitle}${meta.year ? ` (${meta.year})` : ""}`;
            streams.push({
              name: `PPnix - ${quality}`,
              title: `${displayTitle} | HLS`,
              url: m3u8Url,
              quality,
              headers: playbackHeaders,
              provider: "ppnix",
              subtitles
            });
          }
          return streams;
        } catch (err) {
          console.error(`[PPnix] Error: ${err.message}`);
          return [];
        }
      });
    }
    module2.exports = { getStreams: getStreams2 };
  }
});

// src/ppnix_hd/index.js
var { filterAndDeduplicate } = require_filter();
var ppnix = require_ppnix();
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const raw = yield ppnix.getStreams(tmdbId, mediaType, season, episode);
      return filterAndDeduplicate(raw);
    } catch (e) {
      console.error("[PPnix HD] Error:", e.message);
      return [];
    }
  });
}
module.exports = { getStreams };
