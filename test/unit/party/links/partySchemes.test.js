// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import {
    PARTY_ALWAYS_CLAIMED,
    PARTY_APP_SCHEME,
    PARTY_PAYMENT_SCHEMES,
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
});
