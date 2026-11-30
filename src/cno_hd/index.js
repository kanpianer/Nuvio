const { filterAndDeduplicate } = require('../common/filter.js');
const cno = require('../common/scrapers/cno.js');

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const raw = await cno.getStreams(tmdbId, mediaType, season, episode);
    return filterAndDeduplicate(raw);
  } catch (e) {
    console.error('[CNO HD] Error:', e.message);
    return [];
  }
}

module.exports = { getStreams };
