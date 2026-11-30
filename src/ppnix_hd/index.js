const { filterAndDeduplicate } = require('../common/filter.js');
const ppnix = require('../common/scrapers/ppnix.js');

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const raw = await ppnix.getStreams(tmdbId, mediaType, season, episode);
    return filterAndDeduplicate(raw);
  } catch (e) {
    console.error('[PPnix HD] Error:', e.message);
    return [];
  }
}

module.exports = { getStreams };
