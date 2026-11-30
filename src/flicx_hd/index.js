const { filterAndDeduplicate } = require('../common/filter.js');
const flicx = require('../common/scrapers/flicx.js');

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const raw = await flicx.getStreams(tmdbId, mediaType, season, episode);
    return filterAndDeduplicate(raw);
  } catch (e) {
    console.error('[Fli.cx HD] Error:', e.message);
    return [];
  }
}

module.exports = { getStreams };
