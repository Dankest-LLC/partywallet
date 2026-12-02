// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { actionsForProtocol } from '../capabilities/actionCapabilities.js';
import { partyActionRoute } from './partyActions.js';

const FORMATS = Object.freeze({
    SEND: Object.freeze({ 0: 'VERSION|TICK|AMOUNT|DESTINATION|MEMO' }),
    ISSUE: Object.freeze({
        0: 'VERSION|TICK|DECIMALS|MAX_SUPPLY|MINT_SUPPLY|RESET|DESCRIPTION|MIME_TYPE|TRANSFER|LOCK_MAX_SUPPLY|LOCK_MINT|LOCK_MINT_SUPPLY|LOCK_DESCRIPTION|LOCK_MAX_MINT|LOCK_SLEEP|LOCK_CALLBACK',
        1: 'VERSION|TICK|DESCRIPTION',
        2: 'VERSION|TICK|MINT_SUPPLY',
        3: 'VERSION|TICK|LOCK_MAX_SUPPLY|LOCK_MINT|LOCK_MINT_SUPPLY|LOCK_DESCRIPTION|LOCK_MAX_MINT|LOCK_SLEEP|LOCK_CALLBACK',
    }),
    MINT: Object.freeze({ 0: 'VERSION|TICK|AMOUNT|DESTINATION' }),
    DESTROY: Object.freeze({ 0: 'VERSION|TICK|AMOUNT|TAG' }),
    BROADCAST: Object.freeze({ 0: 'VERSION|MESSAGE|VALUE|FEE' }),
    DIVIDEND: Object.freeze({ 0: 'VERSION|TICK|DIVIDEND_TICK|AMOUNT|MEMO' }),
    SWEEP: Object.freeze({
        0: 'VERSION|DESTINATION|BALANCES|OWNERSHIPS|ORDERS|SWAPS|DISPENSERS|MEMO',
    }),
    ORDER: Object.freeze({
        0: 'VERSION|GIVE_COIN|GIVE_TICK|GIVE_AMOUNT|GET_COIN|GET_TICK|GET_AMOUNT|EXPIRATION',
        1: 'VERSION|ORDER_ACTION_INDEX|OFFER_HASH',
    }),
    DISPENSER: Object.freeze({
        0: 'VERSION|GIVE_COIN|GIVE_TICK|GIVE_AMOUNT|GIVE_ESCROW|GET_COIN|GET_TICK|GET_AMOUNT|GET_ADDRESS|ORACLE_ADDRESS',
        1: 'VERSION|DISPENSER_ACTION_INDEX',
    }),
    DISPENSE: Object.freeze({ 0: 'VERSION|DISPENSER|DESTINATION|QUANTITY|AMOUNT' }),
    FAIRMINTER: Object.freeze({
        0: 'VERSION|TICK|ASSET_PARENT|LOT_PRICE|LOT_SIZE|MAX_MINT_PER_TX|MAX_MINT_PER_ADDRESS|HARD_CAP|PREMINT_QUANTITY|START_BLOCK|END_BLOCK|SOFT_CAP|SOFT_CAP_DEADLINE_BLOCK|POOL_QUANTITY|PRICE|QUANTITY_BY_PRICE|BURN_PAYMENT|LOCK_DESCRIPTION|LOCK_QUANTITY|DIVISIBLE|MINTED_ASSET_COMMISSION|DESCRIPTION|MIME_TYPE|LP_ASSET',
    }),
    FAIRMINT: Object.freeze({ 0: 'VERSION|TICK|AMOUNT' }),
    ATTACH: Object.freeze({ 0: 'VERSION|TICK|AMOUNT|UTXO_VALUE|DESTINATION_VOUT' }),
    DETACH: Object.freeze({ 0: 'VERSION|UTXO|DESTINATION' }),
    MOVETOUTXO: Object.freeze({ 0: 'VERSION|UTXO|DESTINATION|UTXO_VALUE' }),
    COINPAY: Object.freeze({ 0: 'VERSION|ORDER_MATCH_ID|ORDER_MATCH_ACTION_INDEX' }),
});

const REQUIRED = Object.freeze({
    SEND: ['TICK', 'AMOUNT', 'DESTINATION'],
    ISSUE: ['TICK'],
    MINT: ['TICK', 'AMOUNT'],
    DESTROY: ['TICK', 'AMOUNT'],
    BROADCAST: ['MESSAGE'],
    DIVIDEND: ['TICK', 'DIVIDEND_TICK', 'AMOUNT'],
    SWEEP: ['DESTINATION'],
    ORDER: ['GIVE_AMOUNT', 'GET_AMOUNT'],
    DISPENSER: ['GIVE_TICK', 'GIVE_AMOUNT', 'GIVE_ESCROW', 'GET_AMOUNT'],
    DISPENSE: [],
    FAIRMINTER: ['TICK'],
    FAIRMINT: ['TICK'],
    ATTACH: ['TICK', 'AMOUNT'],
    DETACH: ['UTXO'],
    MOVETOUTXO: ['UTXO', 'DESTINATION'],
    COINPAY: [],
});

