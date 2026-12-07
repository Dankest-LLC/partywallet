// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// PartyWallet regtest form suite: real web UI of a production build against the
// Counterparty and Dogeparty regtest venue, reached over one SSH tunnel.
//
// Run: PW_REGTEST_SSH_HOST=<venue host> pnpm exec playwright test --config test/e2e/playwright.party-regtest.config.js
// Optional: PW_REGTEST_PORT_BASE (default 46000) moves the whole local port block;
// PW_REGTEST_SCRATCH (default <os tmpdir>/party-regtest) holds logs, state and the build.
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { BASE_PORT, PORTS, scratchRoot } from './party-regtest/venue.js';

// One id per run, fixed in the runner so every worker writes under the same folder.
process.env.PW_REGTEST_RUN_ID ||= String(Date.now());

export default defineConfig({
    testDir: './tests/party-regtest',
    testMatch: '**/*.regtest.spec.js',
    outputDir: path.join(scratchRoot(), 'results', `${BASE_PORT}-${process.env.PW_REGTEST_RUN_ID}`),
    globalSetup: './party-regtest/global-setup.js',
    globalTeardown: './party-regtest/global-teardown.js',
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    // Dogeparty's server has crashed on "database is locked": one worker keeps its traffic serial.
    workers: 1,
    // The first test of a file also funds a key and onboards a wallet; chain waits ride on it.
    timeout: 1_200_000,
    expect: { timeout: 30_000 },
    reporter: 'list',
    use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://127.0.0.1:${PORTS.web}`,
        actionTimeout: 60_000,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
});
