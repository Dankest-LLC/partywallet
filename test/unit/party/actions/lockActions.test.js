// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const CP_SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const DOGE_SOURCE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const TICK = 'PWFIXTURE';

class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function fixture(path) {
    return JSON.parse(readFileSync(new URL(`../../../fixtures/${path}`, import.meta.url), 'utf8'));
}

function json(body) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function composeOptions(actionData, sourceAddress) {
    return {
        actionData,
        sourceAddress,
        publicKey: PUBLIC_KEY,
        change: sourceAddress,
        feePerKb: 1000,
    };
}

function counterpartySdk(calls, assetInfo = {}) {
    const composeFixture = fixture('counterparty/compose/issuance.json').response;
    const baseAssetInfo = fixture('counterparty/query/asset-info.json');
    const previousTransaction = fixture('dogeparty/getrawtransaction-order.json').response;
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = new URL(String(input));
        calls.push(url);
        if (url.pathname.startsWith('/v2/bitcoin/transactions/')) return json(previousTransaction);
        if (url.pathname === `/v2/assets/${TICK}`) {
            return json({ result: { ...baseAssetInfo, asset: TICK, divisible: true, ...assetInfo } });
        }
        if (url.pathname.endsWith('/compose/issuance')) return json(composeFixture);
        throw new Error(`Unexpected Counterparty request: ${url.pathname}`);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'bitcoin-testnet',
        explorerUrl: 'https://counterparty.example',
    });
}

function dogepartySdk(calls, assetInfo = {}) {
    const composeFixture = fixture('dogeparty/create-issuance.json').response;
    const baseAssetInfo = fixture('dogeparty/get-asset-info.json').response.result
        .find((row) => row.asset === TICK);
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        const body = JSON.parse(String(init?.body));
        calls.push({ url: String(input), body });
        if (body.method === 'get_asset_info') {
            return json({ result: [{ ...baseAssetInfo, ...assetInfo }] });
        }
        if (body.method === 'create_issuance') return json(composeFixture);
        throw new Error(`Unexpected Dogeparty request: ${body.method}`);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'dogecoin-testnet',
        explorerUrl: 'https://dogeparty.example/rpc',
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet description lock composition', () => {
    it.each(['0', '3'])('composes Counterparty ISSUE v%s as the protocol lock issuance', async (version) => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE',
            params: { VERSION: version, TICK, LOCK_DESCRIPTION: '1' },
        }, CP_SOURCE));

        const compose = calls.find((url) => url.pathname.endsWith('/compose/issuance'));
        expect(compose.pathname).toBe(`/v2/addresses/${CP_SOURCE}/compose/issuance`);
        expect(Object.fromEntries(compose.searchParams)).toMatchObject({
            asset: TICK,
            quantity: '0',
            description: 'LOCK_DESCRIPTION',
        });
        expect(compose.searchParams.has('transfer_destination')).toBe(false);
    });

    it.each(['0', '3'])('refuses Dogeparty ISSUE v%s with a protocol-specific explanation', async (version) => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await expect(sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE',
            params: { VERSION: version, TICK, LOCK_DESCRIPTION: '1' },
        }, DOGE_SOURCE))).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            message: 'Dogeparty has no description lock',
        });
        expect(calls).toEqual([]);
    });

    it('omits the locked description when locking supply after a description lock', async () => {
        const calls = [];
        const description = 'PartyWallet proof named asset';
        const sdk = counterpartySdk(calls, { description, description_locked: true });

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE',
            params: { VERSION: '3', TICK, LOCK_MAX_SUPPLY: '1' },
        }, CP_SOURCE));

        const compose = calls.find((url) => url.pathname.endsWith('/compose/issuance'));
        expect(Object.fromEntries(compose.searchParams)).toMatchObject({
            asset: TICK,
            quantity: '0',
            lock: 'true',
        });
        expect(compose.searchParams.has('description')).toBe(false);
    });
});

describe('PartyWallet token lock state', () => {
    it.each([
        ['Counterparty', counterpartySdk, { locked: true, description_locked: true }, true],
        ['Dogeparty', dogepartySdk, { locked: true, description_locked: true }, false],
    ])('maps %s protocol locks to the upstream Lock form', async (
        _protocol, sdkFactory, assetInfo, expectedDescription,
    ) => {
        const sdk = sdkFactory([], assetInfo);

        const token = await sdk.getToken(TICK);

        expect(token.locks).toMatchObject({
            max_supply: true,
            max_mint: true,
            mint: true,
            mint_supply: true,
            description: expectedDescription,
        });
        expect(token.supply.max).toBe(token.supply.current);
    });
});
