// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { composeForConfirm } from '../../../../packages/core/src/flows/composeForConfirm.js';
import { adaptXChainSDK } from '../../../../packages/core/src/sdk/defaultFactory.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';
import { SoftwareSigner } from '../../../../packages/core/src/signers/SoftwareSigner.js';
import { encodeWif } from '../../../../packages/core/src/crypto/wif.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { createPartySendService } from '../../../../packages/party/src/sdk/partySend.js';
import { dogepartyDescriptor } from '../../../../packages/protocol-dogeparty/src/descriptor.ts';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const bitcoin = require('bitcoinjs-lib');

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const PRIVATE_KEY = Uint8Array.from([...new Uint8Array(31), 1]);
const CP_SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const CP_DISPENSER = 'tb1qtq9cp89ky23fdde8e69u7xdctz5h0qkucy0tdk';
const DOGE_SOURCE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const DOGE_DESTINATION = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const OFFER_HASH = '7ec284bc09243d48d8a2167f9fc9d4491f6fd5dabf7700fac11c083bcd23e3e9';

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
    return JSON.parse(readFileSync(`/Users/jdog/Sites/partywallet/test/fixtures/${path}`, 'utf8'));
}

const previous = fixture('dogeparty/getrawtransaction-order.json').response;
const cpFixtures = Object.fromEntries([
    'issuance', 'destroy', 'broadcast', 'dividend', 'sweep', 'dispenser',
    'dispense', 'order', 'cancel',
].map((name) => [name, fixture(`counterparty/compose/${name}.json`).response]));
const dogeFixtures = Object.fromEntries([
    'issuance', 'destroy', 'broadcast', 'dividend', 'sweep', 'dispenser',
    'order', 'cancel',
].map((name) => [name, fixture(`dogeparty/create-${name}.json`).response]));
dogeFixtures.dispense = fixture('dogeparty/create-send.json').response;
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

function counterpartySdk(calls) {
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = new URL(String(input));
        calls.push(url);
        if (url.pathname.includes('/v2/bitcoin/transactions/')) return json(previous);
        if (url.pathname.endsWith('/orders')) {
            return json({ result: [{ action_index: '9', tx_hash: OFFER_HASH }] });
        }
        if (url.pathname.endsWith('/dispensers')) {
            return json({ result: [{ action_index: '9', asset: 'PWFIXTURE', source: CP_SOURCE }] });
        }
        if (url.pathname.startsWith('/v2/assets/')) {
            return json({ result: { asset: 'PWFIXTURE', divisible: true } });
        }
        const match = /\/compose\/([^/]+)$/.exec(url.pathname);
        if (!match || !cpFixtures[match[1]]) return json({ error: 'unexpected request' }, 400);
        return json(cpFixtures[match[1]]);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'bitcoin-testnet',
        explorerUrl: 'https://counterparty.example',
    });
}

function dogepartySdk(calls) {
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
        if (body.method === 'get_dispensers') {
            return json({ result: [{ action_index: '9', asset: 'PWFIXTURE', source: DOGE_SOURCE }] });
        }
        const action = body.method === 'create_send' ? 'dispense' : body.method.replace('create_', '');
        if (!dogeFixtures[action]) return json({ error: 'unexpected request' }, 400);
        return json(dogeFixtures[action]);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'dogecoin-testnet',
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
        actionData: { action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'PartyWallet fixture' } },
        expected: { timestamp: 1700000000, value: -1, fee_fraction: 0, text: 'PartyWallet fixture' },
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
            for (const key of ['DESTINATION', 'DISPENSER']) {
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

    it('routes a non-Send confirm compose through the PartyWallet action service', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId: 'bitcoin-testnet',
            actionData: { action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'through seam' } },
            encoderOpts: { pubkey: PUBLIC_KEY, change: CP_SOURCE, feePerKb: 1000 },
            source: CP_SOURCE,
        });

        expect(composed.psbt).toMatch(/^70736274ff/);
        expect(calls.some((url) => url.pathname.endsWith('/compose/broadcast'))).toBe(true);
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

    it.each([
        ['ORDER edit', { action: 'ORDER', params: { VERSION: '2', ORDER_ACTION_INDEX: '9' } }],
        ['DISPENSER refill', { action: 'DISPENSER', params: { VERSION: '2', DISPENSER_ACTION_INDEX: '9' } }],
    ])('refuses unsupported %s payloads before compose', async (_label, actionData) => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await expect(sdk.party.composeAction(
            actionData.action === 'ORDER' ? 'order' : 'dispenser',
            composeOptions(actionData, DOGE_SOURCE),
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
    it('signs a Counterparty-composed PSBT with the real software signer', async () => {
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
        const composed = await sdk.party.composeAction('broadcast', composeOptions({
            action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'sign me' },
        }, CP_SOURCE));

        const signed = await softwareSigner('bitcoin-testnet', 0xef).signPsbt({
            psbtHex: composed.psbt,
            chainId: 'bitcoin-testnet',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
    });

    it('signs a Dogeparty-composed PSBT with the real software signer', async () => {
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
        const composed = await sdk.party.composeAction('broadcast', composeOptions({
            action: 'BROADCAST', params: { VERSION: '0', MESSAGE: 'sign me' },
        }, DOGE_SOURCE));

        const signed = await softwareSigner('dogecoin-testnet', 0xf1).signPsbt({
            psbtHex: composed.psbt,
            chainId: 'dogecoin-testnet',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
    });
});
