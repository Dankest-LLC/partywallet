// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Global teardown: stop exactly the pids global setup recorded, and prove they are gone.
import fs from 'node:fs';
import { stopPids } from './procs.js';

export default async function globalTeardown() {
    const file = process.env.PW_REGTEST_STATE;
    if (!file || !fs.existsSync(file)) return;
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (state.stopped) return;
    const left = await stopPids(state.pids ?? []);
    state.stopped = true;
    state.stoppedAt = new Date().toISOString();
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
    if (left.length) throw new Error(`[party-regtest] pids still alive after teardown: ${left.join(' ')}`);
    console.log(`[party-regtest] stopped pids ${state.pids.join(' ')}`);
}
