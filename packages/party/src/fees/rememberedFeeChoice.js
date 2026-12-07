// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import {
    resolveFeeUnit,
    settingsCustomToDisplayRate,
} from '../../../core/src/flows/feeEstimate.js';

const PRESET_MODES = new Set(['low', 'normal', 'fast']);

/**
 * A custom settings rate is persisted as an integer number of smallest units
 * per kilobyte. Zero and malformed legacy values cannot price a transaction.
 */
export function isValidRememberedCustomFeeRate(value) {
    return Number.isSafeInteger(value) && value > 0;
}

/**
 * Turn one persisted fee profile into safe picker state for a newly opened
 * form. An invalid Custom profile falls back to Normal instead of restoring a
 * choice that Review must refuse.
 */
export function rememberedFeeChoice(entry, descriptor) {
    const strategy = entry?.strategy ?? descriptor?.feeStrategy?.defaultStrategy ?? 'normal';
    if (strategy === 'custom') {
        if (!isValidRememberedCustomFeeRate(entry?.customSatsPerKb)) return { mode: 'normal' };
        const customRate = settingsCustomToDisplayRate(
            resolveFeeUnit(descriptor),
            entry.customSatsPerKb,
        );
        return Number.isFinite(customRate) && customRate > 0
            ? { mode: 'custom', customRate }
            : { mode: 'normal' };
    }
    return { mode: PRESET_MODES.has(strategy) ? strategy : 'normal' };
}

/** Sanitize transient picker state carried between forms or picker pages. */
export function restoredFeeSelection(selection) {
    if (PRESET_MODES.has(selection?.mode)) return { mode: selection.mode };
    const customRate = Number(selection?.customRate);
    return selection?.mode === 'custom' && Number.isFinite(customRate) && customRate > 0
        ? { mode: 'custom', customRate }
        : { mode: 'normal' };
}

/** Keep a valid prior Custom rate when selecting Custom, otherwise seed it. */
export function rememberedCustomRateOr(entryRate, seedRate) {
    return isValidRememberedCustomFeeRate(entryRate) ? entryRate : seedRate;
}
