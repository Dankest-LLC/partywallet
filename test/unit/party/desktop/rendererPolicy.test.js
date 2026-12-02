// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { partyViewOrHome } from '../../../../packages/party/src/visibility/index.js';
import appSource from '../../../../packages/desktop/renderer/App.jsx?raw';

describe('PartyWallet desktop renderer policy', () => {
    it('routes desktop navigation through the shared fail-closed history', () => {
        expect(appSource).toContain('const nav = useNavHistory({');
        expect(appSource).toContain('const setUnlockedView = nav.navigate;');
        expect(partyViewOrHome('send')).toBe('send');
        expect(partyViewOrHome('sign-psbt')).toBe('sign-psbt');
        expect(partyViewOrHome('watch-address')).toBe('watch-address');
    });

    it('uses the shared bundled registry without Litecoin', () => {
        expect(appSource).toContain('const APP_CHAIN_REGISTRY = registryLib.defaultRegistry();');
        const chainIds = defaultRegistry().supportedChains().map(({ id }) => id);
        expect(chainIds.some((id) => id.startsWith('litecoin-'))).toBe(false);
        expect(chainIds).toContain('bitcoin-mainnet');
        expect(chainIds).toContain('dogecoin-mainnet');
    });
});
