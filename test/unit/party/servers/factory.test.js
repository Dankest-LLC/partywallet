// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';

class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet custom protocol servers', () => {
    it('uses only the custom Counterparty host', async () => {
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            requested.push(String(input));
            return json({
                result: [{
                    asset: 'XCP',
                    quantity: 100000000,
                    quantity_normalized: '1.00000000',
                    asset_info: { divisible: true },
                }],
                result_count: 1,
            });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-mainnet',
            explorerUrl: 'https://counterparty.example/api',
        });

        await expect(sdk.getBalances('1CounterpartyFixture')).resolves.toMatchObject({ total: 1 });
        await expect(sdk.getStatus()).resolves.toEqual({});
        expect(requested).toHaveLength(2);
        expect(requested.every((url) => new URL(url).origin === 'https://counterparty.example')).toBe(true);
    });

    it('uses the custom Dogeparty host as JSON-RPC and bypasses Tokenscan', async () => {
        const requested = [];
        const methods = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requested.push(String(input));
            const body = JSON.parse(String(init?.body));
            methods.push(body.method);
            return json({
                jsonrpc: '2.0',
                id: body.id,
                result: [{
                    address: 'DPartyFixture',
                    asset: 'XDP',
                    quantity: 250000000,
                    divisible: true,
                }],
            });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-mainnet',
            explorerUrl: 'https://dogeparty.example/rpc',
        });

        const balances = await sdk.getBalances('DPartyFixture');
        expect(balances.data).toEqual(expect.arrayContaining([
            expect.objectContaining({ tick: 'XDP', amount: '2.50000000' }),
        ]));
        expect(methods).toEqual(['get_balances']);
        expect(requested.every((url) => new URL(url).origin === 'https://dogeparty.example')).toBe(true);
        expect(requested.some((url) => url.includes('tokenscan'))).toBe(false);
    });

    it('rebuilds immediately and falls back to descriptor defaults after an override is cleared', async () => {
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            requested.push(String(input));
            return json({ result: [], result_count: 0 });
        }));
        const registry = new SDKRegistry({
            chainRegistry: defaultRegistry(),
            sdkFactory: createPartySdkFactory(LocalXChainSDK),
            rateLimiter: null,
        });
        registry.applyEndpointOverridesFromSettings({
            sdkEndpoints: {
                'bitcoin-mainnet': {
                    explorerUrl: 'https://counterparty.example/api',
                    encoderUrl: '',
                    hubUrl: '',
                    custom: true,
                },
            },
        });
        const customSdk = registry.get('bitcoin-mainnet');
        await customSdk.getBalances('1CounterpartyFixture');
        expect(new URL(requested.at(-1)).origin).toBe('https://counterparty.example');

        const applied = registry.applyEndpointOverridesFromSettings({
            sdkEndpoints: {
                'bitcoin-mainnet': {
                    explorerUrl: 'https://cp20-api.tokenscan.io:4001',
                    encoderUrl: '',
                    hubUrl: '',
                    custom: false,
                },
            },
        });
        const defaultSdk = registry.get('bitcoin-mainnet');
        await defaultSdk.getBalances('1CounterpartyFixture');

        expect(applied.changed).toEqual(['bitcoin-mainnet']);
        expect(defaultSdk).not.toBe(customSdk);
        expect(new URL(requested.at(-1)).origin).toBe('https://cp20-api.tokenscan.io:4001');
    });
});
