// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { SERVER_ROWS } from './venue.js';

const dogepartyEndpoint = new URL(SERVER_ROWS.dogeparty);

/** Named console errors the regtest harness tolerates and counts on each test. */
export const TOLERATED = Object.freeze([{
    id: 'PW-PENDING-404',
    description: 'after a Counterparty broadcast the wallet polls /v2/transactions/<txid>, which 404s until the block is mined, and each 404 logs a console error',
    match(c, log) {
        if (!/^Failed to load resource: the server responded with a status of 404\b/.test(c.text)) return false;
        let u;
        try { u = new URL(c.url); } catch { return false; }
        const m = /^\/v2\/transactions\/([0-9a-f]{64})$/.exec(u.pathname);
        return u.origin === new URL(SERVER_ROWS.counterparty).origin && !!m && log.broadcasts.some((b) => b.txid === m[1]);
    },
}, {
    id: 'PW-072',
    description: 'Dogeparty can return a gateway error while its server restarts',
    match(c) {
        if (!/^Failed to load resource: the server responded with a status of (?:502|503|504)\b/.test(c.text)) return false;
        let u;
        try { u = new URL(c.url); } catch { return false; }
        return u.origin === dogepartyEndpoint.origin && u.pathname === dogepartyEndpoint.pathname;
    },
}]);
