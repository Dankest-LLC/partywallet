// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Port block, remote ports and scratch paths for the PartyWallet regtest form suite.
//
// Every port the run opens comes from one block starting at PW_REGTEST_PORT_BASE
// (default 46000), so two runs on one machine stay apart by giving each its own base.
import os from 'node:os';
import path from 'node:path';

export const BASE_PORT = Number(process.env.PW_REGTEST_PORT_BASE) || 46000;

// Remote services, each bound to 127.0.0.1 on the venue host.
// A second Dogeparty stack on the venue is reached by overriding its two remote ports.
export const REMOTE = Object.freeze({
    btcRpc: 18443,
    cpApi: 24000,
    dogeRpc: Number(process.env.PW_REGTEST_REMOTE_DOGE_PORT) || 28335,
    xdpRpc: Number(process.env.PW_REGTEST_REMOTE_XDP_PORT) || 24005,
});

// Local ports, as offsets inside the block.
export const PORTS = Object.freeze({
    web: BASE_PORT,
    btcRpc: BASE_PORT + 1,
    cpApi: BASE_PORT + 2,
    dogeRpc: BASE_PORT + 3,
    xdpRpc: BASE_PORT + 4,
    shimCp: BASE_PORT + 5,
    shimXdp: BASE_PORT + 6,
    shimDoge: BASE_PORT + 7,
});

// The regtest endpoints the wallet uses before its Servers rows are saved.
export const WALLET_DEFAULT_ORIGINS = Object.freeze([
    'http://127.0.0.1:24000',
    'http://127.0.0.1:24005',
    'http://127.0.0.1:28335',
]);

// Servers rows the fixture saves in the wallet; the shim adds the CORS headers.
export const SERVER_ROWS = Object.freeze({
    counterparty: `http://localhost:${PORTS.shimCp}`,
    dogeparty: `http://localhost:${PORTS.shimXdp}/rpc/`,
    dogecoinNode: `http://localhost:${PORTS.shimDoge}`,
});

export const RPC_USER = process.env.PW_REGTEST_RPC_USER || 'rpc';
export const RPC_PASSWORD = process.env.PW_REGTEST_RPC_PASSWORD || 'rpc';
export const BTC_WALLET = process.env.PW_REGTEST_BTC_WALLET || 'partywallet-regtest';

// Funded addresses held by the venue's node wallets.
export const FUNDED_BTC = process.env.PW_REGTEST_FUNDED_BTC || 'bcrt1qyhegr2t8pfgnzpgkqj24wlts4va7zewzkz96cp';
export const FUNDED_DOGE = process.env.PW_REGTEST_FUNDED_DOGE || 'mtK9PUFnFj1xd1mFx3cZ9rB5JNru1UWH5S';
// Dogeparty regtest burn address (XDP is minted by burning DOGE here).
export const DOGE_BURN = 'mq8UgbzHUd3DL6gnv8JKziRPhxT5UsoASR';

/** The run's scratch directory (state file, logs, build cache). */
export function scratchRoot() {
    return process.env.PW_REGTEST_SCRATCH || path.join(os.tmpdir(), 'party-regtest');
}

/** The state file global setup writes and teardown reads, one per port block. */
export function stateFile() {
    return path.join(scratchRoot(), `run-${BASE_PORT}.json`);
}

/** The SSH host of the venue; required, never defaulted. */
export function sshHost() {
    const host = process.env.PW_REGTEST_SSH_HOST?.trim();
    if (!host) {
        throw new Error('PW_REGTEST_SSH_HOST is not set: name the regtest venue host the tunnel should reach.');
    }
    return host;
}
