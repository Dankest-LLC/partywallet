// @vitest-environment node
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Guard the extension worker against bare SDK imports Chrome cannot resolve.
// (A bare `bitcoinjs-lib/src/cjs/*.cjs` import left the worker without listeners.)

import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import config from '../../../../packages/extension/vite.config.js';

const extensionRequire = createRequire(new URL('../../../../packages/extension/package.json', import.meta.url));
const sdkRequire = createRequire(extensionRequire.resolve('xchain-sdk/package.json'));
const INTERNALS = sdkRequire.resolve('xchain-sdk/src/utils/bitcoinjs_compat/internals.js');

/** List the bitcoinjs-lib ids the SDK's browser branch requires (the Node branch uses module.require). */
function browserBranchIds(source) {
    const ids = [];
    for (const match of source.matchAll(/(module\.)?require\('(bitcoinjs-lib\/[^']+)'\)/g)) {
        if (!match[1]) ids.push(match[2]);
    }
    return ids;
}

/** Report whether bitcoinjs-lib's exports map resolves the id as written. */
function exportsResolve(id) {
    try {
        sdkRequire.resolve(id);
        return true;
    } catch {
        return false;
    }
}

describe('PartyWallet extension worker bundle', () => {
    it('finds the SDK browser-branch bitcoinjs-lib ids', () => {
        const ids = browserBranchIds(fs.readFileSync(INTERNALS, 'utf8'));
        expect(ids).toEqual(expect.arrayContaining([
            'bitcoinjs-lib/src/cjs/bufferutils.cjs',
            'bitcoinjs-lib/src/cjs/types.cjs',
        ]));
    });

    it('aliases every browser-branch id the exports map cannot resolve to a CommonJS file', () => {
        const alias = config.resolve.alias;
        const unresolved = browserBranchIds(fs.readFileSync(INTERNALS, 'utf8')).filter((id) => !exportsResolve(id));
        expect(unresolved.length).toBeGreaterThan(0);
        for (const id of unresolved) {
            expect(alias[id], `extension vite alias for ${id}`).toBeTypeOf('string');
            expect(fs.existsSync(alias[id]), `${id} -> ${alias[id]}`).toBe(true);
            expect(alias[id]).toMatch(/\/bitcoinjs-lib\/src\/cjs\/[a-z]+\.cjs$/);
        }
    });
});