const DECIMAL_FIELDS = Object.freeze({
    SEND: ['AMOUNT'],
    MINT: ['AMOUNT'],
    DESTROY: ['AMOUNT'],
    DIVIDEND: ['AMOUNT'],
    ORDER: ['GIVE_AMOUNT', 'GET_AMOUNT'],
    DISPENSER: ['GIVE_AMOUNT', 'GIVE_ESCROW', 'GET_AMOUNT'],
    DISPENSE: ['QUANTITY', 'AMOUNT'],
    FAIRMINT: ['AMOUNT'],
    ATTACH: ['AMOUNT'],
});

const NON_NEGATIVE_DECIMAL_FIELDS = Object.freeze({
    FAIRMINTER: [
        'LOT_PRICE', 'LOT_SIZE', 'MAX_MINT_PER_TX', 'MAX_MINT_PER_ADDRESS', 'HARD_CAP',
        'PREMINT_QUANTITY', 'SOFT_CAP', 'POOL_QUANTITY', 'PRICE', 'QUANTITY_BY_PRICE',
    ],
});

const INTEGER_FIELDS = Object.freeze({
    ORDER: ['EXPIRATION'],
    FAIRMINTER: [
        'START_BLOCK', 'END_BLOCK', 'SOFT_CAP_DEADLINE_BLOCK',
    ],
    ATTACH: ['UTXO_VALUE'],
    MOVETOUTXO: ['UTXO_VALUE'],
});

function text(value) {
    return String(value ?? '').trim();
}

function enabled(value) {
    return value === true || value === 1 || value === '1';
}

function error(field, message) {
    return { code: 'PARTY_ACTION_INVALID', field, message };
}

function versionOf(params) {
    const version = text(params?.VERSION || '0');
    return /^\d+$/.test(version) ? version : null;
}

function protocolFormat(descriptor, action, format) {
    if (descriptor.id !== 'dogeparty' || action !== 'ISSUE') return format;
    return format.split('|').filter((field) => field !== 'MIME_TYPE').join('|');
}

function supportedFormats(descriptor, action) {
    const formats = FORMATS[action];
    if (!formats) return {};
    const capabilities = new Set(actionsForProtocol(descriptor));
    return Object.fromEntries(Object.entries(formats).filter(([version]) => {
        try {
            return capabilities.has(partyActionRoute({
                action,
                params: { VERSION: version },
            }).capabilityAction);
        } catch {
            return false;
        }
    }).map(([version, format]) => [version, protocolFormat(descriptor, action, format)]));
}

function validateShape(action, params, formats) {
    const errors = [];
    const version = versionOf(params);
    if (version === null || !formats[version]) {
        return [error('VERSION', `${action} version ${text(params?.VERSION)} is not supported`)];
    }
    const fields = new Set(formats[version].split('|'));
    for (const [field, value] of Object.entries(params || {})) {
        if (value !== undefined && value !== '' && !fields.has(field)) {
            errors.push(error(field, `PartyWallet cannot map ${action} field ${field}`));
        }
    }
    const required = ((action === 'ORDER' || action === 'DISPENSER') && version === '1')
        ? []
        : REQUIRED[action] || [];
    for (const field of required) {
        if (!text(params?.[field])) errors.push(error(field, `${field} is required`));
    }
    const decimalFields = ((action === 'ORDER' || action === 'DISPENSER') && version === '1')
        ? []
        : DECIMAL_FIELDS[action] || [];
    for (const field of decimalFields) {
        const value = text(params?.[field]);
        if (value && (!/^\d+(?:\.\d{1,8})?$/.test(value) || !/[1-9]/.test(value))) {
            errors.push(error(field, `${field} must be a positive decimal with at most 8 places`));
        }
    }
    const nonNegativeDecimalFields = NON_NEGATIVE_DECIMAL_FIELDS[action] || [];
    for (const field of nonNegativeDecimalFields) {
        const value = text(params?.[field]);
        if (value && !/^\d+(?:\.\d{1,8})?$/.test(value)) {
            errors.push(error(field, `${field} must be a non-negative decimal with at most 8 places`));
        }
    }
    const integerFields = action === 'ORDER' && version === '1'
        ? []
        : INTEGER_FIELDS[action] || [];
    for (const field of integerFields) {
        const value = text(params?.[field]);
        if (value && !/^\d+$/.test(value)) {
            errors.push(error(field, `${field} must be a non-negative integer`));
        }
        if (value === '0' && (field === 'EXPIRATION' || field === 'UTXO_VALUE')) {
            errors.push(error(field, `${field} must be positive`));
        }
    }
    return errors;
}

