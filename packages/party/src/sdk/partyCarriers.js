// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const CARRIER_DUST = Object.freeze({
    counterparty: 1000n,
    dogeparty: 1000000n,
});

function hexOf(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Return the keys of a 1-of-N bare multisig, or null for any other script.
function multisigKeys(script) {
    if (!isBareMultisig(script) || script[0] !== 0x51) return null;
    const keys = [];
    let cursor = 1;
    while (cursor < script.length - 2) {
        const size = script[cursor];
        keys.push(hexOf(script.subarray(cursor + 1, cursor + 1 + size)));
        cursor += 1 + size;
    }
    return keys;
}

function isBareMultisig(script) {
    if (!(script instanceof Uint8Array) || script.length < 4) return false;
    const required = script[0] - 0x50;
    if (required < 1 || required > 16 || script[script.length - 1] !== 0xae) return false;
    const keyCount = script[script.length - 2] - 0x50;
    if (keyCount < required || keyCount > 16) return false;
    let cursor = 1;
    let pushes = 0;
    while (cursor < script.length - 2) {
        const size = script[cursor];
        if (size !== 33 && size !== 65) return false;
        if (cursor + 1 + size > script.length - 2) return false;
        const prefix = script[cursor + 1];
        if ((size === 33 && prefix !== 0x02 && prefix !== 0x03)
            || (size === 65 && prefix !== 0x04)) return false;
        cursor += 1 + size;
        pushes += 1;
    }
    return cursor === script.length - 2 && pushes === keyCount;
}

/**
 * Identify only protocol carriers whose scripts cannot name a payment address.
 * A multisig carrier must be 1-of-N and include the sender's key, so its dust stays the sender's to spend.
 */
export function partyCarrierPlan(outputs, protocol, { sourcePublicKey } = {}) {
    const dust = CARRIER_DUST[protocol];
    if (typeof dust !== 'bigint' || !Array.isArray(outputs)) return null;
    const opReturns = [];
    const multisig = [];
    for (const output of outputs) {
        const script = output?.scriptPubKey;
        if (!(script instanceof Uint8Array)) continue;
        if (script[0] === 0x6a && output.value === 0n) {
            opReturns.push(script);
        } else if (output.value >= 0n && output.value <= dust) {
            const keys = multisigKeys(script);
            const source = typeof sourcePublicKey === 'string' ? sourcePublicKey.toLowerCase() : null;
            if (keys && source && keys.includes(source)) multisig.push(script);
        }
    }
    if (opReturns.length > 1) {
        throw new Error('PartyWallet Send supports at most one OP_RETURN carrier');
    }
    const scripts = opReturns.length === 1 ? opReturns : multisig;
    if (scripts.length === 0) return null;
    const encoding = opReturns.length === 1 ? 'OP_RETURN' : 'MULTISIGN';
    const maxValue = encoding === 'OP_RETURN' ? 0n : dust;
    const scriptHexes = scripts.map(hexOf);
    return {
        actionString: scriptHexes.join(':'),
        encoding,
        outputs: scriptHexes.map((scriptPubKeyHex) => ({ scriptPubKeyHex, maxValue })),
    };
}
