/**
 * chirmyram_hd - Built for Nuvio (1080P+ Only)
 * Generated: 2026-11-30T18:22:43.600Z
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

// src/common/scrapers/chirmyram.js
var require_chirmyram = __commonJS({
  "src/common/scrapers/chirmyram.js"(exports2, module2) {
    var { getTmdbMetadata } = require_tmdb();
    var {
      DEFAULT_USER_AGENT,
      fetchWithTimeout,
      scoreTitleMatch,
      extractQualityFromText,
      extractSeasonFromTitle,
      formatBytes
    } = require_utils();
    var BASE_URL = "https://al.chirmyram.com";
    var API_TIMEOUT_MS = 8e3;
    var MAX_GET_CANDIDATES = 3;
    var PLAYABLE_VIDEO_EXT = /\.(mkv|mp4|m4v|mov|ts|m2ts|webm)$/i;
    var EXCLUDED_PATH_PREFIXES = ["/doc", "/rep"];
    var ASIAN_COUNTRIES = /* @__PURE__ */ new Set(["CN", "HK", "TW", "JP", "KR", "TH", "SG"]);
    function delay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }
    function alistPost(endpoint, payload, retries = 3) {
      return __async(this, null, function* () {
        const url = `${BASE_URL}${endpoint}`;
        for (let attempt = 0; attempt <= retries; attempt++) {
          try {
            const res = yield fetchWithTimeout(
              url,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "User-Agent": DEFAULT_USER_AGENT
                },
                body: JSON.stringify(payload)
              },
              API_TIMEOUT_MS
            );
            if (!res.ok) {
              if (res.status >= 500 && attempt < retries) {
                yield delay(200 * (attempt + 1));
                continue;
              }
              return null;
            }
            const json = yield res.json();
            if (json && json.code === 200) {
              return json.data || null;
            }
            if (json && json.code >= 500 && attempt < retries) {
              yield delay(300 * (attempt + 1));
              continue;
            }
            return null;
          } catch (err) {
            if (attempt < retries) {
              yield delay(200 * (attempt + 1));
              continue;
            }
            console.log(`[ChirmyRam] ${endpoint} failed: ${err.message}`);
            return null;
          }
        }
        return null;
      });
    }
    function searchAlist(parent, keywords, scope = 0, perPage = 50) {
      return __async(this, null, function* () {
        if (!keywords || !keywords.trim())
          return [];
        const data = yield alistPost("/api/fs/search", {
          parent,
          keywords: keywords.trim(),
          scope,
          page: 1,
          per_page: perPage,
          password: ""
        });
        return data && Array.isArray(data.content) ? data.content : [];
      });
    }
    function listAlistDir(dirPath) {
      return __async(this, null, function* () {
        const data = yield alistPost("/api/fs/list", {
          path: dirPath,
          password: "",
          page: 1,
          per_page: 0,
          refresh: false
        });
        return data && Array.isArray(data.content) ? data.content : [];
      });
    }
    function getAlistFile(filePath) {
      return __async(this, null, function* () {
        return alistPost("/api/fs/get", {
          path: filePath,
          password: ""
        });
      });
    }
    function isExcludedPath(itemPath) {
      const p = String(itemPath || "").toLowerCase();
      return EXCLUDED_PATH_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
    }
    function extractNameVariants(rawName) {
      let stripped = String(rawName || "").replace(PLAYABLE_VIDEO_EXT, "").replace(/\bS\d{1,2}(?:E\d{1,3})?\b.*$/i, "").replace(/\b(2160p|1440p|1080p|720p|480p|4k|bd1080p|bluray|bdrip|web-dl|webrip|remux|x264|x265|hevc|h264|h265)\b.*$/i, "").trim();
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
        if (inner)
          variants.push(inner);
      }
      const withoutBrackets = stripped.replace(/[\[\(【（][^\]\)】）]*[\]\)】）]/g, " ").trim();
      if (withoutBrackets)
        variants.push(withoutBrackets);
      if (stripped)
        variants.push(stripped);
      return variants;
    }
    function scoreCandidateMatch(name, parentPath, meta) {
      const variants = extractNameVariants(name);
      const parentBase = String(parentPath || "").split("/").filter(Boolean).pop() || "";
      if (parentBase && parentBase.length > 2) {
        variants.push(...extractNameVariants(parentBase));
      }
      let bestTitleScore = 0;
      for (const target of meta.titles) {
        for (const v of variants) {
          const s = scoreTitleMatch(target, v);
          if (s > bestTitleScore)
            bestTitleScore = s;
        }
      }
      if (bestTitleScore < 0.65)
        return 0;
      const yearMatch = `${name} ${parentBase}`.match(/\b(19\d{2}|20\d{2})\b/);
      if (meta.year && yearMatch) {
        const itemYear = parseInt(yearMatch[1], 10);
        if (meta.mediaType === "movie" && Math.abs(meta.year - itemYear) > 1) {
          return 0;
        }
        if (meta.mediaType === "tv" && itemYear < meta.year - 1) {
          return 0;
        }
        if (Math.abs(meta.year - itemYear) <= 1) {
          bestTitleScore += meta.year === itemYear ? 0.1 : 0.05;
        }
      }
      return bestTitleScore;
    }
    function matchesEpisodeFile(fileName, parentPath, targetSeason, targetEpisode) {
      const name = String(fileName || "");
      const parent = String(parentPath || "");
      const seMatch = name.match(/\bS0*(\d{1,2})[._\-\s]*E0*(\d{1,3})\b/i) || name.match(/\b(\d{1,2})x(\d{1,3})\b/i);
      if (seMatch) {
        return parseInt(seMatch[1], 10) === targetSeason && parseInt(seMatch[2], 10) === targetEpisode;
      }
      const parentSeasonMatch = parent.match(/(?:\bS0*(\d{1,2})\b|第\s*0*(\d{1,2})\s*季)/i);
      const parentSeason = parentSeasonMatch ? parseInt(parentSeasonMatch[1] || parentSeasonMatch[2], 10) : null;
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
    function classifyTvFolderSeason(folderName, targetSeason) {
      const { season } = extractSeasonFromTitle(folderName);
      if (season === null)
        return "root";
      return season === targetSeason ? "exact" : "mismatch";
    }
    function getAcceptedQuality(name, parentPath) {
      const q = extractQualityFromText(name) || extractQualityFromText(parentPath);
      if (q === "4K")
        return { quality: "4K", rank: 2160 };
      if (q === "1440p")
        return { quality: "1440p", rank: 1440 };
      if (q === "1080p")
        return { quality: "1080p", rank: 1080 };
      return null;
    }
    function encodePathSegments(fullPath) {
      return String(fullPath || "").split("/").map((seg) => encodeURIComponent(seg)).join("/");
    }
    function getSearchRoots(meta) {
      const isAnimation = Array.isArray(meta.genreIds) && meta.genreIds.includes(16);
      if (meta.mediaType === "movie") {
        return isAnimation ? ["/ani", "/mov"] : ["/mov", "/ani"];
      }
      const isAsian = Array.isArray(meta.originCountry) && meta.originCountry.some((c) => ASIAN_COUNTRIES.has(c));
      if (isAnimation) {
        return ["/ani", isAsian ? "/tlv1" : "/tlv2"];
      }
      return isAsian ? ["/tlv1", "/tlv2", "/ani"] : ["/tlv2", "/tlv1", "/ani"];
    }
    function findMovieCandidates(meta) {
      return __async(this, null, function* () {
        const roots = getSearchRoots(meta);
        const candidates = [];
        const dirFallbacks = [];
        const seenPaths = /* @__PURE__ */ new Set();
        for (const root of roots) {
          for (const title of meta.titles) {
            const results = yield searchAlist(root, title, 0, 50);
            for (const item of results) {
              if (!item || !item.name || isExcludedPath(item.parent))
                continue;
              const fullPath = `${item.parent === "/" ? "" : item.parent}/${item.name}`;
              if (seenPaths.has(fullPath))
                continue;
              seenPaths.add(fullPath);
              if (item.is_dir) {
                const score = scoreCandidateMatch(item.name, item.parent, meta);
                if (score > 0)
                  dirFallbacks.push({ fullPath, name: item.name, parent: item.parent, score });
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
            if (candidates.length > 0)
              break;
          }
          if (candidates.length > 0)
            break;
        }
        if (candidates.length === 0 && dirFallbacks.length > 0) {
          dirFallbacks.sort((a, b) => b.score - a.score);
          const topDir = dirFallbacks[0];
          const entries = yield listAlistDir(topDir.fullPath);
          for (const entry of entries) {
            if (entry.is_dir || !PLAYABLE_VIDEO_EXT.test(entry.name))
              continue;
            const qInfo = getAcceptedQuality(entry.name, topDir.fullPath);
            if (!qInfo)
              continue;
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
      });
    }
    function findTvCandidates(meta, targetSeason, targetEpisode) {
      return __async(this, null, function* () {
        const roots = getSearchRoots(meta);
        const epTag = `S${String(targetSeason).padStart(2, "0")}E${String(targetEpisode).padStart(2, "0")}`;
        const candidates = [];
        const seenPaths = /* @__PURE__ */ new Set();
        for (const root of roots) {
          for (const title of meta.titles) {
            const results = yield searchAlist(root, `${title} ${epTag}`, 2, 30);
            for (const item of results) {
              if (!item || item.is_dir || !PLAYABLE_VIDEO_EXT.test(item.name) || isExcludedPath(item.parent)) {
                continue;
              }
              const fullPath = `${item.parent === "/" ? "" : item.parent}/${item.name}`;
              if (seenPaths.has(fullPath))
                continue;
              seenPaths.add(fullPath);
              if (!matchesEpisodeFile(item.name, item.parent, targetSeason, targetEpisode))
                continue;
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
            if (candidates.length > 0)
              break;
          }
          if (candidates.length > 0)
            break;
        }
        if (candidates.length > 0)
          return candidates;
        const dirMatches = [];
        for (const root of roots) {
          for (const title of meta.titles) {
            const dirs = yield searchAlist(root, title, 1, 30);
            for (const dir of dirs) {
              if (!dir || !dir.is_dir || isExcludedPath(dir.parent))
                continue;
              if (/FLAC|原声带|OST/i.test(dir.name))
                continue;
              const seasonState = classifyTvFolderSeason(dir.name, targetSeason);
              if (seasonState === "mismatch")
                continue;
              const score = scoreCandidateMatch(dir.name, dir.parent, meta);
              if (score > 0) {
                dirMatches.push({
                  fullPath: `${dir.parent === "/" ? "" : dir.parent}/${dir.name}`,
                  name: dir.name,
                  seasonState,
                  score: score + (seasonState === "exact" ? 0.2 : 0)
                });
              }
            }
            if (dirMatches.length > 0)
              break;
          }
          if (dirMatches.length > 0)
            break;
        }
        if (dirMatches.length === 0)
          return candidates;
        dirMatches.sort((a, b) => b.score - a.score);
        const chosenDir = dirMatches[0];
        let entries = yield listAlistDir(chosenDir.fullPath);
        if (chosenDir.seasonState === "root") {
          const seasonSub = entries.find(
            (e) => e.is_dir && !/FLAC|原声带|OST/i.test(e.name) && classifyTvFolderSeason(e.name, targetSeason) === "exact"
          );
          if (seasonSub) {
            chosenDir.fullPath = `${chosenDir.fullPath}/${seasonSub.name}`;
            entries = yield listAlistDir(chosenDir.fullPath);
          }
        }
        for (const entry of entries) {
          if (entry.is_dir || !PLAYABLE_VIDEO_EXT.test(entry.name))
            continue;
          if (!matchesEpisodeFile(entry.name, chosenDir.fullPath, targetSeason, targetEpisode))
            continue;
          const qInfo = getAcceptedQuality(entry.name, chosenDir.fullPath);
          if (!qInfo)
            continue;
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
      });
    }
    function getStreams2(tmdbId, mediaType = "movie", season = null, episode = null) {
      return __async(this, null, function* () {
        try {
          const meta = yield getTmdbMetadata(tmdbId, mediaType);
          if (!meta || meta.titles.length === 0) {
            console.log("[ChirmyRam] Unable to fetch TMDB metadata");
            return [];
          }
          const candidates = meta.mediaType === "tv" ? yield findTvCandidates(meta, Number(season) || 1, Number(episode) || 1) : yield findMovieCandidates(meta);
          if (candidates.length === 0) {
            console.log(`[ChirmyRam] No 1080P+ streams found for "${meta.enTitle || meta.zhTitle}"`);
            return [];
          }
          candidates.sort((a, b) => b.rank - a.rank || b.score - a.score);
          const topCandidates = candidates.slice(0, MAX_GET_CANDIDATES);
          const streams = [];
          for (const item of topCandidates) {
            const fileInfo = yield getAlistFile(item.fullPath);
            if (!fileInfo)
              continue;
            let streamUrl = "";
            if (fileInfo.raw_url && /^https?:\/\//i.test(fileInfo.raw_url)) {
              streamUrl = fileInfo.raw_url;
            } else if (fileInfo.sign) {
              streamUrl = `${BASE_URL}/d${encodePathSegments(item.fullPath)}?sign=${encodeURIComponent(fileInfo.sign)}`;
            }
            if (!streamUrl)
              continue;
            const sizeText = formatBytes(fileInfo.size || item.size);
            streams.push({
              name: `ChirmyRam - ${item.quality}`,
              title: `${item.name}${sizeText ? `
${sizeText}` : ""}`,
              url: streamUrl,
              quality: item.quality,
              size: sizeText || void 0,
              headers: {
                "User-Agent": DEFAULT_USER_AGENT
              },
              provider: "chirmyram"
            });
          }
          return streams;
        } catch (err) {
          console.error(`[ChirmyRam] Error: ${err.message}`);
          return [];
        }
      });
    }
    module2.exports = { getStreams: getStreams2 };
  }
});

// src/chirmyram_hd/index.js
var { filterAndDeduplicate } = require_filter();
var chirmyram = require_chirmyram();
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const raw = yield chirmyram.getStreams(tmdbId, mediaType, season, episode);
      return filterAndDeduplicate(raw);
    } catch (e) {
      console.error("[ChirmyRam HD] Error:", e.message);
      return [];
    }
  });
}
module.exports = { getStreams };
