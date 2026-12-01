// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const BLOCK_DEADLINE_KIND = 'party-block';

function positiveInteger(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

/** Preserve a protocol match deadline as the absolute block the chain enforces. */
export function partyCoinpayBlockDeadline(height, tipHeight, blockSeconds) {
    const block = positiveInteger(height);
    if (block === null) return null;
    return Object.freeze({
        kind: BLOCK_DEADLINE_KIND,
        height: block,
        tipHeight: positiveInteger(tipHeight),
        blockSeconds: positiveInteger(blockSeconds),
    });
}

/** Return the validated block deadline fields, or null for an upstream timestamp. */
export function partyCoinpayBlockDeadlineOf(value) {
    if (!value || typeof value !== 'object' || value.kind !== BLOCK_DEADLINE_KIND) return null;
    const height = positiveInteger(value.height);
    if (height === null) return null;
    return {
        height,
        tipHeight: positiveInteger(value.tipHeight),
        blockSeconds: positiveInteger(value.blockSeconds),
    };
}

/** Render a block deadline without presenting its cadence estimate as chain fact. */
export function partyCoinpayExpiryText(value) {
    const deadline = partyCoinpayBlockDeadlineOf(value);
    return deadline ? `Block ${deadline.height.toLocaleString()}` : null;
}

/** Classify a block deadline against a caller-supplied or observed chain height. */
export function classifyPartyCoinpayDeadline(value, currentHeight) {
    const deadline = partyCoinpayBlockDeadlineOf(value);
    if (!deadline) return null;
    const tip = positiveInteger(currentHeight) ?? deadline.tipHeight;
    if (tip === null) return { state: 'open', secondsLeft: null, estimated: true };
    const blocksLeft = deadline.height - tip;
    if (blocksLeft <= 0) {
        return {
            state: 'expired',
            secondsLeft: deadline.blockSeconds ? blocksLeft * deadline.blockSeconds : null,
            estimated: true,
        };
    }
    const secondsLeft = deadline.blockSeconds ? blocksLeft * deadline.blockSeconds : null;
    return {
        state: secondsLeft !== null && secondsLeft <= 30 * 60 ? 'at-risk' : 'open',
        secondsLeft,
        estimated: true,
    };
}

/** Give a scoped signer a conservative wall-clock bound for a block deadline. */
export function partyCoinpayDeadlineUnix(value, nowSeconds, currentHeight) {
    const classified = classifyPartyCoinpayDeadline(value, currentHeight);
    if (!classified || classified.secondsLeft === null) return null;
    const now = Number(nowSeconds);
    if (!Number.isFinite(now)) return null;
    return Math.floor(now + Math.max(0, classified.secondsLeft));
}
