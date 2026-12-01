// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Map the SDK's browser-branch bitcoinjs-lib ids onto the CommonJS files they name.
// (bitcoinjs-lib 7's `./src/*` export doubles `src/cjs/x.cjs`, so Rollup left a bare
// import that Chrome refuses, and the extension worker never registered a listener.)

import { createRequire } from 'node:module';

const SDK_BITCOINJS_INTERNALS = ['bufferutils', 'types'];

/**
 * Build the Vite alias entries for the SDK's bitcoinjs-lib internals.
 * @param {string} sdkPackageJson absolute path of xchain-sdk's package.json
 * @returns {Record<string, string>} bare id to absolute CommonJS file
 */
export function sdkBitcoinjsAliases(sdkPackageJson) {
    const sdkRequire = createRequire(sdkPackageJson);
    return Object.fromEntries(SDK_BITCOINJS_INTERNALS.map((name) => [
        `bitcoinjs-lib/src/cjs/${name}.cjs`,
        sdkRequire.resolve(`bitcoinjs-lib/src/${name}`),
    ]));
}
