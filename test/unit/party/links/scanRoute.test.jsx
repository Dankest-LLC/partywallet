// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment jsdom

import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const scanner = vi.hoisted(() => ({ onFrame: null }));

vi.mock('@xchain-wallet/core/ui', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        QrScanner: ({ onFrame }) => {
            scanner.onFrame = onFrame;
            return null;
        },
    };
});

import { ScanRoute } from '../../../../packages/core/src/shared/routes/ScanRoute.jsx';

const BITCOIN_ADDRESS = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';
const DOGECOIN_ADDRESS = 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ';

afterEach(() => cleanup());

describe('FreeWallet camera payment links', () => {
    it.each([
        {
            scheme: 'bitcoin',
            input: `bitcoin:${BITCOIN_ADDRESS}?amount=0.5&message=Pay%20now`,
            outcome: {
                address: BITCOIN_ADDRESS,
                amount: '0.5',
                chainId: 'bitcoin-mainnet',
                memo: 'Pay now',
            },
        },
        {
            scheme: 'counterparty',
            input: `counterparty:${BITCOIN_ADDRESS}?amount=0.5&asset=XCP&memo=invoice&message=Pay%20now`,
            outcome: {
                address: BITCOIN_ADDRESS,
                amount: '0.5',
                tick: 'XCP',
                chainId: 'bitcoin-mainnet',
                memo: 'invoice',
                requestMessage: 'Pay now',
            },
        },
        {
            scheme: 'dogecoin',
            input: `dogecoin:${DOGECOIN_ADDRESS}?amount=0.5&message=Pay%20now`,
            outcome: {
                address: DOGECOIN_ADDRESS,
                amount: '0.5',
                chainId: 'dogecoin-mainnet',
                memo: 'Pay now',
            },
        },
        {
            scheme: 'dogeparty',
            input: `dogeparty:${DOGECOIN_ADDRESS}?amount=0.5&asset=XDP&memo=invoice&message=Pay%20now`,
            outcome: {
                address: DOGECOIN_ADDRESS,
                amount: '0.5',
                tick: 'XDP',
                chainId: 'dogecoin-mainnet',
                memo: 'invoice',
                requestMessage: 'Pay now',
            },
        },
        {
            scheme: 'counterparty on regtest',
            input: 'counterparty:mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW?amount=0.5&asset=XCP',
            outcome: {
                address: 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW',
                amount: '0.5',
                tick: 'XCP',
                chainId: undefined,
            },
        },
        {
            scheme: 'dogeparty on regtest',
            input: 'dogeparty:mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4?amount=0.5&asset=XDP',
            outcome: {
                address: 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4',
                amount: '0.5',
                tick: 'XDP',
                chainId: 'dogecoin-regtest',
            },
        },
    ])('opens Send prefilled from a $scheme QR code', async ({ input, outcome }) => {
        const onClassified = vi.fn();
        render(<ScanRoute onClassified={onClassified} onBack={vi.fn()} />);

        await act(async () => {
            scanner.onFrame(input);
        });

        await waitFor(() => {
            expect(onClassified).toHaveBeenCalledOnce();
            expect(onClassified).toHaveBeenCalledWith(expect.objectContaining({
                kind: 'send',
                ...outcome,
            }));
        });
    });
});
