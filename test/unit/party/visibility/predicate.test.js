// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import {
    PARTY_VISIBLE_VIEW_IDS,
    isPartyViewVisible,
    partyViewOrHome,
} from '../../../../packages/party/src/visibility/index.js';
import { ROUTE_REGISTRY } from '../../../../packages/core/src/shared/routeRegistry.js';

const REGISTERED_VISIBLE_IDS = [
    'home',
    'history',
    'action-detail',
    'alerts',
    'token-detail',
    'addresses',
    'view-private-key',
    'address-preferences',
    'wallet-picker',
    'account-picker',
    'account-details',
    'wallet-details',
    'wallet-rename',
    'account-rename',
    'add-account',
    'add-wallet',
    'migrate-bip39',
    'receive',
    'send',
    'send-picker',
    'actions',
    'wizard',
    'description',
    'transfer',
    'mint',
    'reset-supply',
    'fair-mint',
    'destroy',
    'broadcast',
    'sweep',
    'lock',
    'dividend',
    'dispenser',
    'dispensers-list',
    'dispenser-detail',
    'dispenser-explorer',
    'create-order',
    'my-orders',
    'coinpay',
    'obligations',
    'advanced',
    'sign-message',
    'verify-signature',
    'sign-psbt',
    'market',
    'market-trade',
    'markets',
    'markets-picker',
    'order-detail',
    'cancel-order',
    'settings',
];

describe('PartyWallet view allowlist', () => {
    it('allows only the reviewed registry views', () => {
        const visible = Object.keys(ROUTE_REGISTRY).filter(isPartyViewVisible);
        expect([...visible].sort()).toEqual([...REGISTERED_VISIBLE_IDS].sort());
        for (const id of Object.keys(ROUTE_REGISTRY)) {
            expect(isPartyViewVisible(id), id).toBe(REGISTERED_VISIBLE_IDS.includes(id));
        }
    });

    it('keeps shell-only wallet administration views explicit', () => {
        for (const id of ['wallet-backup', 'wallet-remove', 'wallet-phrase']) {
            expect(PARTY_VISIBLE_VIEW_IDS).toContain(id);
            expect(ROUTE_REGISTRY[id]).toBeUndefined();
        }
    });

    it('shows reviewed action screens while hiding unreviewed and unknown future ids', () => {
        for (const id of [
            'edit-order',
            'create-swap',
            'contract-execute',
            'future-view',
        ]) {
            expect(isPartyViewVisible(id), id).toBe(false);
            expect(partyViewOrHome(id), id).toBe('home');
        }
        for (const id of [
            'send',
            'send-picker',
            'receive',
            'actions',
            'wizard',
            'mint',
            'destroy',
            'broadcast',
            'sweep',
            'description',
            'transfer',
            'reset-supply',
            'fair-mint',
            'sign-message',
            'verify-signature',
            'sign-psbt',
            'markets',
            'markets-picker',
            'market-trade',
        ]) {
            expect(isPartyViewVisible(id), id).toBe(true);
            expect(partyViewOrHome(id), id).toBe(id);
        }
    });

    it('has no duplicate allowlist entries', () => {
        expect(new Set(PARTY_VISIBLE_VIEW_IDS).size).toBe(PARTY_VISIBLE_VIEW_IDS.length);
    });
});
