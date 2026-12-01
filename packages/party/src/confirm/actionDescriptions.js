// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { decodeCounterpartyTransaction } from '../../../protocol-counterparty/src/decoder/index.ts';
import { scriptAddress } from '../../../protocol-counterparty/src/decoder/address.ts';
import { PARTY_PRODUCT_NAME } from '../brand/english.js';

const PARTY_CONFIRM_KINDS = Object.freeze({
    FAIRMINTER: 'tokenSettings',
    FAIRMINT: 'mint',
    ATTACH: 'tokenSettings',
    DETACH: 'review',
    MOVETOUTXO: 'review',
});

const PROTOCOL_TYPES = Object.freeze({
    FAIRMINTER: 'fairminter',
    FAIRMINT: 'fairmint',
    ATTACH: 'attach',
    DETACH: 'detach',
    MOVETOUTXO: 'movetoutxo',
});

function text(value) {
    return String(value ?? '').trim();
}

function comparable(value) {
    if (typeof value === 'bigint') return value.toString();
    if (typeof value === 'boolean') return value ? '1' : '0';
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return text(value);
}

function requireMatch(actual, expected, field) {
    if (comparable(actual) !== comparable(expected)) {
        throw new Error(`${field} differs from the composed transaction`);
    }
}

function requireOptionalMatch(actual, expected, field) {
    if (expected !== undefined && expected !== null && expected !== '') {
        requireMatch(actual, expected, field);
    }
}

function requireInput(transaction, outpoint) {
    const wanted = text(outpoint).toLowerCase();
    const present = (transaction?.inputs || [])
        .some((input) => `${text(input?.txid).toLowerCase()}:${input?.vout}` === wanted);
    if (!present) throw new Error('UTXO differs from the composed transaction inputs');
}

function outputAddress(output, network) {
    if (text(output?.address)) return text(output.address);
    return output?.scriptPubKey ? scriptAddress(output.scriptPubKey, network) : null;
}

function destinationOutput(transaction, destination, network) {
    return (transaction?.outputs || []).find((output) => (
        outputAddress(output, network) === destination
    )) || null;
}

function validateFairminter(decoded, request) {
    requireMatch(decoded.asset, request.asset, 'Asset');
    requireOptionalMatch(decoded.price, request.price ?? request.lot_price, 'Price');
    requireOptionalMatch(
        decoded.quantityByPrice,
        request.quantity_by_price ?? request.lot_size,
        'Quantity per mint',
    );
    requireOptionalMatch(decoded.maxMintPerTx, request.max_mint_per_tx, 'Maximum mint per transaction');
    requireOptionalMatch(decoded.maxMintPerAddress, request.max_mint_per_address, 'Maximum mint per address');
    requireOptionalMatch(decoded.hardCap, request.hard_cap, 'Hard cap');
    requireOptionalMatch(decoded.premintQuantity, request.premint_quantity, 'Premint quantity');
    requireOptionalMatch(decoded.startBlock, request.start_block, 'Start block');
    requireOptionalMatch(decoded.endBlock, request.end_block, 'End block');
    requireOptionalMatch(decoded.softCap, request.soft_cap, 'Soft cap');
    requireOptionalMatch(decoded.softCapDeadlineBlock, request.soft_cap_deadline_block, 'Soft cap deadline');
    requireOptionalMatch(decoded.poolQuantity, request.pool_quantity, 'Pool quantity');
    requireOptionalMatch(decoded.burnPayment, request.burn_payment, 'Burn payment option');
    requireOptionalMatch(decoded.lockDescription, request.lock_description, 'Description lock');
    requireOptionalMatch(decoded.lockQuantity, request.lock_quantity, 'Quantity lock');
    requireOptionalMatch(decoded.divisible, request.divisible, 'Divisibility');
}

function validateAttach(decoded, request, transaction) {
    requireMatch(decoded.asset, request.asset, 'Asset');
    requireMatch(decoded.quantity, request.quantity, 'Quantity');
    const outputIndex = decoded.destinationVout ?? 0;
    requireOptionalMatch(outputIndex, request.destination_vout, 'Destination output');
    const output = transaction?.outputs?.[outputIndex];
    if (!output) throw new Error('Destination output is missing from the composed transaction');
    requireOptionalMatch(output.value, request.utxo_value, 'Destination output value');
}

function validateDetach(decoded, request, transaction) {
    requireInput(transaction, request.utxo);
    requireMatch(decoded.destination, request.destination ?? null, 'Destination address');
}

function validateMoveToUtxo(decoded, request, transaction, network) {
    requireInput(transaction, request.utxo);
    requireOptionalMatch(decoded.source, request.utxo, 'UTXO');
    requireOptionalMatch(decoded.destination, request.destination, 'Destination address');
    const output = destinationOutput(transaction, request.destination, network);
    if (!output) throw new Error('Destination differs from the composed transaction outputs');
    requireOptionalMatch(output.value, request.utxo_value, 'Destination output value');
}

