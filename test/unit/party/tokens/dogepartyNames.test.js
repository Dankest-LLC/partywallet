// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import { ConfirmActionModal } from '../../../../packages/core/src/shared/components/ConfirmActionModal.jsx';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const SOURCE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const ASSET = 'A7697262022458764950';
const LONGNAME = 'PWDPNAMED.SUBDP';

const issuance = fixture('create-issuance.json').response;
const previous = fixture('getrawtransaction-order.json').response;

class LocalSdk {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function fixture(name) {
    return JSON.parse(readFileSync(resolve(
        process.cwd(), 'test', 'fixtures', 'dogeparty', name,
    ), 'utf8'));
}

function json(result) {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 'fixture', result }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function dogepartySdk(fetch) {
    vi.stubGlobal('fetch', fetch);
    return createPartySdkFactory(LocalSdk)({
        network: 'dogecoin-regtest',
        explorerUrl: 'https://dogeparty.example/rpc/',
    });
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('Dogeparty application token reads', () => {
    it('enriches the node balance and owned-token paths with the subasset long name', async () => {
        const methods = [];
        const sdk = dogepartySdk(vi.fn(async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            methods.push(body.method);
            if (body.method === 'get_balances') {
                return json([{ address: SOURCE, asset: ASSET, quantity: 10, divisible: false }]);
            }
            if (body.method === 'get_issuances') {
                return json([{
                    asset: ASSET,
                    issuer: SOURCE,
                    quantity: 10,
                    divisible: false,
                    locked: false,
                }]);
            }
            if (body.method === 'get_asset_info') {
                return json([{
                    asset: ASSET,
                    asset_longname: LONGNAME,
                    issuer: SOURCE,
                    quantity: 10,
                    divisible: false,
                }]);
            }
            throw new Error(`Unexpected Dogeparty request: ${body.method}`);
        }));

        await expect(sdk.getBalances(SOURCE)).resolves.toMatchObject({
            data: [{ tick: ASSET, displayName: LONGNAME }],
        });
        await expect(sdk.getTokens(SOURCE, 'address')).resolves.toMatchObject({
            data: [{ tick: LONGNAME }],
        });
        // Ownership re-reads asset info so a recent transfer cannot reuse cached metadata.
        expect(methods.filter((method) => method === 'get_asset_info')).toHaveLength(2);
    });
});

describe('Dogeparty application fee reads', () => {
    it('carries the composed issuance fee through preflight into confirmation', async () => {
        const sdk = dogepartySdk(vi.fn(async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            if (body.method === 'create_issuance') return json(issuance.result);
            if (body.method === 'getrawtransaction') return json(previous.result);
            throw new Error(`Unexpected Dogeparty request: ${body.method}`);
        }));
        const actionData = {
            action: 'ISSUE',
            params: {
                VERSION: '0',
                TICK: 'PWFIXTURE',
                DECIMALS: '8',
                MINT_SUPPLY: '1',
                DESCRIPTION: 'fixture reissuance',
            },
        };
        const composed = await sdk.party.composeAction('issuance', {
            actionData,
            sourceAddress: SOURCE,
            publicKey: PUBLIC_KEY,
            change: SOURCE,
            feePerKb: 1_000_000,
        });
        expect(composed.actionString).toEqual(expect.any(String));
        const report = await sdk.preflight(composed.actionString, { source: SOURCE });

        expect(report).toMatchObject({
            verdict: 'pass',
            quote: { supported: true, valid: true, xchainFee: '0.5' },
        });

        render(React.createElement(ConfirmActionModal, {
            phase: 'ready',
            composed: { ...composed, action: 'ISSUE', chainId: 'dogecoin-regtest' },
            report,
            reportLoading: false,
            acknowledged: new Set(),
            onAcknowledge: () => {},
            canApprove: true,
            onApprove: vi.fn(),
            onReject: vi.fn(),
            decoded: { summary: 'Issue PWFIXTURE', details: [], warnings: [] },
            chainLabel: 'Dogecoin',
            credentials: React.createElement('input', { 'aria-label': 'Password' }),
            credentialsReady: true,
            nativeTicker: 'DOGE',
        }));

        const protocolFee = screen.getByTestId('confirm-fee-protocol');
        expect(protocolFee).toHaveTextContent('0.5 XDP');
        expect(protocolFee).not.toHaveTextContent('Not known yet');
    });
});
