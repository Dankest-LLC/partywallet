// Copyright © 2025–2026 Dankest, LLC
// Part of PartyWallet by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Capability } from '@partywallet/protocol-api';
import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';

const ACTION_CAPABILITIES = Object.freeze({
    send: Capability.send,
    mpma: Capability.mpma,
    issuance: Capability.issuance,
    mint: Capability.issuance,
    fairminter: Capability.fairminter,
    fairmint: Capability.fairmint,
    broadcast: Capability.broadcast,
    dividend: Capability.dividend,
    burn: Capability.burn,
    destroy: Capability.destroy,
    sweep: Capability.sweep,
    order: Capability.dex,
    cancel: Capability.dex,
    btcpay: Capability.btcpay,
    dispenser: Capability.dispenser,
    closeDispenser: Capability.dispenser,
    dispense: Capability.dispense,
    attach: Capability.utxoAttach,
    detach: Capability.utxoAttach,
    movetoutxo: Capability.utxoAttach,
    pooldeposit: Capability.ammPools,
    poolwithdraw: Capability.ammPools,
    bet: Capability.bet,
});

const ACTIONS = Object.freeze(Object.keys(ACTION_CAPABILITIES));

const VIEW_ACTIONS = Object.freeze({
    'fair-mint': 'fairmint',
});

export function actionCapability(action) {
    // Match camelCase action ids exactly first (closeDispenser), then lowercase menu ids.
    return ACTION_CAPABILITIES[action] ?? ACTION_CAPABILITIES[String(action || '').toLowerCase()];
}

/** Resolve the protocol capability descriptor for one wallet chain. */
export function protocolDescriptorForChain(chainId) {
    if (String(chainId || '').startsWith('bitcoin-')) return counterpartyDescriptor;
    if (String(chainId || '').startsWith('dogecoin-')) return dogepartyDescriptor;
    return null;
}

/** Keep unknown shared actions open while enforcing every mapped protocol capability. */
export function actionAvailableOnChain(action, chainId) {
    const capability = actionCapability(action);
    if (!capability || !chainId) return true;
    return protocolDescriptorForChain(chainId)?.capabilities?.[capability] === true;
}

/** Apply route-level protocol gates at every shared navigation surface. */
export function viewAvailableOnChain(view, chainId) {
    const action = VIEW_ACTIONS[view];
    return !action || actionAvailableOnChain(action, chainId);
}

export function actionsForProtocol(descriptor) {
    return ACTIONS.filter((action) => (
        descriptor?.capabilities?.[actionCapability(action)] === true
    ));
}
