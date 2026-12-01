// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import { counterpartyDescriptor } from '../../../../packages/protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../../packages/protocol-dogeparty/src/descriptor.ts';
import { createPartyActionIntrospection } from '../../../../packages/party/src/sdk/actionIntrospection.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

class LocalSdk {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

describe('PartyWallet action introspection', () => {
    it('lists only routed actions supported by each protocol', () => {
        const counterparty = createPartyActionIntrospection(counterpartyDescriptor);
        const dogeparty = createPartyActionIntrospection(dogepartyDescriptor);

        expect(counterparty.getActions()).toEqual(expect.arrayContaining([
            'SEND', 'ISSUE', 'MINT', 'DESTROY', 'BROADCAST', 'DIVIDEND', 'SWEEP',
            'ORDER', 'DISPENSER', 'COINPAY', 'FAIRMINTER', 'FAIRMINT', 'ATTACH',
            'DETACH', 'MOVETOUTXO',
        ]));
        expect(counterparty.getActions()).not.toEqual(expect.arrayContaining([
            'BET', 'BURN', 'MPMA', 'POOLDEPOSIT',
        ]));
        expect(dogeparty.getActions()).toEqual(expect.arrayContaining([
            'SEND', 'ISSUE', 'MINT', 'DESTROY', 'BROADCAST', 'DIVIDEND', 'SWEEP',
            'ORDER', 'DISPENSER', 'COINPAY',
        ]));
        expect(dogeparty.getActions()).not.toEqual(expect.arrayContaining([
            'FAIRMINTER', 'FAIRMINT', 'ATTACH', 'DETACH', 'MOVETOUTXO',
        ]));
    });

    it('reports the versions and exact fields accepted by the PartyWallet mapper', () => {
        const actions = createPartyActionIntrospection(counterpartyDescriptor);

        expect(actions.getActionFormats('attach')).toEqual({
            0: 'VERSION|TICK|AMOUNT|UTXO_VALUE|DESTINATION_VOUT',
        });
        expect(actions.getActionFields('ORDER', 1)).toEqual([
            'VERSION', 'ORDER_ACTION_INDEX', 'OFFER_HASH',
        ]);
        expect(actions.getActionFields('ISSUE')).toEqual(expect.arrayContaining([
            'VERSION', 'TICK', 'MAX_SUPPLY', 'MINT_SUPPLY', 'LOCK_MINT_SUPPLY',
        ]));
        expect(actions.getActionFormats('BET')).toBeNull();
        expect(actions.getActionFields('BET')).toEqual([]);
    });

    it('refuses unsupported versions, fields, and mapping-specific values', () => {
        const actions = createPartyActionIntrospection(counterpartyDescriptor);
        const outpoint = `${'ab'.repeat(32)}:2`;

        expect(actions.validateAction('ATTACH', {
            VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1.25', UTXO_VALUE: '1000',
        })).toEqual({ valid: true, errors: [] });
        expect(actions.validateAction('ORDER', {
            VERSION: '1', OFFER_HASH: 'cd'.repeat(32),
        })).toEqual({ valid: true, errors: [] });
        expect(actions.validateAction('DETACH', {
            VERSION: '0', UTXO: outpoint, SURPRISE: 'yes',
        })).toMatchObject({ valid: false, errors: [{ field: 'SURPRISE' }] });
        expect(actions.validateAction('DETACH', {
            VERSION: '0', UTXO: 'not-an-outpoint',
        })).toMatchObject({ valid: false, errors: [{ field: 'UTXO' }] });
        expect(actions.validateAction('SWEEP', {
            VERSION: '0', DESTINATION: 'bc1qfixture', ORDERS: '1',
        }).valid).toBe(false);
        expect(actions.validateAction('ISSUE', {
            VERSION: '0', TICK: 'PWFIXTURE', MAX_SUPPLY: '10', MINT_SUPPLY: '5',
        }).valid).toBe(false);
        expect(actions.validateAction('FAIRMINTER', {
            VERSION: '1', TICK: 'PWFIXTURE',
        })).toMatchObject({ valid: false, errors: [{ field: 'VERSION' }] });
    });

    it('wires the introspection methods onto the PartyWallet SDK object', () => {
        const sdk = createPartySdkFactory(LocalSdk)({ network: 'bitcoin-mainnet' });

        expect(sdk.getActions()).toContain('FAIRMINTER');
        expect(sdk.getActionFields('MOVETOUTXO', 0)).toEqual([
            'VERSION', 'UTXO', 'DESTINATION', 'UTXO_VALUE',
        ]);
        expect(sdk.validateAction('BURN', { VERSION: '0' }).valid).toBe(false);
    });
});
