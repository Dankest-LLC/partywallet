// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import {
    PARTY_FIELD_KEYS_BY_VIEW,
    PARTY_FIELD_PROTOCOLS,
    PARTY_ORDER_EXPIRATION_BY_PROTOCOL,
    partyFieldShown,
    partyOrderExpirationForChain,
    protocolForChain,
} from '../../../../packages/party/src/fields/protocolFields.js';

const BOTH = ['counterparty', 'dogeparty'];
const COUNTERPARTY = ['counterparty'];
const DOGEPARTY = ['dogeparty'];
const NEITHER = [];

const EXPECTED_PROTOCOLS = {
    'fee.payProtocolFeeInCoin': NEITHER,
    'advancedTx.replaceByFee': COUNTERPARTY,
    'advancedTx.changeAddress': COUNTERPARTY,
    'send.memoSeparatorBan': NEITHER,
    'lock.supply': BOTH,
    'lock.maxMintPerTransaction': NEITHER,
    'lock.minting': NEITHER,
    'lock.mintSupply': NEITHER,
    'lock.description': COUNTERPARTY,
    'lock.pause': NEITHER,
    'lock.callback': NEITHER,
    'mint.mintLimits': NEITHER,
    'mint.destination': NEITHER,
    'dividend.memo': NEITHER,
    'sweep.openOrders': NEITHER,
    'sweep.openSwaps': NEITHER,
    'sweep.openDispensers': NEITHER,
    'dispenser.tokenPayment': NEITHER,
    'dispenser.tokenPaymentAmount': NEITHER,
    'dispenser.dispenserAddress': DOGEPARTY,
    'dispenser.fiatCurrency': NEITHER,
    'dispenser.expirationPresets': NEITHER,
    'dispenser.allowBlockLists': NEITHER,
    'dispenser.freePeriodFeeRule': NEITHER,
    'dispenser-detail.changeExpiration': NEITHER,
    'dispenser-detail.allowBlockLists': NEITHER,
    'dispensers-list.expiredStatus': NEITHER,
    'dispensers-list.tokenPayment': NEITHER,
    'create-order.receiveAt': NEITHER,
    'create-order.ownership': NEITHER,
    'create-order.allowBlockLists': NEITHER,
    'create-order.memo': NEITHER,
    'cancel-order.memo': NEITHER,
    'advanced.issueXchainFields': NEITHER,
    'advanced.lockDescription': COUNTERPARTY,
    'advanced.unsupportedActionFields': NEITHER,
    'advanced.dispenserAddress': DOGEPARTY,
    'history.xchainActionTypes': NEITHER,
    'address-preferences.protocolFeeHandling': NEITHER,
    'address-preferences.dispenserPermissions': NEITHER,
    'addresses.p2shP2wpkh': DOGEPARTY,
    'addresses.dispenserPurpose': DOGEPARTY,
    'settings.replaceByFee': COUNTERPARTY,
    'settings.automaticDonations': NEITHER,
    'settings.onchainLabelBackup': NEITHER,
    'settings.developerTools': NEITHER,
    'settings.notificationsMessages': NEITHER,
    'settings.notificationsGovernancePolls': NEITHER,
    'settings.notificationsDeadlines': NEITHER,
    'settings.notificationsDispenserEscrow': NEITHER,
};

describe('PartyWallet protocol field table', () => {
    it('lists every audited field with its supported protocols', () => {
        expect(PARTY_FIELD_PROTOCOLS).toEqual(EXPECTED_PROTOCOLS);
        expect(Object.keys(PARTY_FIELD_PROTOCOLS)).toHaveLength(50);
        expect(Object.isFrozen(PARTY_FIELD_PROTOCOLS)).toBe(true);
        for (const protocols of Object.values(PARTY_FIELD_PROTOCOLS)) {
            expect(Object.isFrozen(protocols)).toBe(true);
        }
    });

    it('groups every full field key by view in table order', () => {
        const groupedKeys = Object.values(PARTY_FIELD_KEYS_BY_VIEW).flat();
        expect(groupedKeys).toEqual(Object.keys(PARTY_FIELD_PROTOCOLS));
        expect(Object.isFrozen(PARTY_FIELD_KEYS_BY_VIEW)).toBe(true);
        for (const keys of Object.values(PARTY_FIELD_KEYS_BY_VIEW)) {
            expect(Object.isFrozen(keys)).toBe(true);
        }
    });
});

describe('order expiration limits', () => {
    it('exports measured caps and chain block times per protocol', () => {
        expect(PARTY_ORDER_EXPIRATION_BY_PROTOCOL).toEqual({
            counterparty: { defaultBlocks: 8_064, capBlocks: 65_535, blockSeconds: 600 },
            dogeparty: { defaultBlocks: 8_064, capBlocks: 129_600, blockSeconds: 60 },
        });
        expect(partyOrderExpirationForChain('bitcoin-mainnet'))
            .toBe(PARTY_ORDER_EXPIRATION_BY_PROTOCOL.counterparty);
        expect(partyOrderExpirationForChain('dogecoin-testnet'))
            .toBe(PARTY_ORDER_EXPIRATION_BY_PROTOCOL.dogeparty);
        expect(partyOrderExpirationForChain('litecoin-mainnet')).toBeNull();
    });
});

describe('protocolForChain', () => {
    it.each([
        ['bitcoin-mainnet', 'counterparty'],
        ['bitcoin-testnet', 'counterparty'],
        ['bitcoin-regtest', 'counterparty'],
        ['bitcoin-future-network', 'counterparty'],
        ['dogecoin-mainnet', 'dogeparty'],
        ['dogecoin-testnet', 'dogeparty'],
        ['dogecoin-regtest', 'dogeparty'],
        ['dogecoin-future-network', 'dogeparty'],
        ['litecoin-mainnet', null],
        [null, null],
        [undefined, null],
    ])('maps %s to %s', (chainId, protocol) => {
        expect(protocolForChain(chainId)).toBe(protocol);
    });
});

describe('partyFieldShown', () => {
    it('shows unknown fields on known and unknown chains', () => {
        expect(partyFieldShown('send', 'futureField', 'bitcoin-mainnet')).toBe(true);
        expect(partyFieldShown('future-view', 'futureField', null)).toBe(true);
    });

    it('shows listed fields only on supported protocols', () => {
        expect(partyFieldShown('lock', 'supply', 'bitcoin-mainnet')).toBe(true);
        expect(partyFieldShown('lock', 'supply', 'dogecoin-mainnet')).toBe(true);
        expect(partyFieldShown('lock', 'description', 'bitcoin-mainnet')).toBe(true);
        expect(partyFieldShown('lock', 'description', 'dogecoin-mainnet')).toBe(false);
        expect(partyFieldShown('dispenser', 'dispenserAddress', 'bitcoin-mainnet')).toBe(false);
        expect(partyFieldShown('dispenser', 'dispenserAddress', 'dogecoin-mainnet')).toBe(true);
        expect(partyFieldShown('lock', 'pause', 'bitcoin-mainnet')).toBe(false);
        expect(partyFieldShown('lock', 'pause', 'dogecoin-mainnet')).toBe(false);
    });

    it('hides every listed field when the chain has no protocol', () => {
        for (const key of Object.keys(PARTY_FIELD_PROTOCOLS)) {
            const separator = key.indexOf('.');
            const viewId = key.slice(0, separator);
            const fieldId = key.slice(separator + 1);
            expect(partyFieldShown(viewId, fieldId, null), key).toBe(false);
            expect(partyFieldShown(viewId, fieldId, 'litecoin-mainnet'), key).toBe(false);
        }
    });
});
