// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_ISSUE_CONTROLS = Object.freeze({
    protocolParamsOnly: true,
    templates: false,
    maxSupply: false,
    publicMinting: false,
    initialMintDestination: false,
    imageTemplate: false,
    lists: false,
    callback: false,
});

export const PARTY_ASSET_NAME_MAX_LENGTH = 21;
export const PARTY_SUBASSET_NAME_MAX_LENGTH = 250;
export const PARTY_ASSET_NAME_HELP =
    'Use 4 to 12 uppercase letters, not starting with A, or A followed by a numeric asset ID.';
export const PARTY_SUBASSET_NAME_HELP =
    'Use letters, numbers, periods, hyphens, underscores, @ or ! for the child name.';
export const PARTY_ISSUE_COPY = Object.freeze({
    tokenType: 'Token type',
    tokenTypeHelp: 'Choose how the protocol identifies the new token. The protocol fee is charged when the first issuance confirms.',
    quantity: 'Quantity',
    quantityHelp: 'Units to issue now. Leave blank or enter 0 to create the asset without issuing units.',
    mimeType: 'Description MIME type',
    mimeTypeHelp: 'Optional Counterparty content type for the description, such as text/plain or application/json.',
    mimeTypePlaceholder: 'text/plain',
    transferHelp: "Transferring ownership doesn't move the minted tokens; they stay with the issuing address.",
});

export const PARTY_ISSUE_TYPES = Object.freeze([
    Object.freeze({ value: 'named', label: 'Named' }),
    Object.freeze({ value: 'subasset', label: 'Subasset' }),
    Object.freeze({ value: 'numeric', label: 'Numeric' }),
]);

const NUMERIC_ASSET_MIN = 26n ** 12n + 1n;
const NUMERIC_ASSET_MAX = 2n ** 64n - 1n;
const NAMED_ASSET_PATTERN = /^[B-Z][A-Z]{3,11}$/;
const NUMERIC_ASSET_PATTERN = /^A(?:0|[1-9]\d*)$/;
const SUBASSET_CHILD_PATTERN = /^[A-Za-z0-9.\-_@!]+$/;
const MIME_TYPE_PATTERN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** Return the measured first-issuance fee shown beside each asset type. */
export function partyIssueTypeFees(chainId) {
    const dogeparty = String(chainId ?? '').startsWith('dogecoin-');
    return Object.freeze({
        named: `0.5 ${dogeparty ? 'XDP' : 'XCP'}`,
        subasset: dogeparty ? '0.25 XDP' : 'free',
        numeric: dogeparty ? '0.10 XDP' : 'free',
    });
}

/** Show issuance description MIME type only where Counterparty accepts it. */
export function partyIssueSupportsMimeType(chainId) {
    return String(chainId ?? '').startsWith('bitcoin-');
}

/** Return a MIME type refusal, or null for blank and valid values. */
export function partyIssueMimeTypeError(value) {
    const mimeType = String(value ?? '').trim();
    if (!mimeType) return null;
    return MIME_TYPE_PATTERN.test(mimeType)
        ? null
        : 'Description MIME type must use a standard type such as text/plain or application/json.';
}

function baseAssetError(value, noun) {
    if (value.startsWith('A')) {
        if (!NUMERIC_ASSET_PATTERN.test(value)) {
            return `${noun} must be A followed by a numeric asset ID.`;
        }
        const id = BigInt(value.slice(1));
        if (id < NUMERIC_ASSET_MIN || id > NUMERIC_ASSET_MAX) {
            return `${noun} numeric ID must be between ${NUMERIC_ASSET_MIN} and ${NUMERIC_ASSET_MAX}.`;
        }
        return null;
    }
    return NAMED_ASSET_PATTERN.test(value)
        ? null
        : `${noun} must use 4 to 12 uppercase letters and cannot start with A.`;
}

/** Return the Counterparty and Dogeparty asset-name refusal, or null. */
export function partyAssetNameError(value, {
    noun = 'Ticker',
    allowSubasset = false,
    kind = null,
} = {}) {
    const raw = String(value ?? '');
    const name = raw.trim();
    if (!name) return `${noun} is required.`;
    if (name !== raw) return `${noun} cannot contain surrounding whitespace.`;
    if (name.length > PARTY_SUBASSET_NAME_MAX_LENGTH) {
        return `${noun} cannot be longer than ${PARTY_SUBASSET_NAME_MAX_LENGTH} characters.`;
    }
    const separator = name.indexOf('.');
    if (separator < 0) {
        const error = baseAssetError(name, noun);
        if (error) return error;
        if (kind === 'named' && NUMERIC_ASSET_PATTERN.test(name)) {
            return `${noun} must use 4 to 12 uppercase letters and cannot start with A.`;
        }
        if (kind === 'numeric' && !NUMERIC_ASSET_PATTERN.test(name)) {
            return `${noun} must be A followed by a numeric asset ID.`;
        }
        if (kind === 'subasset') return `${noun} must include a parent and child name.`;
        return null;
    }
    if (!allowSubasset) return `${noun} cannot contain a dot.`;
    if (kind === 'named' || kind === 'numeric') return `${noun} cannot contain a dot.`;
    const baseError = baseAssetError(name.slice(0, separator), 'Parent token');
    if (baseError) return baseError;
    const child = name.slice(separator + 1);
    if (!child || !SUBASSET_CHILD_PATTERN.test(child)) {
        return `${noun} child may use letters, numbers, periods, hyphens, underscores, @ and !.`;
    }
    return null;
}

export const PARTY_ISSUE_LOCKS = Object.freeze([Object.freeze({
    key: 'maxSupply',
    field: 'LOCK_MAX_SUPPLY',
    label: 'Lock future issuance',
    description: 'Prevent any additional units from ever being issued.',
    help: 'This permanently locks the token supply after this issuance.',
})]);

/** Build only fields the Counterparty-style issuance compose call accepts. */
export function partyIssueActionParams({
    tick,
    quantity,
    divisible,
    lock,
    description,
    mimeType,
    transferDestination,
    chainId,
}) {
    const params = {
        VERSION: '0',
        TICK: String(tick ?? '').trim(),
        DECIMALS: divisible ? '8' : '0',
    };
    const amount = String(quantity ?? '').trim();
    if (amount && /^\d+(?:\.\d+)?$/.test(amount)) params.MINT_SUPPLY = amount;
    if (lock) params.LOCK_MAX_SUPPLY = '1';
    const descriptionText = String(description ?? '').trim();
    if (descriptionText) params.DESCRIPTION = descriptionText;
    const descriptionMimeType = String(mimeType ?? '').trim();
    if (descriptionMimeType && partyIssueSupportsMimeType(chainId)) {
        params.MIME_TYPE = descriptionMimeType;
    }
    const destination = String(transferDestination ?? '').trim();
    if (destination) params.TRANSFER = destination;
    return params;
}
