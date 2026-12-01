#!/usr/bin/env node
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Regenerate the Wear listing snapshot (test/fixtures/party/watch-listing/snapshot-demo.json).
// (The builders import JSX, so generation runs inside vitest, as upstream's watch fixtures do.)
//
// Usage: node tools/party/build-watch-listing-fixture.mjs [--check]

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const check = process.argv.includes('--check');
const result = spawnSync('pnpm', [
    'exec', 'vitest', 'run', '--config', 'test/vitest/unit.config.js',
    'test/unit/party/watch/listingFixture.test.js',
], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, WATCH_FIXTURES_WRITE: check ? '0' : '1' },
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(check ? 'build-watch-listing-fixture: fixture is current.' : 'build-watch-listing-fixture: fixture written.');
console.log('Next: WEAR_RENDER_OUT=<dir> packages/mobile/android/gradlew -p packages/mobile/android'
    + ' :wear:testDebugUnitTest --tests "*RenderListingScreenshotsTest"');
