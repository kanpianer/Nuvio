const { filterAndDeduplicate } = require('../common/filter.js');
const lemovie = require('../common/scrapers/lemovie.js');

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const raw = await lemovie.getStreams(tmdbId, mediaType, season, episode);
    return filterAndDeduplicate(raw);
  } catch (e) {
    console.error('[LeMovie HD] Error:', e.message);
    return [];
  }
}

module.exports = { getStreams };
