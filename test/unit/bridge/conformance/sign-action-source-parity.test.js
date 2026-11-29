// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { describe, expect, it } from 'vitest';
import { MockXChainProvider } from '../../../../packages/test-dapp/src/mock-provider.ts';

const CHAIN_ID = 'bitcoin-regtest';

describe('reference provider signAction source parity', () => {
    it('refuses a generic action without top-level from', async () => {
        const provider = new MockXChainProvider({ supportedActions: ['ISSUE'] });
        await provider.connect({ requestedChains: [CHAIN_ID] });

        const result = await provider.signAction({
            chainId: CHAIN_ID,
            action: 'ISSUE',
            params: { TICK: 'NEW' },
        });

        expect(result).toMatchObject({ ok: false, error: 'INVALID_PARAMS' });
        expect(result.message).toContain('top-level "from"');
    });

    it('keeps params.fromAddress valid for SEND', async () => {
        const provider = new MockXChainProvider();
        await provider.connect({ requestedChains: [CHAIN_ID] });

        const result = await provider.signAction({
            chainId: CHAIN_ID,
            action: 'SEND',
            params: { fromAddress: 'bcrt1qsource' },
        });

        expect(result).toMatchObject({ ok: true, chainId: CHAIN_ID });
    });
});
