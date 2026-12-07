// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { buildExpectedOutputs, checkOutputSet } from '../../../../packages/core/src/flows/confirmChecks.js';
import { composeActionForConfirm } from '../../../../packages/core/src/flows/composeActionForConfirm.js';
import { composeForConfirm } from '../../../../packages/core/src/flows/composeForConfirm.js';
import { confirmHeadline, decodedFacts } from '../../../../packages/core/src/shared/utils/confirmStandardModel.js';
import { actionDisplayLabel } from '../../../../packages/core/src/shared/utils/actionDisplayLabel.js';
import { adaptXChainSDK } from '../../../../packages/core/src/sdk/defaultFactory.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';
import { SoftwareSigner } from '../../../../packages/core/src/signers/SoftwareSigner.js';
import { encodeWif } from '../../../../packages/core/src/crypto/wif.js';
import { submitFailureMessage } from '../../../../packages/core/src/shared/utils/submitFailureMessage.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { createPartySendService } from '../../../../packages/party/src/sdk/partySend.js';
import { dogepartyDescriptor } from '../../../../packages/protocol-dogeparty/src/descriptor.ts';
import { dogepartyToWalletAddress } from '../../../../packages/protocol-dogeparty/src/addressVersion.ts';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const bitcoin = require('bitcoinjs-lib');
const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, '..', '..', '..', 'fixtures');

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const PRIVATE_KEY = Uint8Array.from([...new Uint8Array(31), 1]);
const CP_SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const CP_DISPENSER = 'tb1qtq9cp89ky23fdde8e69u7xdctz5h0qkucy0tdk';
const DOGE_SOURCE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const DOGE_DESTINATION = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const CORE_DOGE_SOURCE = 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4';
const OFFER_HASH = '7ec284bc09243d48d8a2167f9fc9d4491f6fd5dabf7700fac11c083bcd23e3e9';
const MATCH_ID = `${'11'.repeat(32)}_${'22'.repeat(32)}`;
const UTXO = `${'33'.repeat(32)}:1`;
const PROOF_BROADCAST_TEXT = 'PartyWallet proof broadcast 40 bytes ok';
const PROOF_BROADCAST_RAW = '0200000001f6f776a5485c04f7c8a8ee39ba690a1a93bf4a22eee11d241fabaf86a4df7c000100000000ffffffff020000000000000000496a470fea4158d7cc4b983fac661a1be1bb713f9dad7ed7f46d5b44f53849906d6a7b2dd0d094b42715921207d919ace39d8ce3210ddbf3a91b1c828b165ae72d228929197d1f3969f8cad4f50500000000160014f21653b26e5549beacbc7e9c76f032d5b077fd3800000000';
const PROOF_BROADCAST_PSBT = 'cHNidP8BAKQCAAAAAfb3dqVIXAT3yKjuObppChqTv0oi7uEdJB+rr4ak33wAAQAAAAD/////AgAAAAAAAAAASWpHD+pBWNfMS5g/rGYaG+G7cT+drX7X9G1bRPU4SZBtanst0NCUtCcVkhIH2Rms452M4yEN2/OpGxyCixZa5y0iiSkZfR85afjK1PUFAAAAABYAFPIWU7JuVUm+rLx+nHbwMtWwd/04AAAAAAAAAAA=';
const PROOF_DOGE_PUBLIC_KEY = '02d1d21df59ab1636da662342606ddd71e0b8ec5ba356f6aabbf3967b2857b23e9';
const PROOF_DOGE_BROADCAST_TEXT = 'PartyWallet proof broadcast message that is longer than fifty-two bytes: abcdefghij';
const PROOF_DOGE_BROADCAST_RAW = '0100000004239372a6a9bc1983a533246ed74071aa490a182f7961dc167ebe37d997cc8be2010000001976a914f21653b26e5549beacbc7e9c76f032d5b077fd3888acffffffffc703b40345d6a16c6162415432654ff6338073aa1a9a1e6531ca2b13e43fee6c010000001976a914f21653b26e5549beacbc7e9c76f032d5b077fd3888acffffffff439dd3e13a0f2f8ef768da4dc132d0dcbbefdf5a15f2a39f0f79493de95b5c2b010000001976a914f21653b26e5549beacbc7e9c76f032d5b077fd3888acffffffff0b3a87fe036cf3d68a7a6363ec308c037617d81b732ca7a56de709cb010989a2010000001976a914f21653b26e5549beacbc7e9c76f032d5b077fd3888acffffffff0340420f00000000006951210366a0929e1d1ad21798d883fa526dc08fabbbddc75a24872c0d07ec9da7328d0a2103cb2a9f23c3d4c5c0d70934ccf2e398ab36d4df0f4e675c3a1e21499404f3b39a2102d1d21df59ab1636da662342606ddd71e0b8ec5ba356f6aabbf3967b2857b23e953ae40420f00000000006951210263a092a0027d260b8749f0da3e02aee8cec6bff36115887e1f17dd88b2739cbd2102c865cf33d5cfc6938f5b3acff5e49cbe259cdb003d143d5d7b21499404f3b3562102d1d21df59ab1636da662342606ddd71e0b8ec5ba356f6aabbf3967b2857b23e953ae8013d202470000001976a914f21653b26e5549beacbc7e9c76f032d5b077fd3888ac00000000';

class LocalXChainSDK {
    constructor() {
        this.wallet = {
            deriveAddress: vi.fn(),
            signPsbt: vi.fn(),
            decomposePsbt: vi.fn(),
            txidOf: vi.fn(),
            validateAddress: vi.fn(),
        };
        this.auth = {};
    }
}

function fixture(path) {
    return JSON.parse(readFileSync(join(fixtures, path), 'utf8'));
}

const previous = fixture('dogeparty/getrawtransaction-order.json').response;
const cpFixtures = Object.fromEntries([
    'issuance', 'destroy', 'broadcast', 'dividend', 'sweep', 'dispenser',
    'dispense', 'order', 'cancel', 'mpma', 'fairminter', 'fairmint', 'attach',
].map((name) => [name, fixture(`counterparty/compose/${name}.json`).response]));
for (const name of ['detach', 'movetoutxo', 'btcpay']) cpFixtures[name] = cpFixtures.broadcast;
const dogeFixtures = Object.fromEntries([
    'issuance', 'destroy', 'broadcast', 'dividend', 'sweep', 'dispenser',
    'order', 'cancel',
].map((name) => [name, fixture(`dogeparty/create-${name}.json`).response]));
dogeFixtures.dispense = fixture('dogeparty/create-send.json').response;
dogeFixtures.mpma = fixture('dogeparty/create-send.json').response;
dogeFixtures.btcpay = fixture('dogeparty/create-dogepay.json').response;
cpFixtures.dividend = cpFixtures.broadcast;
cpFixtures.cancel = cpFixtures.broadcast;

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function composeOptions(actionData, source) {
    return {
        actionData,
        sourceAddress: source,
        publicKey: PUBLIC_KEY,
        change: source,
        feePerKb: 1000,
    };
}

