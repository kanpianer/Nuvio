/**
 * Stremio Addon Manifest Builder
 * Converts Nuvio manifest.json scrapers into standard Stremio Addon manifest.json definitions.
 */

const fs = require('fs');
const path = require('path');

const ROOT_MANIFEST_PATH = path.join(__dirname, '..', 'manifest.json');

/**
 * Load Nuvio root manifest.json.
 * @returns {Object}
 */
function loadNuvioManifest() {
  const raw = fs.readFileSync(ROOT_MANIFEST_PATH, 'utf8');
  return JSON.parse(raw);
}

/**
 * Map Nuvio supportedTypes to Stremio resource types.
 * Nuvio uses 'tv' for TV series; Stremio uses 'series'.
 * @param {Array<string>} supportedTypes
 * @returns {Array<string>}
 */
function mapSupportedTypes(supportedTypes) {
  const mapped = [];
  const seen = new Set();
  for (const t of Array.isArray(supportedTypes) ? supportedTypes : ['movie', 'tv']) {
    const stremioType = t === 'tv' ? 'series' : String(t);
    if (!seen.has(stremioType)) {
      seen.add(stremioType);
      mapped.push(stremioType);
    }
  }
  return mapped.length > 0 ? mapped : ['movie', 'series'];
}

/**
 * Convert a single Nuvio scraper entry into a Stremio Addon manifest object.
 * @param {Object} scraper
 * @param {Object} [rootMeta]
 * @returns {Object}
 */
function toStremioManifest(scraper, rootMeta = {}) {
  const types = mapSupportedTypes(scraper.supportedTypes);
  const idPrefixes = ['tt', 'tmdb:'];

  return {
    id: `org.nuvio.hd.${scraper.id}`,
    version: scraper.version || rootMeta.version || '1.0.0',
    name: scraper.name || scraper.id,
    description: scraper.description || rootMeta.description || '',
    logo: scraper.logo || undefined,
    types,
    resources: [
      {
        name: 'stream',
        types,
        idPrefixes
      }
    ],
    idPrefixes,
    catalogs: [],
    behaviorHints: {
      configurable: false,
      configurationRequired: false
    }
  };
}

/**
 * List all enabled scrapers from manifest.json alongside their Stremio manifests.
 * @returns {Array<{id: string, scraper: Object, manifest: Object}>}
 */
function getAllStremioAddons() {
  const root = loadNuvioManifest();
  const scrapers = Array.isArray(root.scrapers) ? root.scrapers : [];
  return scrapers
    .filter(s => s && s.id && s.enabled !== false)
    .map(scraper => ({
      id: scraper.id,
      scraper,
      manifest: toStremioManifest(scraper, root)
    }));
}

/**
 * Get a Stremio Addon manifest by provider ID (defaults to 'hdmaster').
 * @param {string} [providerId='hdmaster']
 * @returns {Object|null}
 */
function getStremioManifest(providerId = 'hdmaster') {
  const addons = getAllStremioAddons();
  const found = addons.find(a => a.id === providerId);
  return found ? found.manifest : null;
}

module.exports = {
  loadNuvioManifest,
  mapSupportedTypes,
  toStremioManifest,
  getAllStremioAddons,
  getStremioManifest
};
