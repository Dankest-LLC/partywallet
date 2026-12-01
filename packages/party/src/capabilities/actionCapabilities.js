// Copyright © 2025–2026 Dankest, LLC
// Part of PartyWallet by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Capability } from '@partywallet/protocol-api';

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
    btcpay: Capability.dispenser,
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

export function actionCapability(action) {
    return ACTION_CAPABILITIES[action];
}

export function actionsForProtocol(descriptor) {
    return ACTIONS.filter((action) => (
        descriptor?.capabilities?.[actionCapability(action)] === true
    ));
}
