// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { directivesFor } from '../../../../packages/web/src/csp.js';

describe('PartyWallet custom server CSP', () => {
    it('admits custom HTTPS and loopback HTTP servers without fixed XChain origins', () => {
        const sources = directivesFor()['connect-src'];
        expect(sources).toEqual(expect.arrayContaining([
            'https:',
            'http://localhost:*',
            'http://127.0.0.1:*',
        ]));
        expect(sources.some((source) => source.includes('xchain.io'))).toBe(false);
    });
});