function counterpartySdk(calls, options = {}) {
    const opreturnSizeError = options.opreturnSizeError === true
        ? 'One `OP_RETURN` output per transaction'
        : options.opreturnSizeError;
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = new URL(String(input));
        calls.push(url);
        if (url.pathname.includes('/v2/bitcoin/transactions/')) return json(previous);
        if (url.pathname.startsWith('/v2/assets/') && url.pathname.endsWith('/fairminters')) {
            return json({ result: options.fairminters ?? [options.fairminter ?? {
                asset: 'PWFIXTURE', price: 100_000_000, quantity_by_price: 100_000_000,
                max_mint_per_tx: 20_000_000_000, divisible: true,
                asset_info: { divisible: true }, status: 'open',
            }] });
        }
        if (url.pathname.startsWith('/v2/utxos/') && url.pathname.endsWith('/balances')) {
            return json({ result: [{
                asset: 'PWFIXTURE', quantity: 500_000_000,
                quantity_normalized: '5', asset_info: { divisible: true },
            }] });
        }
        if (url.pathname.endsWith('/orders')) {
            return json({ result: [{ action_index: '9', tx_hash: OFFER_HASH }] });
        }
        if (url.pathname.endsWith('/order_matches')) {
            return json({ result: [{
                action_index: '9', order_match_id: MATCH_ID,
                tx0_address: CP_SOURCE, tx1_address: CP_DISPENSER,
                forward_asset: 'BTC', forward_quantity: 50_000_000,
                forward_quantity_normalized: '0.50000000', backward_asset: 'PWFIXTURE',
            }] });
        }
        if (url.pathname.endsWith('/dispensers')) {
            return json({ result: [{
                action_index: '9', asset: 'PWFIXTURE', source: CP_SOURCE,
                give_quantity: 100_000_000, satoshirate: 1234, oracle_address: CP_SOURCE,
            }] });
        }
        if (url.pathname.startsWith('/v2/assets/')) {
            return json({ result: { asset: 'PWFIXTURE', divisible: true } });
        }
        const match = /\/compose\/([^/]+)$/.exec(url.pathname);
        if (match && opreturnSizeError
            && url.searchParams.get('encoding') === 'opreturn') {
            return json({ error: opreturnSizeError }, 400);
        }
        if (match && options.composeError) return json({ error: options.composeError }, 400);
        if (!match || !cpFixtures[match[1]]) return json({ error: 'unexpected request' }, 400);
        return json(cpFixtures[match[1]]);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'bitcoin-testnet',
        explorerUrl: 'https://counterparty.example',
    });
}

function dogepartySdk(calls, network = 'dogecoin-testnet') {
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        const body = JSON.parse(String(init?.body));
        calls.push({ url: String(input), body });
        if (body.method === 'getrawtransaction') return json(previous);
        if (body.method === 'get_asset_info') {
            return json({ result: [{ asset: body.params.assets[0], divisible: true }] });
        }
        if (body.method === 'get_orders') {
            return json({ result: [{ action_index: '9', tx_hash: OFFER_HASH }] });
        }
        if (body.method === 'get_order_matches') {
            return json({ result: [{
                id: MATCH_ID, tx0_hash: '11'.repeat(32), tx1_hash: '22'.repeat(32),
                tx0_address: DOGE_SOURCE, tx1_address: DOGE_DESTINATION,
                forward_asset: 'DOGE', forward_quantity: 50_000_000,
                forward_quantity_normalized: '0.50000000', backward_asset: 'PWFIXTURE',
            }] });
        }
        if (body.method === 'get_dispensers') {
            return json({ result: [{
                action_index: '9', asset: 'PWFIXTURE', source: DOGE_SOURCE,
                give_quantity: 100_000_000, satoshirate: 1234, oracle_address: DOGE_SOURCE,
            }] });
        }
        const action = body.method === 'create_send'
            ? (Array.isArray(body.params.asset) ? 'mpma' : 'dispense')
            : body.method === 'create_dogepay'
                ? 'btcpay'
                : body.method.replace('create_', '');
        if (!dogeFixtures[action]) return json({ error: 'unexpected request' }, 400);
        return json(dogeFixtures[action]);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network,
        explorerUrl: 'https://dogeparty.example/rpc',
    });
}

