// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { isPartyUriIntentVisible } from '../../../../packages/core/src/uri/xchainUri.js';
import { isVisibleDeepLink } from '../../../../packages/web/src/deeplinks/nativeDeepLinks.js';
import { claimedDeepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import { partyViewOrHome } from '../../../../packages/party/src/visibility/index.js';
import {
    filterChainsForUser,
    isChainVisibleToUser,
} from '../../../../packages/core/src/registry/visibility.js';

describe('PartyWallet URI visibility', () => {
    it('permits Receive intents and refuses transaction intents', () => {
        expect(isPartyUriIntentVisible({ kind: 'receive' })).toBe(true);
        for (const kind of ['send', 'execute', 'request', 'unknown']) {
            expect(isPartyUriIntentVisible({ kind }), kind).toBe(false);
        }
    });

    it('refuses hidden native deep-link destinations', () => {
        expect(isVisibleDeepLink('xchain:BTC/receive')).toBe(true);
        expect(isVisibleDeepLink('xchain:BTC/send')).toBe(false);
        expect(isVisibleDeepLink('xchain:BTC/execute?contract=1')).toBe(false);
        expect(isVisibleDeepLink('bitcoin:bc1qrecipient?amount=1')).toBe(false);
        const receive = encodeURIComponent('xchain:BTC/receive');
        const send = encodeURIComponent('xchain:BTC/send');
        expect(isVisibleDeepLink(`https://xchain.io/wallet/link/?uri=${receive}`)).toBe(true);
        expect(isVisibleDeepLink(`https://xchain.io/wallet/link/?uri=${send}`)).toBe(false);
    });

    it('sends shared desktop and web deep-link routes through the Home fallback', () => {
        const hiddenRoute = claimedDeepLinkRoute('xchain:BTC/send');
        const visibleRoute = claimedDeepLinkRoute('xchain:BTC/receive');
        expect(hiddenRoute?.view).toBe('send');
        expect(partyViewOrHome(hiddenRoute?.view)).toBe('home');
        expect(visibleRoute?.view).toBe('receive');
        expect(partyViewOrHome(visibleRoute?.view)).toBe('receive');
    });
});

describe('PartyWallet chain visibility', () => {
    const descriptors = [
        { id: 'bitcoin-mainnet', coin: 'bitcoin', networkKind: 'mainnet' },
        { id: 'litecoin-mainnet', coin: 'litecoin', networkKind: 'mainnet' },
        { id: 'litecoin-regtest', coin: 'litecoin', networkKind: 'regtest' },
        { id: 'dogecoin-mainnet', coin: 'dogecoin', networkKind: 'mainnet' },
        { id: 'dogecoin-regtest', coin: 'dogecoin', networkKind: 'regtest' },
    ];

    it('filters every Litecoin descriptor in normal and Developer Mode', () => {
        expect(filterChainsForUser(descriptors, { developerMode: false }).map((d) => d.id))
            .toEqual(['bitcoin-mainnet', 'dogecoin-mainnet']);
        expect(filterChainsForUser(descriptors, { developerMode: true }).map((d) => d.id))
            .toEqual(['bitcoin-mainnet', 'dogecoin-mainnet', 'dogecoin-regtest']);
    });

    it('applies the same rule to a single descriptor', () => {
        const litecoin = descriptors[1];
        expect(isChainVisibleToUser(litecoin, { developerMode: false })).toBe(false);
        expect(isChainVisibleToUser(litecoin, { developerMode: true })).toBe(false);
        expect(isChainVisibleToUser(descriptors[0], { developerMode: true })).toBe(true);
    });
});
