// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const RBTC_FUNDING_BUDGET = 60;

let rbtcFundingReserved = 0;

/**
 * Bound one Bitcoin regtest run. An accidental loop or inflated fixture fails
 * before it can drain the shared miner.
 */
export function fundingAmountForCoin(requested, coin) {
    if (typeof requested !== 'number' || !Number.isFinite(requested) || requested <= 0) {
        throw new TypeError('funding amount must be a positive finite number');
    }
    if (coin !== 'RBTC') return requested;

    const next = rbtcFundingReserved + requested;
    if (next > RBTC_FUNDING_BUDGET) {
        throw new RangeError(`Bitcoin regtest funding budget exceeded: requested ${requested} BTC `
            + `after ${rbtcFundingReserved} BTC of ${RBTC_FUNDING_BUDGET} BTC reserved`);
    }
    rbtcFundingReserved = next;
    return requested;
}

export function resetFundingBudget() {
    rbtcFundingReserved = 0;
}