const CASES = [
    {
        name: 'new issuance',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
            MINT_SUPPLY: '1', DESCRIPTION: 'PartyWallet asset',
        } },
        expected: { asset: 'PWFIXTURE', quantity: 100000000, divisible: true, lock: false },
    },
    {
        name: 'subasset issuance',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PARENT.CHILD', DECIMALS: '0', MAX_SUPPLY: '5', MINT_SUPPLY: '5',
        } },
        expected: { asset: 'PARENT.CHILD', quantity: 5, divisible: false },
    },
    {
        name: 'issuance lock',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: { VERSION: '3', TICK: 'PWFIXTURE', LOCK_MINT: '1' } },
        expected: { asset: 'PWFIXTURE', quantity: 0, divisible: true, lock: true },
    },
    {
        name: 'supply reset issuance',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PWFIXTURE', MINT_SUPPLY: '4.5', RESET: '1',
        } },
        expected: { asset: 'PWFIXTURE', quantity: 450000000, divisible: true, reset: true },
    },
    {
        name: 'description update issuance',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: {
            VERSION: '1', TICK: 'PWFIXTURE', DESCRIPTION: 'Updated by PartyWallet',
        } },
        expected: {
            asset: 'PWFIXTURE', quantity: 0, divisible: true, description: 'Updated by PartyWallet',
        },
    },
    {
        name: 'ownership transfer issuance',
        route: 'issuance',
        actionData: { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PWFIXTURE', TRANSFER: DOGE_DESTINATION,
        } },
        expected: {
            asset: 'PWFIXTURE', quantity: 0, divisible: true, transfer_destination: DOGE_DESTINATION,
        },
    },
    {
        name: 'mint more',
        route: 'issuance',
        actionData: { action: 'MINT', params: { VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '2.5' } },
        expected: { asset: 'PWFIXTURE', quantity: 250000000, divisible: true },
    },
    {
        name: 'destroy',
        route: 'destroy',
        actionData: { action: 'DESTROY', params: { VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1', TAG: 'fixture' } },
        expected: { asset: 'PWFIXTURE', quantity: 100000000, tag: 'fixture' },
    },
    {
        name: 'broadcast',
        route: 'broadcast',
        actionData: { action: 'BROADCAST', params: {
            VERSION: '0', MESSAGE: 'PartyWallet fixture', VALUE: '12.5',
            FEE_FRACTION: '0.125', TIMESTAMP: '1700000123',
        } },
        expected: {
            timestamp: 1700000123, value: 12.5, fee_fraction: 0.125, text: 'PartyWallet fixture',
        },
    },
    {
        name: 'require memo preference',
        route: 'broadcast',
        actionData: { action: 'ADDRESS', params: {
            VERSION: '0', FEE_PREFERENCE: '2', REQUIRE_MEMO: '1',
            DISPENSER_PREFERENCE: '1', MEMO: '',
        } },
        expected: { timestamp: 1700000000, value: -1, fee_fraction: 0, text: 'options 1' },
    },
    {
        name: 'dividend',
        route: 'dividend',
        actionData: { action: 'DIVIDEND', params: {
            VERSION: '0', TICK: 'PWFIXTURE', DIVIDEND_TICK: 'XDP', AMOUNT: '0.01',
        } },
        expected: { asset: 'PWFIXTURE', dividend_asset: 'XDP', quantity_per_unit: 1000000 },
    },
    {
        name: 'sweep',
        route: 'sweep',
        actionData: { action: 'SWEEP', params: {
            VERSION: '0', DESTINATION: DOGE_DESTINATION, BALANCES: '1', OWNERSHIPS: '1',
            ORDERS: '0', SWAPS: '0', DISPENSERS: '0', MEMO: 'fixture sweep',
        } },
        expected: { destination: DOGE_DESTINATION, flags: 3, memo: 'fixture sweep' },
    },
    {
        name: 'dispenser open',
        route: 'dispenser',
        actionData: { action: 'DISPENSER', params: {
            VERSION: '0', GIVE_COIN: 'DOGE', GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
            GIVE_ESCROW: '2', GET_COIN: 'DOGE', GET_AMOUNT: '1',
        } },
        expected: {
            asset: 'PWFIXTURE', give_quantity: 100000000, escrow_quantity: 200000000,
            mainchainrate: 100000000, status: 0,
        },
    },
    {
        name: 'dispenser close',
        route: 'dispenser',
        actionData: { action: 'DISPENSER', params: { VERSION: '1', DISPENSER_ACTION_INDEX: '9' } },
        expected: {
            asset: 'PWFIXTURE', give_quantity: 0, escrow_quantity: 0, mainchainrate: 0, status: 10,
        },
    },
    {
        name: 'dispense',
        route: 'dispense',
        actionData: { action: 'DISPENSE', params: { DESTINATION: DOGE_DESTINATION, AMOUNT: '2' } },
        expected: { dispenser: DOGE_DESTINATION, quantity: 200000000 },
    },
    {
        name: 'order',
        route: 'order',
        actionData: { action: 'ORDER', params: {
            VERSION: '0', GIVE_COIN: 'DOGE', GIVE_TICK: 'XDP', GIVE_AMOUNT: '1',
            GET_COIN: 'DOGE', GET_TICK: '', GET_AMOUNT: '2', EXPIRATION: '100',
        } },
        expected: {
            give_asset: 'XDP', give_quantity: 100000000, get_asset: 'DOGE',
            get_quantity: 200000000, expiration: 100, fee_required: 0,
        },
    },
    {
        name: 'order cancel',
        route: 'cancel',
        actionData: { action: 'ORDER', params: { VERSION: '1', ORDER_ACTION_INDEX: '9' } },
        expected: { offer_hash: OFFER_HASH },
    },
];

beforeEach(() => {
    vi.setSystemTime(new Date('2023-11-14T22:13:20Z'));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe.each([
    ['Counterparty', counterpartySdk, CP_SOURCE],
    ['Dogeparty', dogepartySdk, DOGE_SOURCE],
])('%s PartyWallet action requests', (protocol, sdkFactory, source) => {
    it.each(CASES)('composes $name with the documented request shape', async ({ route, actionData, expected }) => {
        const calls = [];
        const sdk = sdkFactory(calls);
        const protocolActionData = structuredClone(actionData);
        if (protocol === 'Counterparty') {
            for (const key of ['DESTINATION', 'DISPENSER', 'TRANSFER']) {
                if (protocolActionData.params[key] === DOGE_DESTINATION) {
                    protocolActionData.params[key] = CP_SOURCE;
                }
            }
            for (const key of ['TICK', 'DIVIDEND_TICK', 'GIVE_TICK', 'GET_TICK']) {
                if (protocolActionData.params[key] === 'XDP') protocolActionData.params[key] = 'XCP';
            }
        }
        const capabilityAction = actionData.action === 'MINT'
            ? 'mint'
            : actionData.action === 'ORDER' && actionData.params.VERSION === '1'
                ? 'cancel'
                : actionData.action === 'DISPENSER' && actionData.params.VERSION === '1'
                    ? 'closeDispenser'
                    : route;

        const result = await sdk.party.composeAction(
            capabilityAction,
            composeOptions(protocolActionData, source),
        );

        expect(result.psbt).toMatch(/^70736274ff/);
        const protocolExpected = { ...expected };
        if (route === 'order') {
            protocolExpected.give_asset = protocol === 'Counterparty' ? 'XCP' : 'XDP';
            protocolExpected.get_asset = protocol === 'Counterparty' ? 'BTC' : 'DOGE';
        }
        if (route === 'dividend') {
            protocolExpected.dividend_asset = protocol === 'Counterparty' ? 'XCP' : 'XDP';
        }
        if (route === 'sweep') {
            protocolExpected.destination = protocol === 'Counterparty' ? CP_SOURCE : DOGE_DESTINATION;
        }
        if (protocolExpected.transfer_destination === DOGE_DESTINATION && protocol === 'Counterparty') {
            protocolExpected.transfer_destination = CP_SOURCE;
        }
        if (route === 'dispense' && protocol === 'Counterparty') {
            protocolExpected.dispenser = CP_SOURCE;
        }
        if (route === 'dispense' && protocol === 'Dogeparty') {
            delete protocolExpected.dispenser;
            protocolExpected.destination = DOGE_DESTINATION;
            protocolExpected.asset = 'DOGE';
        }
        if (protocol === 'Counterparty') {
            const compose = calls.find((url) => url.pathname.endsWith(`/compose/${route}`));
            expect(compose).toBeDefined();
            const actual = Object.fromEntries(compose.searchParams);
            expect(actual).toMatchObject(Object.fromEntries(
                Object.entries(protocolExpected).map(([key, value]) => [key, String(value)]),
            ));
        } else {
            const method = route === 'dispense' ? 'create_send' : `create_${route}`;
            const compose = calls.find(({ body }) => body.method === method);
            expect(compose?.body.params).toMatchObject(protocolExpected);
            for (const [key, value] of Object.entries(protocolExpected)) {
                if (typeof value === 'number') expect(typeof compose.body.params[key]).toBe('number');
            }
        }
        const urls = protocol === 'Counterparty'
            ? calls.map(String)
            : calls.map(({ url }) => url);
        expect(urls.every((url) => !url.includes('xchain.io'))).toBe(true);
    });
});

describe('PartyWallet action routing and capability gates', () => {
    it('keeps every Dogeparty reset issuance parameter in create_issuance', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE',
            params: {
                VERSION: '0',
                TICK: 'PWFIXTURE',
                DECIMALS: '0',
                MINT_SUPPLY: '15',
                RESET: '1',
                DESCRIPTION: 'Reset supply',
                TRANSFER: DOGE_DESTINATION,
                LOCK_MINT: '1',
            },
        }, DOGE_SOURCE));

        const request = calls.find(({ body }) => body.method === 'create_issuance');
        expect(request?.body.params).toMatchObject({
            source: DOGE_SOURCE,
            transfer_destination: DOGE_DESTINATION,
            asset: 'PWFIXTURE',
            quantity: 15,
            divisible: false,
            lock: true,
            reset: true,
            description: 'Reset supply',
        });
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE],
    ])('uses the descriptor-backed %s default order window', async (protocol, sdkFactory, source) => {
        const calls = [];
        const sdk = sdkFactory(calls);
        await sdk.party.composeAction('order', composeOptions({
            action: 'ORDER',
            params: {
                VERSION: '0', GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
                GET_TICK: '', GET_AMOUNT: '2',
            },
        }, source));

        const expiration = protocol === 'Counterparty'
            ? new URL(calls.find((url) => url.pathname.endsWith('/compose/order'))).searchParams.get('expiration')
            : calls.find(({ body }) => body.method === 'create_order').body.params.expiration;
        expect(Number(expiration)).toBe(8_064);
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, 65_535],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, 129_600],
    ])('accepts the measured %s order expiration cap and refuses one block more', async (
        _protocol, sdkFactory, source, cap,
    ) => {
        const actionData = { action: 'ORDER', params: {
            VERSION: '0', GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
            GET_TICK: '', GET_AMOUNT: '2', EXPIRATION: String(cap),
        } };
        const calls = [];
        const sdk = sdkFactory(calls);

        await expect(sdk.party.composeAction('order', composeOptions(actionData, source)))
            .resolves.toMatchObject({ psbt: expect.stringMatching(/^70736274ff/) });
        actionData.params.EXPIRATION = String(cap + 1);
        await expect(sdk.party.composeAction('order', composeOptions(actionData, source)))
            .rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED' });
    });

    it('signals replace-by-fee on every Counterparty input only when requested', async () => {
        const actionData = { action: 'BROADCAST', params: {
            VERSION: '0', MESSAGE: 'replaceable fixture',
        } };
        const final = await counterpartySdk([]).party.composeAction(
            'broadcast', composeOptions(actionData, CP_SOURCE),
        );
        const replaceable = await counterpartySdk([]).party.composeAction(
            'broadcast', { ...composeOptions(actionData, CP_SOURCE), rbf: true },
        );
        const sequences = (result) => bitcoin.Psbt.fromHex(result.psbt).data.globalMap
            .unsignedTx.tx.ins.map((input) => input.sequence);

        expect(sequences(final).every((sequence) => sequence === 0xffff_ffff)).toBe(true);
        expect(sequences(replaceable).every((sequence) => sequence === 0xffff_fffd)).toBe(true);
    });

    it('refuses an invalid require-memo preference before compose', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction('broadcast', composeOptions({
            action: 'ADDRESS', params: { REQUIRE_MEMO: '2' },
        }, CP_SOURCE))).rejects.toThrow('Require memo preference must be 0 or 1');
        expect(calls).toEqual([]);
    });

    const dispenserAction = (getAddress) => ({
        action: 'DISPENSER',
        params: {
            VERSION: '0', GIVE_COIN: 'BTC', GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
            GIVE_ESCROW: '2', GET_COIN: 'BTC', GET_AMOUNT: '1', GET_ADDRESS: getAddress,
        },
    });

    it('opens a Counterparty dispenser at its source without delegated parameters', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await sdk.party.composeAction(
            'dispenser',
            composeOptions(dispenserAction(CP_SOURCE), CP_SOURCE),
        );

        const compose = calls.find((url) => url.pathname.endsWith('/compose/dispenser'));
        expect(Object.fromEntries(compose.searchParams)).toMatchObject({ status: '0' });
        expect(compose.searchParams.has('open_address')).toBe(false);
    });

    it('refuses a delegated Counterparty dispenser before compose', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction(
            'dispenser',
            composeOptions(dispenserAction(CP_DISPENSER), CP_SOURCE),
        )).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED', action: 'DISPENSER' });
        expect(calls).toEqual([]);
    });

    it('keeps Dogeparty delegated dispenser parameters', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);
        const actionData = dispenserAction(DOGE_DESTINATION);
        actionData.params.GIVE_COIN = 'DOGE';
        actionData.params.GET_COIN = 'DOGE';

        await sdk.party.composeAction(
            'dispenser',
            composeOptions(actionData, DOGE_SOURCE),
        );

        const compose = calls.find(({ body }) => body.method === 'create_dispenser');
        expect(compose.body.params).toMatchObject({
            status: 1,
            open_address: DOGE_DESTINATION,
        });
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, 'BTC'],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, 'DOGE'],
    ])('encodes a %s oracle dispenser fiat price in cents', async (
        protocol, sdkFactory, source, coin,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls);

        await sdk.party.composeAction('dispenser', composeOptions({
            action: 'DISPENSER',
            params: {
                VERSION: '0', GIVE_COIN: coin, GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
                GIVE_ESCROW: '2', GET_COIN: coin, GET_AMOUNT: '0', FIAT_CODE: 'USD',
                FIAT_AMOUNT: '12.34', ORACLE_ADDRESS: source,
            },
        }, source));

        const actual = protocol === 'Counterparty'
            ? Object.fromEntries(calls.find((url) => url.pathname.endsWith('/compose/dispenser')).searchParams)
            : calls.find(({ body }) => body.method === 'create_dispenser').body.params;
        expect(actual).toMatchObject({ mainchainrate: protocol === 'Counterparty' ? '1234' : 1234 });
        expect(actual.oracle_address).toBe(source);
        expect(actual).not.toHaveProperty('fiat_code');
        expect(actual).not.toHaveProperty('fiat_amount');
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE],
    ])('composes a %s refill as a repeat open with the existing price', async (
        protocol, sdkFactory, source,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls);

        await sdk.party.composeAction('dispenser', composeOptions({
            action: 'DISPENSER',
            params: { VERSION: '2', DISPENSER_ACTION_INDEX: '9', GIVE_ESCROW: '3' },
        }, source));

        const actual = protocol === 'Counterparty'
            ? Object.fromEntries(calls.find((url) => url.pathname.endsWith('/compose/dispenser')).searchParams)
            : calls.find(({ body }) => body.method === 'create_dispenser').body.params;
        const expected = protocol === 'Counterparty'
            ? {
                asset: 'PWFIXTURE', give_quantity: '100000000', escrow_quantity: '300000000',
                mainchainrate: '1234', status: '0', oracle_address: source,
            }
            : {
                asset: 'PWFIXTURE', give_quantity: 100000000, escrow_quantity: 300000000,
                mainchainrate: 1234, status: 0, oracle_address: source,
            };
        expect(actual).toMatchObject(expected);
    });

    it('refuses an oracle fiat price with sub-cent precision before compose', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction('dispenser', composeOptions({
            action: 'DISPENSER',
            params: {
                VERSION: '0', GIVE_COIN: 'BTC', GIVE_TICK: 'PWFIXTURE', GIVE_AMOUNT: '1',
                GIVE_ESCROW: '2', GET_COIN: 'BTC', GET_AMOUNT: '0', FIAT_CODE: 'USD',
                FIAT_AMOUNT: '12.345', ORACLE_ADDRESS: CP_SOURCE,
            },
        }, CP_SOURCE))).rejects.toThrow('Fiat dispenser price has more than 2 decimal places');
        expect(calls.some((url) => url.pathname.endsWith('/compose/dispenser'))).toBe(false);
    });

    it('routes a non-Send confirm compose through the PartyWallet action service', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId: 'bitcoin-testnet',
            actionData: { action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'through seam' } },
            encoderOpts: { pubkey: PUBLIC_KEY, change: CP_SOURCE, feePerKb: 1000, rbf: true },
            source: CP_SOURCE,
        });

        expect(composed.psbt).toMatch(/^70736274ff/);
        const transaction = bitcoin.Transaction.fromBuffer(
            bitcoin.Psbt.fromHex(composed.psbt).data.globalMap.unsignedTx.toBuffer(),
        );
        expect(transaction.ins.every((input) => input.sequence === 0xffff_fffd)).toBe(true);
        expect(calls.some((url) => url.pathname.endsWith('/compose/broadcast'))).toBe(true);
    });

    it('keeps the captured no-carrier move-to-UTXO intent in the Advanced form confirm envelope', async () => {
        const payment = bitcoin.payments.p2wpkh({
            pubkey: Buffer.from(PUBLIC_KEY, 'hex'),
            network: bitcoin.networks.testnet,
        });
        const previousTx = new bitcoin.Transaction();
        previousTx.addInput(Buffer.alloc(32), 0xffff_ffff);
        previousTx.addOutput(payment.output, 100_000);
        const movePsbt = new bitcoin.Psbt({ network: bitcoin.networks.testnet });
        movePsbt.addInput({
            hash: previousTx.getId(),
            index: 0,
            witnessUtxo: { script: payment.output, value: 100_000 },
        });
        movePsbt.addOutput({ address: CP_DISPENSER, value: 2_000 });
        movePsbt.addOutput({ address: payment.address, value: 96_746 });
        const rawtransaction = movePsbt.data.globalMap.unsignedTx.toBuffer().toString('hex');
        const moveOutpoint = `${previousTx.getId()}:0`;
        const moveSource = payment.address;
        const moveDestination = CP_DISPENSER;
        vi.stubGlobal('fetch', vi.fn(async () => json({ result: {
            rawtransaction,
            psbt: movePsbt.toBase64(),
            btc_in: 100_000,
            btc_out: 2_000,
            btc_change: 96_746,
            btc_fee: 1_254,
            data: null,
            name: 'move',
        } })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });
        sdk.wallet.getBitcoinNetwork = () => ({ dustThreshold: 546 });
        sdk.wallet.decomposePsbt = vi.fn(() => ({
            inputs: [{ value: 100_000 }],
            outputs: [
                { address: moveDestination, value: 2_000, scriptType: 'p2wpkh' },
                { address: moveSource, value: 96_746, scriptType: 'p2wpkh' },
            ],
        }));
        const actionData = { action: 'MOVETOUTXO', params: {
            VERSION: '0',
            UTXO: moveOutpoint,
            DESTINATION: moveDestination,
            UTXO_VALUE: '2000',
        } };
        const confirmArgs = {
            vault: { settings: { get: async () => ({ ads: { enabled: false, perChain: {} } }) } },
            chainRegistry: defaultRegistry(),
            sdkRegistry: { get: () => sdk },
            chainId: 'bitcoin-testnet',
            actionData,
            encoderOpts: {
                pubkey: PUBLIC_KEY,
                change: moveSource,
                payFeeInNativeCoin: true,
            },
            source: moveSource,
            ownAddresses: [moveSource],
        };
        const composed = await composeActionForConfirm(confirmArgs);
        const head = confirmHeadline({
            actionName: composed.action,
            decoded: composed.decoded,
            sourceAddress: moveSource,
            chainName: 'Bitcoin Testnet',
        });
        const facts = decodedFacts({
            decoded: composed.decoded,
            sentence: head.sentence,
            name: head.name,
            address: head.address,
            kind: head.kind,
        });

        expect(composed.actionString).toBe(null);
        expect(composed.decoded).toMatchObject({
            summary: 'Move attached assets to a UTXO',
            details: expect.arrayContaining([
                expect.objectContaining({ label: 'Outpoint', value: moveOutpoint }),
                expect.objectContaining({ label: 'Destination address', value: moveDestination }),
            ]),
        });
        expect(head.sentence).toBe('Move attached assets to a UTXO');
        expect(facts).toEqual(expect.arrayContaining([
            expect.objectContaining({ label: 'Destination address', value: moveDestination }),
        ]));
        expect(actionDisplayLabel(composed.action)).toBe('Move to UTXO');
        await expect(composeActionForConfirm({
            ...confirmArgs,
            actionData: {
                ...actionData,
                params: { ...actionData.params, DESTINATION: CP_SOURCE },
            },
        })).rejects.toMatchObject({
            code: 'PARTY_CONFIRM_MISMATCH',
            message: 'PartyWallet refused the transaction because its protocol data does not match the action you entered.',
            detail: expect.stringContaining('Destination address differs'),
        });
    });

    it('routes a fair mint through the shared confirm composer', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId: 'bitcoin-testnet',
            actionData: { action: 'FAIRMINT', params: {
                VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1.5',
            } },
            encoderOpts: { pubkey: PUBLIC_KEY, change: CP_SOURCE, feePerKb: 1000 },
            source: CP_SOURCE,
        });

        expect(composed.psbt).toMatch(/^70736274ff/);
        const request = calls.find((url) => url.pathname.endsWith('/compose/fairmint'));
        expect(Object.fromEntries(request.searchParams)).toMatchObject({
            asset: 'PWFIXTURE',
            quantity: '150000000',
        });
    });

    it.each([
        ['fairminter', { action: 'FAIRMINTER', params: {
            VERSION: '0', TICK: 'A95428956661682555', LOT_PRICE: '0', LOT_SIZE: '1',
            MAX_MINT_PER_TX: '1', HARD_CAP: '10', DIVISIBLE: '0',
            DESCRIPTION: 'x'.repeat(120),
        } }],
        ['issuance', { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
            MINT_SUPPLY: '1', DESCRIPTION: 'x'.repeat(120),
        } }],
    ])('retries a long Counterparty %s payload with multisig', async (action, actionData) => {
        const calls = [];
        const sdk = counterpartySdk(calls, { opreturnSizeError: true });

        await sdk.party.composeAction(action, composeOptions(actionData, CP_SOURCE));

        const requests = calls.filter((url) => url.pathname.endsWith(`/compose/${action}`));
        expect(requests.map((request) => request.searchParams.get('encoding')))
            .toEqual(['opreturn', 'multisig']);
        expect(requests[1].searchParams.get('multisig_pubkey')).toBe(PUBLIC_KEY);
    });

    it('normalizes quotes, whitespace, and case before retrying with multisig', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls, {
            opreturnSizeError: '  ONE  "op_return"\n output   per transaction  ',
        });

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE', params: {
                VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
                MINT_SUPPLY: '1', DESCRIPTION: 'x'.repeat(120),
            },
        }, CP_SOURCE));

        const requests = calls.filter((url) => url.pathname.endsWith('/compose/issuance'));
        expect(requests.map((request) => request.searchParams.get('encoding')))
            .toEqual(['opreturn', 'multisig']);
    });

    it('keeps a short Counterparty payload on OP_RETURN', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE', params: {
                VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
                MINT_SUPPLY: '1', DESCRIPTION: 'short',
            },
        }, CP_SOURCE));

        const requests = calls.filter((url) => url.pathname.endsWith('/compose/issuance'));
        expect(requests).toHaveLength(1);
        expect(requests[0].searchParams.get('encoding')).toBe('opreturn');
    });

    it('leaves long Dogeparty issuance encoding on server auto selection', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE', params: {
                VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
                MINT_SUPPLY: '1', DESCRIPTION: 'x'.repeat(120),
            },
        }, DOGE_SOURCE));

        const request = calls.find(({ body }) => body.method === 'create_issuance');
        expect(request.body.params.encoding).toBe('auto');
        expect(request.body.params.pubkey).toBe(PUBLIC_KEY);
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE],
    ])('passes the %s source public key for broadcast text over 52 bytes', async (
        protocol, sdkFactory, source,
    ) => {
        const calls = [];
        const sdk = protocol === 'Counterparty'
            ? sdkFactory(calls, { opreturnSizeError: true })
            : sdkFactory(calls);
        await sdk.party.composeAction('broadcast', composeOptions({
            action: 'BROADCAST',
            params: { VERSION: '0', MESSAGE: 'x'.repeat(53) },
        }, source));

        if (protocol === 'Counterparty') {
            const requests = calls.filter((url) => url.pathname.endsWith('/compose/broadcast'));
            // Long broadcasts go straight to multisig, never an OP_RETURN attempt first.
            expect(requests.map((request) => request.searchParams.get('encoding')))
                .toEqual(['multisig']);
            expect(requests[0].searchParams.get('multisig_pubkey')).toBe(PUBLIC_KEY);
        } else {
            const request = calls.find(({ body }) => body.method === 'create_broadcast');
            expect(request.body.params.pubkey).toBe(PUBLIC_KEY);
        }
    });

    it('approves the proof Dogeparty multisig outputs for long broadcast text', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            if (body.method === 'getrawtransaction') return json(previous);
            return json({ result: {
                doge_in: 304_994_000_000,
                doge_out: 2_000_000,
                doge_change: 304_990_000_000,
                doge_fee: 2_000_000,
                tx_hex: PROOF_DOGE_BROADCAST_RAW,
            } });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-testnet',
            explorerUrl: 'https://dogeparty.example/rpc',
        });
        const composed = await sdk.party.composeAction('broadcast', {
            ...composeOptions({
                action: 'BROADCAST', params: {
                    VERSION: '0', MESSAGE: PROOF_DOGE_BROADCAST_TEXT, VALUE: '1.5',
                    FEE_FRACTION: '0.01', TIMESTAMP: '1796183400',
                },
            }, DOGE_SOURCE),
            publicKey: PROOF_DOGE_PUBLIC_KEY,
        });

        const request = calls.find(({ body }) => body.method === 'create_broadcast');
        expect(request.body.params.pubkey).toBe(PROOF_DOGE_PUBLIC_KEY);
        expect(composed.encoding).toBe('MULTISIGN');
        expect(composed.carrierOutputs).toHaveLength(2);
        expect(sdk.decoder.describe(sdk.decoder.parse(composed.actionString))).toMatchObject({
            summary: 'Broadcast a message',
            details: expect.arrayContaining([
                { label: 'Message', value: PROOF_DOGE_BROADCAST_TEXT },
                { label: 'Fee fraction', value: '0.01' },
            ]),
        });
    });

    it('composes a Counterparty broadcast MIME type and refuses it on Dogeparty', async () => {
        const cpCalls = [];
        const cpSdk = counterpartySdk(cpCalls);
        const actionData = { action: 'BROADCAST', params: {
            VERSION: '0', MESSAGE: '{"price":12.5}', MIME_TYPE: 'application/json',
        } };

        await cpSdk.party.composeAction('broadcast', composeOptions(actionData, CP_SOURCE));
        const request = cpCalls.find((url) => url.pathname.endsWith('/compose/broadcast'));
        expect(request.searchParams.get('mime_type')).toBe('application/json');

        const dogeCalls = [];
        const dogeSdk = dogepartySdk(dogeCalls);
        await expect(dogeSdk.party.composeAction(
            'broadcast',
            composeOptions(actionData, DOGE_SOURCE),
        )).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED', action: 'BROADCAST' });
        expect(dogeCalls).toEqual([]);
    });

    it('composes a Counterparty issuance MIME type and refuses it on Dogeparty', async () => {
        const actionData = { action: 'ISSUE', params: {
            VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MINT_SUPPLY: '1',
            DESCRIPTION: 'Proof asset', MIME_TYPE: 'application/json',
        } };
        const cpCalls = [];
        await counterpartySdk(cpCalls).party.composeAction(
            'issuance', composeOptions(actionData, CP_SOURCE),
        );

        const request = cpCalls.find((url) => url.pathname.endsWith('/compose/issuance'));
        expect(request.searchParams.get('mime_type')).toBe('application/json');

        const dogeCalls = [];
        await expect(dogepartySdk(dogeCalls).party.composeAction(
            'issuance', composeOptions(actionData, DOGE_SOURCE),
        )).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED', action: 'ISSUE' });
        expect(dogeCalls).toEqual([]);
    });

    it('hides Dogeparty ISSUE MIME_TYPE from advanced action introspection', () => {
        const sdk = dogepartySdk([]);

        expect(sdk.getActionFields('ISSUE', 0)).not.toContain('MIME_TYPE');
        expect(sdk.validateAction('ISSUE', {
            VERSION: '0', TICK: 'PWFIXTURE', MIME_TYPE: 'text/plain',
        })).toMatchObject({ valid: false, errors: [{ field: 'MIME_TYPE' }] });
    });

    it.each([
        ['fee fraction at one', { FEE_FRACTION: '1' }, 'Broadcast fee fraction must be less than 1'],
        ['negative fee fraction', { FEE_FRACTION: '-0.1' }, 'Broadcast fee fraction must be at least 0'],
        ['fractional timestamp', { TIMESTAMP: '1.5' }, 'Broadcast timestamp must be a finite integer'],
        ['non-finite value', { VALUE: 'Infinity' }, 'Broadcast value must be a finite number'],
    ])('refuses an invalid broadcast %s before compose', async (_label, extra, message) => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction('broadcast', composeOptions({
            action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'fixture', ...extra },
        }, CP_SOURCE))).rejects.toThrow(message);
        expect(calls).toEqual([]);
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, CP_SOURCE, 'XCP'],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, DOGE_DESTINATION, 'XDP'],
    ])('composes %s multi-send through MPMA with atomic quantities', async (
        protocol, sdkFactory, source, destination, asset,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls);
        const actionData = { action: 'SEND', params: {
            TICK: asset,
            LEGS: [
                { AMOUNT: '1', DESTINATION: destination, MEMO: 'first' },
                { AMOUNT: '2', DESTINATION: destination, MEMO: 'second' },
            ],
        } };

        const composed = await sdk.party.composeAction('mpma', composeOptions(actionData, source));

        expect(composed.psbt).toMatch(/^70736274ff/);
        if (protocol === 'Counterparty') {
            const request = calls.find((url) => url.pathname.endsWith('/compose/mpma'));
            expect(request.pathname).toBe(`/v2/addresses/${source}/compose/mpma`);
            expect(Object.fromEntries(request.searchParams)).toMatchObject({
                assets: `${asset},${asset}`,
                destinations: `${destination},${destination}`,
                quantities: '100000000,200000000',
                memos_are_hex: 'false',
            });
            expect(request.searchParams.getAll('memos')).toEqual(['first', 'second']);
        } else {
            const request = calls.find(({ body }) => body.method === 'create_send');
            expect(request.body.params).toMatchObject({
                asset: [asset, asset],
                destination: [destination, destination],
                quantity: [100000000, 200000000],
                memo: ['first', 'second'],
                memo_is_hex: [false, false],
            });
        }
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, '/compose/btcpay', { ORDER_MATCH_ACTION_INDEX: '9' }, CP_DISPENSER, CP_SOURCE],
        ['Dogeparty', (calls) => dogepartySdk(calls, 'dogecoin-regtest'), CORE_DOGE_SOURCE, 'create_dogepay', { ORDER_MATCH_ACTION_INDEX: MATCH_ID }, dogepartyToWalletAddress(DOGE_DESTINATION, 'regtest'), DOGE_SOURCE],
    ])('composes %s BTCPay with the protocol order-match id', async (
        protocol, sdkFactory, source, route, params, expectedPayee, requestSource,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls);

        const composed = await sdk.party.composeAction('btcpay', {
            ...composeOptions({
                action: 'COINPAY',
                params: { VERSION: '0', ...params },
            }, source),
        });

        const expectedOutput = { address: expectedPayee, value: 50_000_000 };
        expect(composed.expectedOutputs).toEqual([expectedOutput]);
        if (protocol === 'Dogeparty') {
            const description = sdk.decoder.describe(sdk.decoder.parse(composed.actionString));
            expect(description.summary).toContain('Pay 0.5 DOGE');
            expect(description.details).toContainEqual({ label: 'Payee', value: expectedPayee });
        }
        expect(checkOutputSet({
            psbtHex: composed.psbt,
            expected: buildExpectedOutputs({ customOutputs: composed.expectedOutputs }),
            ownAddresses: [source],
            decomposePsbt: () => ({ outputs: [{ ...expectedOutput, scriptType: 'p2pkh' }] }),
        })).toMatchObject({ ok: true, unexpected: [], missing: [] });

        if (protocol === 'Counterparty') {
            const request = calls.find((url) => url.pathname.endsWith(route));
            expect(request.pathname).toBe(`/v2/addresses/${source}/compose/btcpay`);
            expect(request.searchParams.get('order_match_id')).toBe(MATCH_ID);
        } else {
            const request = calls.find(({ body }) => body.method === route);
            expect(request.body.params).toMatchObject({ source: requestSource, order_match_id: MATCH_ID });
        }
    });

    it.each([
        ['fairminter', { action: 'FAIRMINTER', params: {
            VERSION: '0', TICK: 'A95428956661682555', LOT_PRICE: '0', LOT_SIZE: '1',
            MAX_MINT_PER_TX: '1', HARD_CAP: '10', DIVISIBLE: '0',
            DESCRIPTION: 'PartyWallet fixture capture',
        } }, {
            asset: 'A95428956661682555', lot_price: '0', lot_size: '1',
            max_mint_per_tx: '1', hard_cap: '10', divisible: 'false',
            description: 'PartyWallet fixture capture',
        }],
        ['fairmint', { action: 'FAIRMINT', params: {
            VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1.5',
        } }, { asset: 'PWFIXTURE', quantity: '150000000' }],
        ['attach', { action: 'ATTACH', params: {
            VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1', UTXO_VALUE: '1000',
        } }, { asset: 'PWFIXTURE', quantity: '100000000', utxo_value: '1000' }],
        ['detach', { action: 'DETACH', params: {
            VERSION: '0', UTXO, DESTINATION: CP_SOURCE,
        } }, { destination: CP_SOURCE }],
        ['movetoutxo', { action: 'MOVETOUTXO', params: {
            VERSION: '0', UTXO, DESTINATION: CP_SOURCE, UTXO_VALUE: '1000',
        } }, { destination: CP_SOURCE, utxo_value: '1000' }],
    ])('composes Counterparty %s with its v2 route and parameters', async (
        action, actionData, expected,
    ) => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        const composed = await sdk.party.composeAction(action, composeOptions(actionData, CP_SOURCE));

        expect(composed.psbt).toMatch(/^70736274ff/);
        const request = calls.find((url) => url.pathname.endsWith(`/compose/${action}`));
        const scope = action === 'detach' || action === 'movetoutxo'
            ? `/v2/utxos/${encodeURIComponent(UTXO)}`
            : `/v2/addresses/${CP_SOURCE}`;
        expect(request.pathname).toBe(`${scope}/compose/${action}`);
        expect(Object.fromEntries(request.searchParams)).toMatchObject(expected);
    });

    it('refuses an entered quantity for a free fair minter before compose', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls, { fairminter: {
            asset: 'PWFIXTURE', price: 0, max_mint_per_tx: 2_000_000_000,
            max_mint_per_tx_normalized: '20', divisible: true,
            asset_info: { divisible: true }, status: 'open',
        } });

        const error = await sdk.party.composeAction('fairmint', composeOptions({
            action: 'FAIRMINT', params: { VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '10' },
        }, CP_SOURCE)).catch((caught) => caught);

        const minterRead = calls.find((url) => url.pathname.endsWith('/fairminters'));
        const compose = calls.find((url) => url.pathname.endsWith('/compose/fairmint'));
        expect(minterRead.pathname).toBe('/v2/assets/PWFIXTURE/fairminters');
        expect(minterRead.searchParams.get('status')).toBe('open');
        expect(compose).toBeUndefined();
        expect(error).toMatchObject({
            code: 'PARTY_ACTION_INVALID',
            field: 'AMOUNT',
            message: 'Amount must be empty for a free fair mint because the minter sets the quantity.',
        });
    });

    it('converts divisible fair minter display amounts to atomic units', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);
        const params = {
            VERSION: '0', TICK: 'A95428956661682555', DIVISIBLE: '1',
            LOT_PRICE: '1.5', LOT_SIZE: '1000', MAX_MINT_PER_TX: '20',
            MAX_MINT_PER_ADDRESS: '2.5', HARD_CAP: '1000', PREMINT_QUANTITY: '3',
            SOFT_CAP: '500', POOL_QUANTITY: '4.25',
        };

        expect(sdk.validateAction('FAIRMINTER', params)).toMatchObject({ valid: true });
        await sdk.party.composeAction('fairminter', composeOptions({ action: 'FAIRMINTER', params }, CP_SOURCE));

        const request = calls.find((url) => url.pathname.endsWith('/compose/fairminter'));
        expect(Object.fromEntries(request.searchParams)).toMatchObject({
            lot_price: '150000000',
            lot_size: '100000000000',
            max_mint_per_tx: '2000000000',
            max_mint_per_address: '250000000',
            hard_cap: '100000000000',
            premint_quantity: '300000000',
            soft_cap: '50000000000',
            pool_quantity: '425000000',
        });
    });

    it('refuses a fair mint when the asset has no open fair minter', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls, { fairminters: [{
            asset: 'PWFIXTURE', price: 0, status: 'closed',
        }] });

        const error = await sdk.party.composeAction('fairmint', composeOptions({
            action: 'FAIRMINT', params: { VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '10' },
        }, CP_SOURCE)).catch((caught) => caught);

        expect(error).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'PWFIXTURE does not have an open fair minter.',
        });
        expect(submitFailureMessage({ name: error.name, message: error.message }))
            .toContain('PWFIXTURE does not have an open fair minter.');
        expect(calls.some((url) => url.pathname.endsWith('/compose/fairmint'))).toBe(false);
    });

    it('lets Counterparty select the attach output and refuses a manual vout', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction('attach', composeOptions({
            action: 'ATTACH',
            params: {
                VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1',
                UTXO_VALUE: '1000', DESTINATION_VOUT: '0',
            },
        }, CP_SOURCE))).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED' });

        expect(calls).toEqual([]);
        expect(sdk.getActionFields('ATTACH', 0)).not.toContain('DESTINATION_VOUT');
        expect(sdk.validateAction('ATTACH', {
            VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '1', DESTINATION_VOUT: '0',
        })).toMatchObject({ valid: false, errors: [{ field: 'DESTINATION_VOUT' }] });
    });

    it('does not retry an unrelated Counterparty compose 400', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls, {
            fairminter: {
                asset: 'PWFIXTURE', price: 100_000_000,
                asset_info: { divisible: true }, status: 'open',
            },
            composeError: 'quantity is not a multiple of lot_size',
        });

        const error = await sdk.party.composeAction('fairmint', composeOptions({
            action: 'FAIRMINT', params: { VERSION: '0', TICK: 'PWFIXTURE', AMOUNT: '10' },
        }, CP_SOURCE)).catch((caught) => caught);

        expect(error).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'quantity is not a multiple of lot_size',
        });
        expect(submitFailureMessage({ name: error.name, message: error.message }))
            .toContain('quantity is not a multiple of lot_size');
        const requests = calls.filter((url) => url.pathname.endsWith('/compose/fairmint'));
        expect(requests).toHaveLength(1);
        expect(requests[0].searchParams.get('encoding')).toBe('opreturn');
    });

    it('surfaces a multisig retry refusal instead of the OP_RETURN size error', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls, {
            opreturnSizeError: 'One OP_RETURN output per transaction',
            composeError: 'multisig compose failed validation',
        });

        const error = await sdk.party.composeAction('issuance', composeOptions({
            action: 'ISSUE', params: {
                VERSION: '0', TICK: 'PWFIXTURE', DECIMALS: '8', MAX_SUPPLY: '1',
                MINT_SUPPLY: '1', DESCRIPTION: 'x'.repeat(120),
            },
        }, CP_SOURCE)).catch((caught) => caught);

        expect(error).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'multisig compose failed validation',
        });
        const requests = calls.filter((url) => url.pathname.endsWith('/compose/issuance'));
        expect(requests.map((request) => request.searchParams.get('encoding')))
            .toEqual(['opreturn', 'multisig']);
    });

    it.each([
        'fairminter', 'fairmint', 'attach', 'detach', 'movetoutxo',
        'pooldeposit', 'poolwithdraw',
    ])('refuses unsupported Dogeparty %s before any query or request', async (action) => {
        const fetch = vi.fn();
        const query = new Proxy({}, {
            get() {
                return vi.fn(() => { throw new Error('query must not run'); });
            },
        });
        const service = createPartySendService({
            config: {
                protocol: 'dogeparty',
                network: 'testnet',
                networkKind: 'testnet',
                nativeAsset: 'DOGE',
                protocolAsset: 'XDP',
                descriptor: dogepartyDescriptor,
                defaultServers: ['https://dogeparty.example/rpc'],
                explorer: 'https://dogeparty.example',
            },
            query,
            fetch,
        });

        await expect(service.composeAction(action, {
            actionData: { action: action.toUpperCase(), params: {} },
            sourceAddress: DOGE_SOURCE,
            publicKey: PUBLIC_KEY,
        })).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED', action });
        expect(fetch).not.toHaveBeenCalled();
    });

    it('refuses unsupported ORDER edit payloads before compose', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);
        const actionData = { action: 'ORDER', params: { VERSION: '2', ORDER_ACTION_INDEX: '9' } };

        await expect(sdk.party.composeAction(
            'order',
            composeOptions(actionData, DOGE_SOURCE),
        )).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED' });
        expect(calls).toEqual([]);
    });

    it('refuses Dogeparty COINPAY action-index composition before any query or RPC', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await expect(sdk.party.composeAction('btcpay', composeOptions({
            action: 'COINPAY',
            params: { VERSION: '0', ORDER_MATCH_ACTION_INDEX: '9' },
        }, DOGE_SOURCE))).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            action: 'COINPAY',
        });
        expect(calls).toEqual([]);
    });

    it.each([
        ['one-leg MPMA', 'mpma', { action: 'SEND', params: {
            TICK: 'XCP', LEGS: [{ AMOUNT: '1', DESTINATION: CP_SOURCE }],
        } }],
        ['fairminter unknown field', 'fairminter', { action: 'FAIRMINTER', params: {
            TICK: 'PWFIXTURE', CALLBACK: '1',
        } }],
        ['multi-UTXO detach', 'detach', { action: 'DETACH', params: {
            UTXO, UTXOS: `${UTXO},${UTXO}`,
        } }],
    ])('refuses unsupported %s variants before compose', async (_label, action, actionData) => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction(
            action,
            composeOptions(actionData, CP_SOURCE),
        )).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED' });
        expect(calls).toEqual([]);
    });
});

