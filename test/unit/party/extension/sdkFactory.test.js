// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { resolveSdkFactory } from '../../../../packages/extension/src/background/sdkFactory.js';

class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

describe('PartyWallet extension SDK factory', () => {
    it('routes the background real SDK through the PartyWallet protocol factory', async () => {
        const resolved = await resolveSdkFactory({
            devMockFactory: vi.fn(),
            XChainSDK: LocalXChainSDK,
        });
        const unsupported = resolved.factory({ network: 'litecoin-mainnet' });

        expect(resolved.source).toBe('real');
        await expect(unsupported.getBalances('litecoin-address')).rejects.toMatchObject({
            name: 'PartyUnsupportedError',
            code: 'PARTY_UNSUPPORTED',
            network: 'litecoin-mainnet',
        });
    });
});
