#!/usr/bin/env node

/**
 * Standalone Stremio Addon HTTP Server
 * Usage: PORT=7000 node stremio/server.js
 */

const http = require('http');
const handleRequest = require('./handler.js');

const PORT = parseInt(process.env.PORT, 10) || 7000;
const HOST = process.env.HOST || '0.0.0.0';

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === '0.0.0.0' ? '127.0.0.1' : HOST;
  console.log(`\n🚀 Nuvio Stremio Addon server listening on http://${displayHost}:${PORT}`);
  console.log(`📦 Default Manifest (HD Master): http://${displayHost}:${PORT}/manifest.json`);
  console.log(`📋 All Addons Index JSON:        http://${displayHost}:${PORT}/addons.json\n`);
});
