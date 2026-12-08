// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { PARTY_ALWAYS_CLAIMED } from './partySchemes.js';
import { parseFreewalletCallback } from './freewalletCallback.js';
import { revealHiddenText } from '../../../core/src/shared/utils/textHardening.js';

export const freewalletLinkSchemes = Object.freeze(PARTY_ALWAYS_CLAIMED.slice(1));

const SCHEMES = Object.freeze({
    bitcoin: 'bitcoin',
    counterparty: 'bitcoin',
    freewallet: 'bitcoin',
    dogecoin: 'dogecoin',
    dogeparty: 'dogecoin',
    dogewallet: 'dogecoin',
});

export function freewalletChainFamilyForScheme(scheme) {
    return typeof scheme === 'string' ? SCHEMES[scheme.toLowerCase()] : undefined;
}

export function hardenFreewalletSignMessage(message) {
    return revealHiddenText(message, { keepLayout: true });
}

const BASE58_BODY = '[1-9A-HJ-NP-Za-km-z]';
const BITCOIN_BASE58 = new RegExp(`^[123mn]${BASE58_BODY}{25,34}$`);
const DOGECOIN_BASE58 = new RegExp(`^[DA9mn2]${BASE58_BODY}{25,34}$`);
const BECH32_BODY = '[023456789acdefghjklmnpqrstuvwxyz]';
const BITCOIN_BECH32 = new RegExp(`^(?:bc1|tb1|bcrt1)${BECH32_BODY}{6,87}$`, 'i');
const DECIMAL_AMOUNT = /^\d+(?:\.\d+)?$/;

function isUniformCase(value) {
    return value === value.toLowerCase() || value === value.toUpperCase();
}

function isAddressShape(address, chainFamily) {
    if (typeof address !== 'string') return false;
    if (chainFamily === 'dogecoin') return DOGECOIN_BASE58.test(address);
    return BITCOIN_BASE58.test(address)
        || (BITCOIN_BECH32.test(address) && isUniformCase(address));
}

function decodePart(value) {
    return decodeURIComponent(value.replace(/\+/g, ' ')).trim();
}

function parseQuery(query) {
    const params = Object.create(null);
    if (!query) return params;

    for (const pair of query.split('&')) {
        const separator = pair.indexOf('=');
        if (!pair || separator < 1) return null;
        const key = decodePart(pair.slice(0, separator));
        if (!key || Object.hasOwn(params, key)) return null;
        params[key] = decodePart(pair.slice(separator + 1));
    }
    return params;
}

function acceptedCallback(value) {
    return parseFreewalletCallback(value)?.href;
}

function optionalField(target, key, value) {
    if (value !== undefined && value !== '') target[key] = value;
}

function actionLink(action, address, params, chainFamily) {
    if (action === 'sign') {
        const signAddress = address || params.address;
        if (signAddress && !isAddressShape(signAddress, chainFamily)) return null;

        const result = {
            kind: 'sign',
            message: params.memo ?? params.message ?? '',
        };
        optionalField(result, 'callback', acceptedCallback(params.callback));
        optionalField(result, 'icon', params.icon);
        optionalField(result, 'address', signAddress);
        return result;
    }
    if (action === 'broadcast') {
        return { kind: 'broadcast', message: params.memo ?? params.message ?? '' };
    }
    if (action === 'signtx') {
        return { kind: 'signTransaction', tx: params.tx ?? '' };
    }
    return { kind: 'unknown' };
}

/**
 * Parse a payment or action link understood by FreeWallet and DogeWallet.
 * Address checks intentionally validate shape only, leaving network validation
 * to the routing layer that owns the active chain registry.
 *
 * @param {unknown} text
 * @returns {Record<string, string> | null}
 */
export function parseFreewalletLink(text) {
    if (typeof text !== 'string') return null;
    const input = text.trim();
    const colon = input.indexOf(':');
    if (colon < 1) return null;

    const protocol = input.slice(0, colon).toLowerCase();
    const chainFamily = SCHEMES[protocol];
    if (!chainFamily) return null;

    const payload = input.slice(colon + 1);
    const question = payload.indexOf('?');
    const address = (question < 0 ? payload : payload.slice(0, question)).trim();
    let params;
    try {
        params = parseQuery(question < 0 ? '' : payload.slice(question + 1));
    } catch {
        return null;
    }
    if (!params) return null;

    if (params.action !== undefined) {
        return actionLink(params.action, address, params, chainFamily);
    }
    if (!isAddressShape(address, chainFamily)) return null;
    if (params.amount !== undefined && !DECIMAL_AMOUNT.test(params.amount)) return null;

    const result = { kind: 'payment', protocol, chainFamily, address };
    optionalField(result, 'amount', params.amount);
    optionalField(result, 'asset', params.asset);
    optionalField(result, 'memo', params.memo);
    optionalField(result, 'label', params.label);
    optionalField(result, 'message', params.message);
    return result;
}