function validateMappedRules(action, params) {
    const errors = [];
    const version = versionOf(params);
    if (action === 'ISSUE' && version === '0'
        && params.MAX_SUPPLY !== undefined && params.MINT_SUPPLY !== undefined
        && text(params.MAX_SUPPLY) !== text(params.MINT_SUPPLY)) {
        errors.push(error('MAX_SUPPLY', 'Protocol issuance cannot enforce a separate future maximum supply'));
    }
    if (action === 'ISSUE' && version === '3'
        && !['LOCK_MAX_SUPPLY', 'LOCK_MAX_MINT', 'LOCK_MINT', 'LOCK_MINT_SUPPLY']
            .some((field) => enabled(params[field]))) {
        errors.push(error('LOCK_MAX_SUPPLY', 'The selected ISSUE locks have no protocol issuance equivalent'));
    }
    if (action === 'DIVIDEND' && text(params.MEMO)) {
        errors.push(error('MEMO', 'Protocol dividends do not carry a memo'));
    }
    if (action === 'SWEEP') {
        if (enabled(params.ORDERS) || enabled(params.SWAPS) || enabled(params.DISPENSERS)) {
            errors.push(error('ORDERS', 'Protocol sweep supports balances and ownership only'));
        }
        if (!enabled(params.BALANCES) && !enabled(params.OWNERSHIPS)) {
            errors.push(error('BALANCES', 'Sweep must select balances or ownership'));
        }
    }
    if (action === 'ORDER' && version === '1'
        && !text(params.OFFER_HASH ?? params.ORDER_ACTION_INDEX)) {
        errors.push(error('ORDER_ACTION_INDEX', 'Order reference is required'));
    }
    if (action === 'ORDER' && version === '0' && text(params.EXPIRATION)
        && !Number.isSafeInteger(Number(params.EXPIRATION))) {
        errors.push(error('EXPIRATION', 'Order expiration is invalid'));
    }
    if (action === 'DISPENSER' && version === '1' && !text(params.DISPENSER_ACTION_INDEX)) {
        errors.push(error('DISPENSER_ACTION_INDEX', 'Dispenser reference is required'));
    }
    if (action === 'DISPENSER' && version === '0' && text(params.GET_TICK)) {
        errors.push(error('GET_TICK', 'Protocol dispensers accept native coin payments only'));
    }
    if (action === 'DISPENSE'
        && !text(params.DISPENSER ?? params.DESTINATION)) {
        errors.push(error('DISPENSER', 'Dispenser address is required'));
    }
    if (action === 'DISPENSE' && !text(params.QUANTITY ?? params.AMOUNT)) {
        errors.push(error('QUANTITY', 'Dispense amount is required'));
    }
    if (action === 'FAIRMINTER' && text(params.MINTED_ASSET_COMMISSION)) {
        const commission = Number(params.MINTED_ASSET_COMMISSION);
        if (!Number.isFinite(commission) || commission < 0 || commission > 1) {
            errors.push(error('MINTED_ASSET_COMMISSION', 'Minted asset commission must be between 0 and 1'));
        }
    }
    if ((action === 'DETACH' || action === 'MOVETOUTXO')
        && !/^[0-9a-f]{64}:(?:0|[1-9]\d*)$/i.test(text(params.UTXO))) {
        errors.push(error('UTXO', 'UTXO must use txid:vout form'));
    }
    if (action === 'ATTACH' && text(params.DESTINATION_VOUT)) {
        errors.push(error(
            'DESTINATION_VOUT',
            'Destination output is selected automatically from the composed transaction',
        ));
    }
    if (action === 'COINPAY'
        && !text(params.ORDER_MATCH_ID ?? params.ORDER_MATCH_ACTION_INDEX)) {
        errors.push(error('ORDER_MATCH_ID', 'Order match reference is required'));
    }
    return errors;
}

/** Build SDK introspection methods for actions this protocol can compose. */
export function createPartyActionIntrospection(descriptor) {
    if (!descriptor?.capabilities) {
        throw new TypeError('createPartyActionIntrospection: descriptor is required');
    }
    const formatsByAction = Object.fromEntries(Object.keys(FORMATS).flatMap((action) => {
        const formats = supportedFormats(descriptor, action);
        return Object.keys(formats).length > 0 ? [[action, Object.freeze(formats)]] : [];
    }));
    const actions = Object.freeze(Object.keys(formatsByAction));

    return Object.freeze({
        getActions: () => [...actions],
        getActionFormats(action) {
            return formatsByAction[String(action).toUpperCase()] ?? null;
        },
        getActionFields(action, version) {
            const formats = formatsByAction[String(action).toUpperCase()];
            if (!formats) return [];
            // Let Counterparty select the first non-OP_RETURN attach output.
            const visible = (format) => format.split('|').filter((field) => (
                String(action).toUpperCase() !== 'ATTACH' || field !== 'DESTINATION_VOUT'
            ));
            if (version !== undefined && version !== null) {
                return formats[String(version)] ? visible(formats[String(version)]) : [];
            }
            return [...new Set(Object.values(formats).flatMap(visible))];
        },
        validateAction(action, params = {}) {
            const actionName = String(action).toUpperCase();
            const formats = formatsByAction[actionName];
            if (!formats) {
                return { valid: false, errors: [error('ACTION', `${actionName} is not supported`)] };
            }
            const errors = [
                ...validateShape(actionName, params, formats),
                ...validateMappedRules(actionName, params),
            ];
            return { valid: errors.length === 0, errors };
        },
    });
}
