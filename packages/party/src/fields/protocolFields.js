// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';

const BOTH_PROTOCOLS = Object.freeze(['counterparty', 'dogeparty']);
const COUNTERPARTY_ONLY = Object.freeze(['counterparty']);
const DOGEPARTY_ONLY = Object.freeze(['dogeparty']);
const NO_PROTOCOLS = Object.freeze([]);

export const PARTY_ORDER_EXPIRATION_BY_PROTOCOL = Object.freeze({
    counterparty: Object.freeze({
        defaultBlocks: counterpartyDescriptor.orderExpiration.defaultBlocks,
        capBlocks: counterpartyDescriptor.orderExpiration.maxBlocks,
        blockSeconds: counterpartyDescriptor.orderExpiration.blockSeconds,
    }),
    dogeparty: Object.freeze({
        defaultBlocks: dogepartyDescriptor.orderExpiration.defaultBlocks,
        capBlocks: dogepartyDescriptor.orderExpiration.maxBlocks,
        blockSeconds: dogepartyDescriptor.orderExpiration.blockSeconds,
    }),
});

export const PARTY_FIELD_PROTOCOLS = Object.freeze({
    // Group shared fee controls.
    'fee.payProtocolFeeInCoin': NO_PROTOCOLS,

    // Group shared advanced transaction controls.
    'advancedTx.replaceByFee': COUNTERPARTY_ONLY,
    'advancedTx.changeAddress': COUNTERPARTY_ONLY,

    // Group Send controls.
    'send.memoSeparatorBan': NO_PROTOCOLS,

    // Group Lock controls.
    'lock.supply': BOTH_PROTOCOLS,
    'lock.maxMintPerTransaction': NO_PROTOCOLS,
    'lock.minting': NO_PROTOCOLS,
    'lock.mintSupply': NO_PROTOCOLS,
    'lock.description': COUNTERPARTY_ONLY,
    'lock.pause': NO_PROTOCOLS,
    'lock.callback': NO_PROTOCOLS,

    // Group Mint controls.
    'mint.mintLimits': NO_PROTOCOLS,
    'mint.destination': NO_PROTOCOLS,

    // Group Dividend controls.
    'dividend.memo': NO_PROTOCOLS,

    // Group Sweep controls.
    'sweep.openOrders': NO_PROTOCOLS,
    'sweep.openSwaps': NO_PROTOCOLS,
    'sweep.openDispensers': NO_PROTOCOLS,

    // Group Dispenser controls.
    'dispenser.tokenPayment': NO_PROTOCOLS,
    'dispenser.tokenPaymentAmount': NO_PROTOCOLS,
    'dispenser.dispenserAddress': DOGEPARTY_ONLY,
    'dispenser.fiatCurrency': NO_PROTOCOLS,
    'dispenser.expirationPresets': NO_PROTOCOLS,
    'dispenser.allowBlockLists': NO_PROTOCOLS,
    'dispenser.freePeriodFeeRule': NO_PROTOCOLS,

    // Group Dispenser detail controls.
    'dispenser-detail.changeExpiration': NO_PROTOCOLS,
    'dispenser-detail.allowBlockLists': NO_PROTOCOLS,

    // Group Dispenser list controls.
    'dispensers-list.expiredStatus': NO_PROTOCOLS,
    'dispensers-list.tokenPayment': NO_PROTOCOLS,

    // Group Create order controls.
    'create-order.receiveAt': NO_PROTOCOLS,
    'create-order.ownership': NO_PROTOCOLS,
    'create-order.allowBlockLists': NO_PROTOCOLS,
    'create-order.memo': NO_PROTOCOLS,

    // Group Cancel order controls.
    'cancel-order.memo': NO_PROTOCOLS,

    // Group Advanced action controls.
    'advanced.issueXchainFields': NO_PROTOCOLS,
    'advanced.lockDescription': COUNTERPARTY_ONLY,
    'advanced.unsupportedActionFields': NO_PROTOCOLS,
    'advanced.dispenserAddress': DOGEPARTY_ONLY,

    // Group History controls.
    'history.xchainActionTypes': NO_PROTOCOLS,

    // Group Address preferences controls.
    'address-preferences.protocolFeeHandling': NO_PROTOCOLS,
    'address-preferences.dispenserPermissions': NO_PROTOCOLS,

    // Group Addresses controls.
    'addresses.p2shP2wpkh': DOGEPARTY_ONLY,
    'addresses.dispenserPurpose': DOGEPARTY_ONLY,

    // Group Settings controls.
    'settings.replaceByFee': COUNTERPARTY_ONLY,
    'settings.automaticDonations': NO_PROTOCOLS,
    'settings.onchainLabelBackup': NO_PROTOCOLS,
    'settings.developerTools': NO_PROTOCOLS,
    'settings.notificationsMessages': NO_PROTOCOLS,
    'settings.notificationsGovernancePolls': NO_PROTOCOLS,
    'settings.notificationsDeadlines': NO_PROTOCOLS,
    'settings.notificationsDispenserEscrow': NO_PROTOCOLS,
});

/** Map a PartyWallet chain family to its protocol. */
export function protocolForChain(chainId) {
    if (typeof chainId !== 'string') return null;
    if (chainId.startsWith('bitcoin-')) return 'counterparty';
    if (chainId.startsWith('dogecoin-')) return 'dogeparty';
    return null;
}

/** Return measured order timing limits for a PartyWallet chain. */
export function partyOrderExpirationForChain(chainId) {
    return PARTY_ORDER_EXPIRATION_BY_PROTOCOL[protocolForChain(chainId)] ?? null;
}

/** Show unknown controls and protocol-supported listed controls. */
export function partyFieldShown(viewId, fieldId, chainId) {
    const key = `${viewId}.${fieldId}`;
    if (!Object.hasOwn(PARTY_FIELD_PROTOCOLS, key)) return true;
    return PARTY_FIELD_PROTOCOLS[key].includes(protocolForChain(chainId));
}

const keysByView = {};
for (const key of Object.keys(PARTY_FIELD_PROTOCOLS)) {
    const viewId = key.slice(0, key.indexOf('.'));
    keysByView[viewId] ??= [];
    keysByView[viewId].push(key);
}
for (const viewId of Object.keys(keysByView)) Object.freeze(keysByView[viewId]);

export const PARTY_FIELD_KEYS_BY_VIEW = Object.freeze(keysByView);
