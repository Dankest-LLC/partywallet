// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { coinpayExpiryText } from '../../../../packages/core/src/market/coinpayExpiry.js';
import { evaluateObligation } from '../../../../packages/core/src/market/autopayPolicy.js';
import { classifyObligation } from '../../../../packages/core/src/market/obligationStatus.js';
import { obligationValidationError } from '../../../../packages/core/src/shared/routes/CoinpayForm.jsx';
import { partyCoinpayBlockDeadline } from '../../../../packages/party/src/coinpayDeadline.js';

const PAYER = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const PAYEE = 'tb1qtq9cp89ky23fdde8e69u7xdctz5h0qkucy0tdk';

function formError(expiration) {
    return obligationValidationError({
        selected: { chainId: 'bitcoin-testnet', address: PAYER, addr: { address: PAYER } },
        summary: { actionIndex: '900', payeeAddress: PAYEE, coinAmount: 500_000, expiration },
        descriptor: { coin: 'bitcoin', networkKind: 'testnet' },
        feePick: { mode: 'normal' },
        feeEstimate: { sats: 1_000 },
        feePerKb: null,
    });
}

function autopayScenario(expiration, tipHeight) {
    return {
        obligation: {
            action_index: '900', coin_amount: '0.005', expiration,
            block_index: 100, coinpay_status: 'pending_coinpay',
        },
        consent: {
            chainId: 'bitcoin-regtest', autopay: true, payments: [],
            orderActionIndex: '500', giveCoinAmount: '0.05', getAmount: '1000',
        },
        matchRow: {
            action_index: '900', give_action_index: '600', get_action_index: '500',
            give_amount: '0.005', get_amount: '100', settlement_type: 'coinpay',
            status: 'pending_coinpay',
        },
        tipHeight,
        nowSeconds: 1_800_000_000,
        alreadyAttempted: false,
    };
}

describe('PartyWallet CoinPay block deadlines', () => {
    it('lists the chain-enforced deadline and lets the form continue before it', () => {
        const deadline = partyCoinpayBlockDeadline(120, 110, 600);
        expect(coinpayExpiryText(deadline)).toBe('Block 120');
        expect(classifyObligation(deadline)).toMatchObject({
            state: 'open', secondsLeft: 6_000, estimated: true,
        });
        expect(formError(deadline)).toBe(null);
    });

    it('refuses the form and policy once the expiry block is reached', () => {
        const deadline = partyCoinpayBlockDeadline(120, 120, 600);
        expect(classifyObligation(deadline).state).toBe('expired');
        expect(formError(deadline)).toContain('payment window has expired');
        expect(evaluateObligation(autopayScenario(deadline, 120)))
            .toEqual({ action: 'skip', reason: 'expired' });
    });

    it('lets auto pay pick up a depth-confirmed match outside the block cutoff', () => {
        const deadline = partyCoinpayBlockDeadline(120, 101, 600);
        expect(evaluateObligation(autopayScenario(deadline, 101)))
            .toEqual({ action: 'pay', reason: 'ok', payAmountBase: '500000' });
    });
});
