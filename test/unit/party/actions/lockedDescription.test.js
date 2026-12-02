// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { composePartyActionForConfirm } from '../../../../packages/party/src/sdk/partyActions.js';

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const NEW_OWNER = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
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

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function lockedDescriptionSdk(composeRequests) {
    const assetInfo = fixture('counterparty/query/asset-info.json');
    const composeFixture = fixture('counterparty/compose/issuance.json').response;
    const previousTransaction = fixture('dogeparty/getrawtransaction-order.json').response;
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = new URL(String(input));
        if (url.pathname.startsWith('/v2/bitcoin/transactions/')) return json(previousTransaction);
        if (url.pathname === `/v2/assets/${TICK}`) {
            return json({ result: { ...assetInfo, asset: TICK, divisible: true, description_locked: true } });
        }
        if (url.pathname.endsWith('/compose/issuance')) {
            composeRequests.push(url);
            if (url.searchParams.has('description')) {
                return json({ error: "['Cannot update a locked description']" }, 400);
            }
            return json(composeFixture);
        }
        throw new Error(`Unexpected Counterparty request: ${url.pathname}`);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'bitcoin-testnet',
        explorerUrl: 'https://counterparty.example',
    });
}

async function composeFromAppPath(sdk, actionData) {
    return composePartyActionForConfirm({
        sdk,
        actionData,
        encoderOpts: {
            pubkey: PUBLIC_KEY,
            change: SOURCE,
            feePerKb: 1000,
            customOutputs: [],
        },
        source: SOURCE,
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('Counterparty issuance after a description lock', () => {
    it.each([
        ['locks supply', { VERSION: '3', TICK, LOCK_MAX_SUPPLY: '1' }],
        ['transfers ownership', { VERSION: '0', TICK, TRANSFER: NEW_OWNER }],
    ])('%s without sending a description update', async (_label, params) => {
        const composeRequests = [];
        const sdk = lockedDescriptionSdk(composeRequests);

        await expect(composeFromAppPath(sdk, { action: 'ISSUE', params })).resolves.toBeTruthy();

        expect(composeRequests).toHaveLength(1);
        expect(composeRequests[0].searchParams.has('description')).toBe(false);
    });
});