function composedTransaction(network, witness = true) {
    const payment = (witness ? bitcoin.payments.p2wpkh : bitcoin.payments.p2pkh)({
        pubkey: Buffer.from(PUBLIC_KEY, 'hex'),
        network,
    });
    const previousTx = new bitcoin.Transaction();
    previousTx.addInput(Buffer.alloc(32), 0xffffffff);
    previousTx.addOutput(payment.output, 100000);
    const opReturn = bitcoin.script.compile([bitcoin.opcodes.OP_RETURN, Buffer.from('PartyWallet')]);
    const psbt = witness ? new bitcoin.Psbt({ network }) : null;
    if (psbt) {
        psbt.addInput({
            hash: previousTx.getId(),
            index: 0,
            witnessUtxo: { script: payment.output, value: 100000 },
        });
        psbt.addOutput({ script: opReturn, value: 0 });
        psbt.addOutput({ address: payment.address, value: 90000 });
    }
    const unsigned = new bitcoin.Transaction();
    if (!psbt) {
        unsigned.addInput(previousTx.getHash(), 0);
        unsigned.addOutput(opReturn, 0);
        unsigned.addOutput(payment.output, 90000);
    }
    return {
        previousHex: previousTx.toHex(),
        rawtransaction: psbt
            ? psbt.data.globalMap.unsignedTx.toBuffer().toString('hex')
            : unsigned.toHex(),
        psbtBase64: psbt?.toBase64(),
        lockScript: payment.output.toString('hex'),
    };
}

