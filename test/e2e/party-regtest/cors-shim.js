// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// CORS-only shim: answer preflight and add CORS headers; path and bodies pass through untouched.
//
// Usage: node cors-shim.js <listen>:<target>[,<listen>:<target>...]  (all on 127.0.0.1)
import http from 'node:http';

const pairs = String(process.argv[2] || '').split(',').filter(Boolean).map((p) => p.split(':').map(Number));
if (!pairs.length || pairs.some(([a, b]) => !a || !b)) {
    console.error('usage: cors-shim.js <listen>:<target>[,...]');
    process.exit(2);
}

for (const [listen, target] of pairs) {
    http.createServer((req, res) => {
        const cors = {
            'access-control-allow-origin': req.headers.origin || '*',
            'access-control-allow-headers': req.headers['access-control-request-headers'] || 'authorization, content-type',
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-credentials': 'true',
            'access-control-expose-headers': '*',
            'access-control-max-age': '600',
        };
        console.log(`${new Date().toISOString()} ${listen} ${req.method} ${req.url}`);
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        const headers = { ...req.headers, host: `127.0.0.1:${target}` };
        const up = http.request({ host: '127.0.0.1', port: target, path: req.url, method: req.method, headers }, (r) => {
            res.writeHead(r.statusCode, { ...r.headers, ...cors });
            r.pipe(res);
        });
        up.on('error', (e) => {
            console.log(`${new Date().toISOString()} ${listen} upstream ${target} error ${e.message}`);
            res.writeHead(502, { ...cors, 'content-type': 'text/plain' });
            res.end(`cors-shim: upstream 127.0.0.1:${target} failed: ${e.message}`);
        });
        req.pipe(up);
    }).listen(listen, '127.0.0.1', () => console.log(`shim ${listen} -> ${target}`));
}
