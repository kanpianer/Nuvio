const { filterAndDeduplicate } = require('../common/filter.js');
const chirmyram = require('../common/scrapers/chirmyram.js');

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const raw = await chirmyram.getStreams(tmdbId, mediaType, season, episode);
    return filterAndDeduplicate(raw);
  } catch (e) {
    console.error('[ChirmyRam HD] Error:', e.message);
    return [];
  }
}

module.exports = { getStreams };
