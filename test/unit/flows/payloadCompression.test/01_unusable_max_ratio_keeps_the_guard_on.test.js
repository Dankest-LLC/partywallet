// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import {
    inflateDeflateRaw,
} from '../../../../packages/core/src/flows/payloadCompression.js';

const bomb = zlib.deflateRawSync(Buffer.alloc(512 * 1024, 0));
const ordinary = zlib.deflateRawSync(Buffer.from('ordinary payload '.repeat(100)));

describe('wallet payload inflation unusable maxRatio', () => {
    for (const [name, value] of [
        ['NaN', NaN],
        ['Infinity', Infinity],
        ['a non-numeric string', 'abc'],
        ['an object', {}],
    ]) {
        it(`keeps the streamed ratio guard on for ${name}`, async () => {
            const result = await inflateDeflateRaw(bomb, { maxRatio: value });
            expect(result.inflated).toBe(false);
            expect(result.storedForm).toBe(true);
            expect(result.error).toBe('RATIO_GUARD_TRIPPED');
            expect(Buffer.from(result.bytes).equals(bomb)).toBe(true);
        });
    }

    it('preserves a zero ratio as a strict caller limit', async () => {
        const defaultResult = await inflateDeflateRaw(ordinary);
        expect(defaultResult.inflated).toBe(true);

        const result = await inflateDeflateRaw(ordinary, { maxRatio: 0 });
        expect(result.inflated).toBe(false);
        expect(result.error).toBe('RATIO_GUARD_TRIPPED');
    });
});
