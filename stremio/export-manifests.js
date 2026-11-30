#!/usr/bin/env node

/**
 * Exports static Stremio Addon manifest JSON files into stremio/manifests/
 * converted from the root Nuvio manifest.json.
 */

const fs = require('fs');
const path = require('path');
const { getAllStremioAddons } = require('./manifests.js');

const OUT_DIR = path.join(__dirname, 'manifests');

function main() {
  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  const addons = getAllStremioAddons();
  const collection = [];

  for (const { id, manifest } of addons) {
    const filePath = path.join(OUT_DIR, `${id}.manifest.json`);
    fs.writeFileSync(filePath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    if (id === 'hdmaster') {
      fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    }

    collection.push({
      id,
      manifestPath: id === 'hdmaster' ? '/manifest.json' : `/${id}/manifest.json`,
      manifest
    });
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'addons.json'),
    JSON.stringify({ addons: collection }, null, 2) + '\n',
    'utf8'
  );

  console.log(`✅ Exported ${addons.length} Stremio addon JSON manifest(s) to stremio/manifests/`);
}

main();