function fairminterDescription(actionData, decoded) {
    const params = actionData.params || {};
    const asset = text(params.TICK) || decoded.asset;
    const locks = [
        decoded.lockDescription ? 'Description' : '',
        decoded.lockQuantity ? 'Quantity' : '',
    ].filter(Boolean);
    return {
        summary: `Create fair minter for ${asset}`,
        details: [
            { label: 'Token', value: asset },
            { label: 'Price', value: text(params.PRICE ?? params.LOT_PRICE) || comparable(decoded.price) },
            {
                label: 'Quantity per mint',
                value: text(params.QUANTITY_BY_PRICE ?? params.LOT_SIZE) || comparable(decoded.quantityByPrice),
            },
            { label: 'Hard cap', value: text(params.HARD_CAP) || comparable(decoded.hardCap) },
            { label: 'Start block', value: text(params.START_BLOCK) || comparable(decoded.startBlock) },
            { label: 'End block', value: text(params.END_BLOCK) || comparable(decoded.endBlock) },
            { label: 'Lock options', value: locks.length > 0 ? locks.join(', ') : 'None' },
        ],
    };
}

function descriptionFor(actionData, decoded, request) {
    const action = text(actionData?.action).toUpperCase();
    const params = actionData?.params || {};
    if (action === 'FAIRMINTER') return fairminterDescription(actionData, decoded);
    if (action === 'FAIRMINT') {
        const asset = text(params.TICK) || decoded.asset;
        const quantity = text(params.AMOUNT) || comparable(decoded.quantity);
        return {
            summary: `Fair mint ${asset}`,
            details: [
                { label: 'Token', value: asset },
                { label: 'Quantity', value: quantity },
            ],
        };
    }
    if (action === 'ATTACH') {
        const asset = text(params.TICK) || decoded.asset;
        const quantity = text(params.AMOUNT) || comparable(decoded.quantity);
        return {
            summary: `Attach ${quantity} ${asset} to a UTXO`,
            details: [
                { label: 'Token', value: asset },
                { label: 'Quantity', value: quantity },
                { label: 'Destination output', value: comparable(decoded.destinationVout ?? 0) },
            ],
        };
    }
    if (action === 'DETACH') {
        return {
            summary: 'Detach assets from a UTXO',
            details: [
                { label: 'Outpoint', value: request.utxo },
                { label: 'Destination address', value: request.destination || 'Signing address' },
            ],
        };
    }
    return {
        summary: 'Move attached assets to a UTXO',
        details: [
            { label: 'Outpoint', value: request.utxo },
            { label: 'Destination', value: request.destination },
        ],
    };
}

/** Return the existing confirm kind used to present one PartyWallet protocol action. */
export function partyConfirmKind(actionName) {
    return PARTY_CONFIRM_KINDS[text(actionName).toUpperCase()] || null;
}

/** Decode and compare the returned transaction before describing what it will do. */
export function inspectPartyConfirmAction({
    actionData,
    request,
    rawtransaction = '',
    transaction,
    network = 'mainnet',
    decodedAction,
}) {
    const action = text(actionData?.action).toUpperCase();
    const expectedType = PROTOCOL_TYPES[action];
    if (!expectedType) return null;
    try {
        const decoded = decodedAction || decodeCounterpartyTransaction(rawtransaction, {
            network,
            ...(action === 'MOVETOUTXO' ? { utxoSource: request.utxo } : {}),
        });
        requireMatch(decoded.type, expectedType, 'Protocol action');
        if (action === 'FAIRMINTER') validateFairminter(decoded, request);
        else if (action === 'FAIRMINT') {
            requireMatch(decoded.asset, request.asset, 'Asset');
            requireOptionalMatch(decoded.quantity, request.quantity, 'Quantity');
        } else if (action === 'ATTACH') validateAttach(decoded, request, transaction);
        else if (action === 'DETACH') validateDetach(decoded, request, transaction);
        else validateMoveToUtxo(decoded, request, transaction, network);
        return {
            ok: true,
            decoded: {
                ...descriptionFor(actionData, decoded, request),
                partyComposeValidated: true,
            },
        };
    } catch (error) {
        return {
            ok: false,
            reason: error instanceof Error ? error.message : 'Protocol data could not be compared',
        };
    }
}

/** Raise the same branded refusal wherever the existing tamper check reads the PSBT. */
export function partyConfirmMismatchError(reason = '') {
    const error = new Error(
        `${PARTY_PRODUCT_NAME} refused the transaction because its protocol data does not match the action you entered.`,
    );
    error.code = 'PARTY_CONFIRM_MISMATCH';
    error.detail = text(reason);
    return error;
}

/** Use protocol compose validation only when no later preflight report exists. */
export function withPartyComposeValidationReport(report, composed) {
    if (composed?.decoded?.partyComposeValidated !== true) return report;
    if (report?.verdict === 'fail' || report?.verdict === 'warn'
        || report?.findings?.some((finding) => (
            finding?.severity === 'error' || finding?.severity === 'warning'
        ))) return report;
    return {
        ...(report || {}),
        verdict: 'pass',
        restricted: false,
        findings: [{
            code: 'DRYRUN_VALID',
            severity: 'info',
            source: 'dryrun',
            message: `${PARTY_PRODUCT_NAME}'s protocol compose server validated this transaction.`,
            data: {},
        }],
        unverified: [],
    };
}
