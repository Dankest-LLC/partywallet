// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { registry as registryLib } from '@xchain-wallet/core';
import { isPartyUriIntentVisible } from '../../../../packages/core/src/uri/xchainUri.js';
import { isVisibleDeepLink } from '../../../../packages/web/src/deeplinks/nativeDeepLinks.js';
import { claimedDeepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import { partyViewOrHome } from '../../../../packages/party/src/visibility/index.js';
import {
    filterChainsForUser,
    isChainVisibleToUser,
} from '../../../../packages/core/src/registry/visibility.js';

const registry = registryLib.defaultRegistry();
const BITCOIN_ADDRESS = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const DOGECOIN_ADDRESS = 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L';

describe('PartyWallet URI visibility', () => {
    it('permits Send and Receive intents while refusing hidden transaction intents', () => {
        for (const kind of ['send', 'receive']) {
            expect(isPartyUriIntentVisible({ kind }), kind).toBe(true);
        }
        for (const kind of ['execute', 'request', 'unknown']) {
            expect(isPartyUriIntentVisible({ kind }), kind).toBe(false);
        }
    });

    it('permits Send deep links and refuses hidden native deep-link destinations', () => {
        expect(isVisibleDeepLink('partywallet:BTC/receive')).toBe(true);
        expect(isVisibleDeepLink('partywallet:BTC/send')).toBe(true);
        expect(isVisibleDeepLink('partywallet:BTC/execute?contract=1')).toBe(false);
        expect(isVisibleDeepLink(`freewallet:${BITCOIN_ADDRESS}?amount=1`)).toBe(true);
        expect(isVisibleDeepLink(`dogewallet:${DOGECOIN_ADDRESS}?amount=2`)).toBe(true);
        expect(isVisibleDeepLink('xchain:BTC/send')).toBe(false);
        expect(isVisibleDeepLink(`bitcoin:${BITCOIN_ADDRESS}?amount=1`)).toBe(true);
        expect(isVisibleDeepLink(`dogecoin:${DOGECOIN_ADDRESS}?amount=2`)).toBe(true);
        const receive = encodeURIComponent('xchain:BTC/receive');
        const send = encodeURIComponent('xchain:BTC/send');
        expect(isVisibleDeepLink(`https://partywallet.io/wallet/link/?uri=${receive}`)).toBe(true);
        expect(isVisibleDeepLink(`https://partywallet.io/wallet/link/?uri=${send}`)).toBe(true);
    });

    it('keeps Send and Receive deep-link routes visible while falling back hidden routes', () => {
        const sendRoute = claimedDeepLinkRoute('xchain:BTC/send');
        const receiveRoute = claimedDeepLinkRoute('xchain:BTC/receive');
        const executeRoute = claimedDeepLinkRoute('xchain:BTC/execute?contract=1', registry);
        expect(partyViewOrHome(sendRoute?.view)).toBe('send');
        expect(partyViewOrHome(receiveRoute?.view)).toBe('receive');
        expect(executeRoute?.view).toBe('contract-execute');
        expect(partyViewOrHome(executeRoute?.view)).toBe('home');
    });

    it('opens Bitcoin and Dogecoin payment URIs in Send with address and amount filled', () => {
        expect(claimedDeepLinkRoute(
            `bitcoin:${BITCOIN_ADDRESS}?amount=1.25`,
            registry,
        )).toMatchObject({
            view: 'send',
            sendPrefill: {
                address: BITCOIN_ADDRESS,
                amount: '1.25',
                tick: 'BTC',
                chainId: 'bitcoin-mainnet',
            },
        });
        expect(claimedDeepLinkRoute(
            `dogecoin:${DOGECOIN_ADDRESS}?amount=2.5`,
            registry,
        )).toMatchObject({
            view: 'send',
            sendPrefill: {
                address: DOGECOIN_ADDRESS,
                amount: '2.5',
                tick: 'DOGE',
                chainId: 'dogecoin-mainnet',
            },
        });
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
