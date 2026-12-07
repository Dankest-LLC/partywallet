// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Global setup for the PartyWallet regtest form suite.
//
// Builds (or reuses) the production web build, opens one SSH tunnel, starts the CORS shim
// and the static server, proves each shim listener end to end, then mines one Bitcoin block
// and waits for Counterparty (an idle regtest chain stalls in initial block download).
// Dogecoin and Dogeparty get read-only checks here; the Dogecoin mine runs under the
// Dogeparty lease in the fixture, only for files that use Dogeparty.
// Every pid it starts goes into a state file; on any failure here it stops them itself.
import fs from 'node:fs';
import path from 'node:path';
import { BASE_PORT, PORTS, RPC_USER, RPC_PASSWORD, scratchRoot, sshHost } from './venue.js';
import { assertBlockFree, startServer, startShim, startTunnel, stopPids } from './procs.js';
import { ensureBuild } from './build.js';
import { doge, ensureBtcWallet, mineBtcAndSync } from './chain.js';

const AUTH = `Basic ${Buffer.from(`${RPC_USER}:${RPC_PASSWORD}`).toString('base64')}`;

async function probe(label, url, init, check) {
    let text = '';
    try {
        const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
        text = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (!res.headers.get('access-control-allow-origin')) throw new Error('no CORS header on the reply');
        const json = JSON.parse(text);
        if (!check(json)) throw new Error('unexpected reply');
    } catch (err) {
        throw new Error(`CORS shim check failed for ${label} at ${url}: ${err.message}. Reply: ${text.slice(0, 300)}`);
    }
}

/** Call each shim listener the way the wallet does, so a mis-pointed shim fails here. */
async function probeShim() {
    const origin = { origin: `http://127.0.0.1:${PORTS.web}` };
    await probe('Counterparty API', `http://127.0.0.1:${PORTS.shimCp}/v2/`, { headers: origin },
        (j) => j?.result?.server_ready === true && j.result.network === 'regtest');
    await probe('Dogeparty RPC', `http://127.0.0.1:${PORTS.shimXdp}/rpc/`, {
        method: 'POST', headers: { ...origin, 'content-type': 'application/json', authorization: AUTH },
        body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'get_running_info', params: {} }),
    }, (j) => j?.result?.server_ready === true && j.result.running_regtest === true);
    await probe('Dogecoin node', `http://127.0.0.1:${PORTS.shimDoge}/`, {
        method: 'POST', headers: { ...origin, 'content-type': 'application/json', authorization: AUTH },
        body: JSON.stringify({ jsonrpc: '1.0', id: 'pw', method: 'getblockcount', params: [] }),
    }, (j) => Number.isInteger(j?.result));
}

export default async function globalSetup() {
    sshHost();
    const scratch = scratchRoot();
    const logDir = path.join(scratch, 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const stateFile = path.join(scratch, `run-${BASE_PORT}-${Date.now()}.json`);
    const state = { base: BASE_PORT, pids: [], startedAt: new Date().toISOString() };
    const save = () => fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
    process.env.PW_REGTEST_STATE = stateFile;

    await assertBlockFree();
    const dist = ensureBuild();
    state.dist = dist;
    save();
    try {
        state.pids.push(await startTunnel(logDir));
        save();
        state.pids.push(await startShim(logDir));
        save();
        state.pids.push(await startServer(dist, logDir));
        save();
        await probeShim();
        state.btcWallet = await ensureBtcWallet();
        const btcHeight = await mineBtcAndSync();
        const dogeHeight = await doge('getblockcount');
        state.heights = { btc: btcHeight, doge: dogeHeight };
        save();
        console.log(`[party-regtest] venue ready on port block ${BASE_PORT}: Bitcoin ${btcHeight}, Dogecoin ${dogeHeight}; pids ${state.pids.join(' ')}`);
    } catch (err) {
        const left = await stopPids(state.pids);
        state.stopped = true;
        save();
        throw new Error(`[party-regtest] setup failed, stopped pids ${state.pids.join(' ')}`
            + `${left.length ? ` (still alive: ${left.join(' ')})` : ''}: ${err.message}`);
    }
}
