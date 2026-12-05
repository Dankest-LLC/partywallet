// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import {
    PARTY_ALWAYS_CLAIMED,
    PARTY_APP_SCHEME,
    PARTY_PAYMENT_SCHEMES,
    PARTY_WALLET_LINK_ORIGIN,
    PARTY_WALLET_LINK_PATH,
    PARTY_WEB_LINK_ORIGIN,
    PARTY_WEB_LINK_PATH,
} from '../../../../packages/party/src/links/partySchemes.js';

describe('PartyWallet link schemes', () => {
    it('exposes the exact frozen scheme lists', () => {
        expect(PARTY_APP_SCHEME).toBe('partywallet');
        expect(PARTY_ALWAYS_CLAIMED).toEqual([
            'partywallet',
            'counterparty',
            'dogeparty',
            'freewallet',
            'dogewallet',
        ]);
        expect(PARTY_PAYMENT_SCHEMES).toEqual(['bitcoin', 'dogecoin']);
        expect(Object.isFrozen(PARTY_ALWAYS_CLAIMED)).toBe(true);
        expect(Object.isFrozen(PARTY_PAYMENT_SCHEMES)).toBe(true);
    });

    it('exposes the exact immutable web-link contract', () => {
        expect(PARTY_WEB_LINK_ORIGIN).toBe('https://partywallet.io');
        expect(PARTY_WEB_LINK_PATH).toBe('/wallet/link/');
        expect(PARTY_WALLET_LINK_ORIGIN).toBe('https://wallet.partywallet.io');
        expect(PARTY_WALLET_LINK_PATH).toBe('/link/');
        expect(Object.isFrozen(PARTY_WEB_LINK_ORIGIN)).toBe(true);
        expect(Object.isFrozen(PARTY_WEB_LINK_PATH)).toBe(true);
        expect(Object.isFrozen(PARTY_WALLET_LINK_ORIGIN)).toBe(true);
        expect(Object.isFrozen(PARTY_WALLET_LINK_PATH)).toBe(true);
    });
});
