// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest';

import {
    fundingAmountForCoin,
    RBTC_FUNDING_BUDGET,
    resetFundingBudget,
} from './fundingAmount.js';

describe('fundingAmountForCoin', () => {
    beforeEach(() => resetFundingBudget());

    it('preserves a Bitcoin amount within the measured run budget', () => {
        expect(fundingAmountForCoin(12.3, 'RBTC')).toBe(12.3);
    });

    it('preserves smaller Bitcoin amounts and accumulates them', () => {
        expect(fundingAmountForCoin(0.12345678, 'RBTC')).toBe(0.12345678);
        expect(fundingAmountForCoin(1, 'RBTC')).toBe(1);
    });

    it('refuses the request that would cross the run budget', () => {
        expect(fundingAmountForCoin(RBTC_FUNDING_BUDGET - 1, 'RBTC'))
            .toBe(RBTC_FUNDING_BUDGET - 1);
        expect(() => fundingAmountForCoin(2, 'RBTC'))
            .toThrow(`after ${RBTC_FUNDING_BUDGET - 1} BTC of ${RBTC_FUNDING_BUDGET} BTC reserved`);
    });

    it('does not charge other regtest chains against the Bitcoin budget', () => {
        expect(fundingAmountForCoin(1000, 'RDOGE')).toBe(1000);
        expect(fundingAmountForCoin(RBTC_FUNDING_BUDGET, 'RBTC')).toBe(RBTC_FUNDING_BUDGET);
    });

    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, '1'])(
        'rejects invalid amount %j before reaching the miner',
        (amount) => {
            expect(() => fundingAmountForCoin(amount, 'RBTC'))
                .toThrow('funding amount must be a positive finite number');
        },
    );
});
