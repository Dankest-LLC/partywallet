// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Static server with SPA fallback for a production dist folder.
//
// Usage: node static-server.js <distDir> <port>  (binds 127.0.0.1)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(process.argv[2] || '');
const PORT = Number(process.argv[3]);
if (!fs.existsSync(path.join(ROOT, 'index.html')) || !PORT) {
    console.error('usage: static-server.js <distDir with index.html> <port>');
    process.exit(2);
}
const TYPES = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
    '.woff2': 'font/woff2', '.txt': 'text/plain', '.ico': 'image/x-icon', '.map': 'application/json',
};

http.createServer((req, res) => {
    let file;
    try {
        file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    } catch {
        file = ROOT;
    }
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(ROOT, 'index.html');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} on ${PORT}`));