function softwareSigner(chainId, wifVersion) {
    const registry = new SDKRegistry({
        chainRegistry: defaultRegistry(),
        sdkFactory: adaptXChainSDK(XChainSDK),
        rateLimiter: null,
    });
    const signer = new SoftwareSigner({
        id: `party-${chainId}`,
        displayName: 'PartyWallet software signer',
        chainRegistry: defaultRegistry(),
        walletEncryption: {},
        sdkRegistry: registry,
    });
    signer._acceptUnlockedState({
        mnemonicBytes: new Uint8Array(0),
        seed: new Uint8Array(0),
        importedWifs: new Map(),
        masterKey: null,
    });
    signer._resolveWifForEntry = () => encodeWif(PRIVATE_KEY, wifVersion);
    return signer;
}

describe('PartyWallet action composed PSBT signing', () => {
    it('composes, confirms, and signs the proof broadcast fee fraction', async () => {
        const witnessScript = bitcoin.payments.p2wpkh({
            pubkey: Buffer.from(PUBLIC_KEY, 'hex'),
            network: bitcoin.networks.testnet,
        }).output.toString('hex');
        vi.stubGlobal('fetch', vi.fn(async () => json({ result: {
            rawtransaction: PROOF_BROADCAST_RAW,
            psbt: PROOF_BROADCAST_PSBT,
            lock_scripts: [witnessScript],
            inputs_values: [99_998_026],
            btc_fee: 1152,
        } })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });
        const composed = await sdk.party.composeAction('broadcast', composeOptions({
            action: 'BROADCAST', params: {
                VERSION: '0', MESSAGE: PROOF_BROADCAST_TEXT, VALUE: '1.5',
                FEE_FRACTION: '0.01', TIMESTAMP: '1796181660',
            },
        }, CP_SOURCE));

        expect(sdk.decoder.describe(sdk.decoder.parse(composed.actionString))).toMatchObject({
            summary: 'Broadcast a message',
            details: expect.arrayContaining([{ label: 'Fee fraction', value: '0.01' }]),
        });
        const signed = await softwareSigner('bitcoin-testnet', 0xef).signPsbt({
            psbtHex: composed.psbt,
            chainId: 'bitcoin-testnet',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });
        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
    });

    it('signs a Counterparty-composed multi-send PSBT with the real software signer', async () => {
        const tx = composedTransaction(bitcoin.networks.testnet);
        vi.stubGlobal('fetch', vi.fn(async () => json({ result: {
            rawtransaction: tx.rawtransaction,
            psbt: tx.psbtBase64,
            lock_scripts: [tx.lockScript],
            inputs_values: [100000],
            btc_fee: 10000,
        } })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });
        const composed = await sdk.party.composeAction('mpma', composeOptions({
            action: 'SEND', params: { TICK: 'XCP', LEGS: [
                { AMOUNT: '1', DESTINATION: CP_SOURCE },
                { AMOUNT: '2', DESTINATION: CP_SOURCE },
            ] },
        }, CP_SOURCE));

        const signed = await softwareSigner('bitcoin-testnet', 0xef).signPsbt({
            psbtHex: composed.psbt,
            chainId: 'bitcoin-testnet',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
    });

    it('signs a Dogeparty-composed multi-send PSBT with the real software signer', async () => {
        const dogeNetwork = { ...bitcoin.networks.testnet, pubKeyHash: 0x71, scriptHash: 0xc4, wif: 0xf1 };
        const tx = composedTransaction(dogeNetwork, false);
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            if (body.method === 'getrawtransaction') return json({ result: { hex: tx.previousHex } });
            return json({ result: {
                tx_hex: tx.rawtransaction,
                doge_in: 100000,
                doge_out: 0,
                doge_change: 90000,
                doge_fee: 10000,
            } });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-testnet',
            explorerUrl: 'https://dogeparty.example/rpc',
        });
        const composed = await sdk.party.composeAction('mpma', composeOptions({
            action: 'SEND', params: { TICK: 'XDP', LEGS: [
                { AMOUNT: '1', DESTINATION: DOGE_DESTINATION },
                { AMOUNT: '2', DESTINATION: DOGE_DESTINATION },
            ] },
        }, DOGE_SOURCE));

        const signed = await softwareSigner('dogecoin-testnet', 0xf1).signPsbt({
            psbtHex: composed.psbt,
            chainId: 'dogecoin-testnet',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
    });
});
