// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Run the PartyWallet live-balance check against a served production build.
// PW_BASE_URL names the build (default: a local `vite preview` on 4173).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './tests/party',
    timeout: 240_000,
    retries: 0,
    workers: 1,
    reporter: [['list']],
    outputDir: '../../tmp/party-e2e/results',
    use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.PW_BASE_URL || 'http://127.0.0.1:4173',
        // PW_HOST_RULES maps a host before its DNS exists, e.g. "MAP preview.partywallet.io 15.235.65.141".
        launchOptions: process.env.PW_HOST_RULES ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RULES}`] } : {},
        screenshot: 'only-on-failure',
        trace: 'off',
    },
});
