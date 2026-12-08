// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { composeForConfirm } from '../../../../packages/core/src/flows/composeForConfirm.js';
import { adaptXChainSDK } from '../../../../packages/core/src/sdk/defaultFactory.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';
import { submitWithSigner } from '../../../../packages/core/src/sdk/submitWithSigner.js';
import { submitFailureMessage } from '../../../../packages/core/src/shared/utils/submitFailureMessage.js';
import { SoftwareSigner } from '../../../../packages/core/src/signers/SoftwareSigner.js';
import { encodeWif } from '../../../../packages/core/src/crypto/wif.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { partyPrebuiltPsbtForSend } from '../../../../packages/party/src/sdk/partySend.js';
import { DogepartyComposeClient } from '../../../../packages/protocol-dogeparty/src/compose.ts';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const bitcoin = require('bitcoinjs-lib');

const counterpartySend = JSON.parse(readFileSync(
    'test/fixtures/counterparty/compose/send.json',
    'utf8',
));
const dogepartySend = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/create-send.json',
    'utf8',
));
const dogepartyPrevious = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/getrawtransaction-order.json',
    'utf8',
));

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const CP_SOURCE = counterpartySend.request.source;
const DOGE_SOURCE = dogepartySend.request.params.source;
const DOGE_DESTINATION = dogepartySend.request.params.destination;
const CUSTOM_DOGEPARTY_REGTEST = 'https://regtest-dogeparty.example/custom/rpc/';
const CUSTOM_DOGECORE_REGTEST = 'https://regtest-dogecoin.example/core';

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

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function composeOptions({ source, destination, asset, amount }) {
    return {
        actionData: {
            action: 'SEND',
            params: { TICK: asset, AMOUNT: amount, DESTINATION: destination },
        },
        sourceAddress: source,
        publicKey: PUBLIC_KEY,
        change: source,
        feePerKb: 1000,
    };
}

function counterpartySdk(requests, { rawtransaction = counterpartySend.response.result.rawtransaction } = {}) {
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        requests.push(String(input));
        return json({
            result: {
                ...counterpartySend.response.result,
                rawtransaction,
                lock_scripts: [`0014${'11'.repeat(20)}`],
            },
        });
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
        if (body.method === 'getrawtransaction') return json(dogepartyPrevious.response);
        return json(dogepartySend.response);
    }));
    return createPartySdkFactory(LocalXChainSDK)({
        network: 'dogecoin-testnet',
        explorerUrl: 'https://dogeparty.example/rpc',
    });
}

function transactionWithDifferentOutput(rawtransaction) {
    const transaction = bitcoin.Transaction.fromHex(rawtransaction);
    transaction.outs[0].value += 1;
    return transaction.toHex();
}

function unsignedPsbtHex(rawtransaction) {
    const transaction = bitcoin.Transaction.fromHex(rawtransaction);
    const psbt = new bitcoin.Psbt({ network: bitcoin.networks.bitcoin });
    psbt.setVersion(transaction.version);
    psbt.setLocktime(transaction.locktime);
    transaction.ins.forEach((input) => psbt.addInput({
        hash: input.hash,
        index: input.index,
        sequence: input.sequence,
    }));
    transaction.outs.forEach((output) => psbt.addOutput({
        script: output.script,
        value: output.value,
    }));
    return psbt.toHex();
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet Send protocol compose requests', () => {
    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, CP_SOURCE,
            counterpartySend.response.result.rawtransaction],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, DOGE_DESTINATION,
            dogepartySend.response.result.tx_hex],
    ])('refuses a %s compose reply whose raw transaction disagrees with its PSBT', async (
        _protocol, sdkFactory, source, destination, rawtransaction,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls, _protocol === 'Counterparty' ? {
            rawtransaction: transactionWithDifferentOutput(rawtransaction),
        } : undefined);
        if (_protocol === 'Dogeparty') {
            vi.spyOn(DogepartyComposeClient.prototype, 'send').mockResolvedValue({
                rawtransaction: transactionWithDifferentOutput(rawtransaction),
                psbt: unsignedPsbtHex(rawtransaction),
                doge_fee: 1_000_000,
            });
        }

        const error = await sdk.party.composeSend(composeOptions({
            source,
            destination,
            asset: _protocol === 'Counterparty' ? 'XCP' : 'XDP',
            amount: '1',
        })).catch((caught) => caught);

        expect(error).toMatchObject({
            code: 'PARTY_CONFIRM_MISMATCH',
            message: 'PartyWallet refused the transaction because its protocol data does not match the action you entered.',
        });
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, DOGE_DESTINATION],
    ])('accepts a %s compose reply whose raw transaction matches its PSBT', async (
        protocol, sdkFactory, source, destination,
    ) => {
        const calls = [];
        const sdk = sdkFactory(calls);

        const composed = await sdk.party.composeSend(composeOptions({
            source,
            destination,
            asset: protocol === 'Counterparty' ? 'XCP' : 'XDP',
            amount: '1',
        }));

        expect(composed.psbt).toMatch(/^70736274ff/);
    });

    it('accepts a genuine Counterparty compose pair when RBF rewrites input sequences', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        const composed = await sdk.party.composeSend({
            ...composeOptions({
                source: CP_SOURCE,
                destination: CP_SOURCE,
                asset: 'XCP',
                amount: '1',
            }),
            rbf: true,
        });

        expect(bitcoin.Psbt.fromHex(composed.psbt).txInputs[0].sequence).toBe(0xffff_fffd);
    });

    it.each([
        ['Counterparty', 'BTC', 'bitcoin-testnet', 'https://counterparty.example', CP_SOURCE,
            () => json({ error: 'No UTXOs found' }, 400)],
        ['Dogeparty', 'DOGE', 'dogecoin-testnet', 'https://dogeparty.example/rpc', DOGE_SOURCE,
            () => json({
                jsonrpc: '2.0',
                id: 'fixture',
                error: { code: -32000, message: 'Insufficient DOGE at address DFixture' },
            })],
    ])('translates an empty %s fee address instead of showing the generic error', async (
        protocol, ticker, network, explorerUrl, source, response,
    ) => {
        vi.stubGlobal('fetch', vi.fn(async () => response()));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network, explorerUrl });

        const error = await sdk.party.composeSend(composeOptions({
            source,
            destination: protocol === 'Counterparty' ? CP_SOURCE : DOGE_DESTINATION,
            asset: protocol === 'Counterparty' ? 'XCP' : 'XDP',
            amount: '1',
        })).catch((caught) => caught);

        expect(submitFailureMessage(error, { verb: 'send' })).toBe(
            `This address has no ${ticker} to pay the network fee. `
                + `Add ${ticker} to it and try again. Nothing was signed.`,
        );
    });

    it('preserves another Dogeparty compose explanation as an approval refusal', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => json({
            jsonrpc: '2.0',
            id: 'fixture',
            error: { code: -32000, message: 'Destination is not valid for this action' },
        })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-testnet',
            explorerUrl: 'https://dogeparty.example/rpc',
        });

        const error = await sdk.party.composeSend(composeOptions({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'XDP',
            amount: '1',
        })).catch((caught) => caught);

        expect(error).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'Destination is not valid for this action',
        });
        expect(submitFailureMessage(error, { verb: 'send' }))
            .toBe('Destination is not valid for this action Nothing was signed.');
    });

    it('replaces the Dogeparty empty sweep index error with the established refusal', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => json({
            jsonrpc: '2.0',
            id: 'fixture',
            error: { code: -32000, message: 'list index out of range' },
        })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-testnet',
            explorerUrl: 'https://dogeparty.example/rpc',
        });

        const error = await sdk.party.composeAction('sweep', {
            actionData: {
                action: 'SWEEP',
                params: {
                    DESTINATION: DOGE_DESTINATION,
                    BALANCES: '1',
                    OWNERSHIPS: '1',
                },
            },
            sourceAddress: DOGE_SOURCE,
            publicKey: PUBLIC_KEY,
            change: DOGE_SOURCE,
            feePerKb: 1000,
        }).catch((caught) => caught);

        expect(error).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'address has no balances or asset ownerships to sweep',
        });
        expect(submitFailureMessage(error, { verb: 'sweep' }))
            .toBe('address has no balances or asset ownerships to sweep Nothing was signed.');
    });

    it('routes the confirm composer directly to the PartyWallet protocol service', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId: 'bitcoin-testnet',
            actionData: {
                action: 'SEND',
                params: { TICK: 'XCP', AMOUNT: '1', DESTINATION: CP_SOURCE },
            },
            encoderOpts: { pubkey: PUBLIC_KEY, change: CP_SOURCE, feePerKb: 1000 },
            source: CP_SOURCE,
        });

        expect(composed.psbt).toMatch(/^70736274ff/);
        expect(composed.encoding).toBe('OP_RETURN');
        expect(requests).toHaveLength(1);
    });

    it('composes BTC through the Counterparty v2 send route', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);

        await sdk.party.composeSend(composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'BTC',
            amount: '0.00000001',
        }));

        const url = new URL(requests[0]);
        expect(url.pathname).toBe(`/v2/addresses/${CP_SOURCE}/compose/send`);
        expect(Object.fromEntries(url.searchParams)).toMatchObject({
            destination: CP_SOURCE,
            asset: 'BTC',
            quantity: '1',
            use_enhanced_send: 'true',
            no_dispense: 'true',
        });
    });

    it('composes a Counterparty dispenser Buy payment through the dispense route', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);

        await partyPrebuiltPsbtForSend({
            opts: {
                sdkRegistry: { get: () => sdk },
                chainId: 'bitcoin-testnet',
                feePerKb: 1000,
                actionSummary: 'Buy 1 fill from dispenser #42: 0.001 BTC for 10 PWFIXTURE',
            },
            actionData: {
                action: 'SEND',
                params: { TICK: 'BTC', AMOUNT: '0.001', DESTINATION: CP_SOURCE },
            },
            source: { address: CP_SOURCE, publicKey: PUBLIC_KEY },
            nativeOut: { address: CP_SOURCE, value: '100000' },
        });

        const url = new URL(requests[0]);
        expect(url.pathname).toBe(`/v2/addresses/${CP_SOURCE}/compose/dispense`);
        expect(Object.fromEntries(url.searchParams)).toMatchObject({
            dispenser: CP_SOURCE,
            quantity: '100000',
        });
        expect(url.searchParams.has('no_dispense')).toBe(false);
        expect(url.searchParams.has('asset')).toBe(false);
    });

    it('converts a divisible Counterparty asset amount to atomic quantity', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);

        const result = await sdk.party.composeSend(composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1.25',
        }));

        const url = new URL(requests[0]);
        expect(url.searchParams.get('quantity')).toBe('125000000');
        expect(result.psbt).toMatch(/^70736274ff/);
        expect(result.actionString).toMatch(/^6a/);
    });

    it('composes a 34-byte Counterparty hex memo', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);
        const options = composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        });
        options.actionData.params.MEMO = 'ab'.repeat(34);
        options.actionData.params.MEMO_IS_HEX = true;

        await sdk.party.composeSend(options);

        const url = new URL(requests[0]);
        expect(url.searchParams.get('memo')).toBe('ab'.repeat(34));
        expect(url.searchParams.get('memo_is_hex')).toBe('true');
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, DOGE_DESTINATION],
    ])('sends the %s proof memo as raw hex', async (_protocol, sdkFactory, source, destination) => {
        const calls = [];
        const sdk = sdkFactory(calls);
        const options = composeOptions({
            source,
            destination,
            asset: _protocol === 'Counterparty' ? 'XCP' : 'XDP',
            amount: '1',
        });
        options.actionData.params.MEMO = 'deadbeef0102030405';
        options.actionData.params.MEMO_IS_HEX = true;

        await sdk.party.composeSend(options);

        if (_protocol === 'Counterparty') {
            const request = new URL(calls[0]);
            expect(request.searchParams.get('memo')).toBe('deadbeef0102030405');
            expect(request.searchParams.get('memo_is_hex')).toBe('true');
        } else {
            const request = calls.find(({ body }) => body.method === 'create_send');
            expect(request.body.params).toMatchObject({
                memo: 'deadbeef0102030405',
                memo_is_hex: true,
            });
        }
    });

    it('counts UTF-8 bytes when enforcing the text memo cap', async () => {
        const requests = [];
        const sdk = counterpartySdk(requests);
        const accepted = composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        });
        accepted.actionData.params.MEMO = 'é'.repeat(17);

        await sdk.party.composeSend(accepted);

        expect(new URL(requests[0]).searchParams.get('memo')).toBe('é'.repeat(17));

        const refused = composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        });
        refused.actionData.params.MEMO = 'é'.repeat(18);
        await expect(sdk.party.composeSend(refused)).rejects.toThrow(
            'Send memo exceeds the 34-byte protocol limit',
        );
        expect(requests).toHaveLength(1);
    });

    it.each([
        ['35 decoded bytes', '00'.repeat(35)],
        ['an odd number of digits', 'abc'],
        ['a non-hex character', '0g'],
    ])('refuses a hex memo with %s', async (_case, memo) => {
        const requests = [];
        const sdk = counterpartySdk(requests);
        const options = composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        });
        options.actionData.params.MEMO = memo;
        options.actionData.params.MEMO_IS_HEX = true;

        await expect(sdk.party.composeSend(options)).rejects.toThrow(/memo .*34-byte|memo must/);
        expect(requests).toEqual([]);
    });

    it('hydrates a legacy Counterparty input with its recorded previous transaction', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = String(input);
            requests.push(url);
            if (url.includes('/v2/bitcoin/transactions/')) {
                return json({ result: { hex: dogepartyPrevious.response.result.hex } });
            }
            return json(counterpartySend.response);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });

        const result = await sdk.party.composeSend(composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        }));

        const parsed = bitcoin.Psbt.fromHex(result.psbt);
        expect(requests[1]).toContain('/v2/bitcoin/transactions/3cdad7c22f811acfa0bbf4e0a3dff12d7ac8d2a646943cbff4ae0c1a16de02b4');
        expect(parsed.data.inputs[0].nonWitnessUtxo.toString('hex'))
            .toBe(dogepartyPrevious.response.result.hex);
    });

    it('composes DOGE through Dogeparty create_send', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await sdk.party.composeSend(composeOptions({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'DOGE',
            amount: '2',
        }));

        const create = calls.find(({ body }) => body.method === 'create_send');
        expect(create.body.params).toMatchObject({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'DOGE',
            quantity: 200000000,
            encoding: 'auto',
            extended_tx_info: true,
        });
        expect(create.body.params).toMatchObject({
            fee_per_kb: 1000000,
            multisig_dust_size: 1000000,
            regular_dust_size: 1000000,
        });
    });

    it('maps Dogecoin Core regtest addresses to Dogeparty aliases for composition', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            if (body.method === 'getrawtransaction') return json(dogepartyPrevious.response);
            if (body.method === 'get_balances') return json({ result: [] });
            return json(dogepartySend.response);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            explorerUrl: 'https://dogeparty.example/rpc',
        });
        const source = bitcoin.address.toBase58Check(
            bitcoin.address.fromBase58Check(DOGE_SOURCE).hash,
            0x6f,
        );
        const destination = bitcoin.address.toBase58Check(
            bitcoin.address.fromBase58Check(DOGE_DESTINATION).hash,
            0x6f,
        );

        await sdk.party.composeSend(composeOptions({
            source,
            destination,
            asset: 'XDP',
            amount: '1',
        }));
        await sdk.getBalances(source);

        const create = calls.find(({ body }) => body.method === 'create_send');
        expect(create.body.params).toMatchObject({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
        });
        const balances = calls.find(({ body }) => body.method === 'get_balances');
        expect(balances.body.params.filters.value).toBe(DOGE_SOURCE);
    });

    it('compares a Dogeparty dispenser alias output in Dogecoin Core regtest form', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            if (body.method === 'getrawtransaction') return json(dogepartyPrevious.response);
            return json(dogepartySend.response);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            explorerUrl: 'https://dogeparty.example/rpc',
        });
        const coreSource = bitcoin.address.toBase58Check(
            bitcoin.address.fromBase58Check(DOGE_SOURCE).hash,
            0x6f,
        );
        const coreDestination = bitcoin.address.toBase58Check(
            bitcoin.address.fromBase58Check(DOGE_DESTINATION).hash,
            0x6f,
        );

        const result = await sdk.party.composeSend({
            ...composeOptions({
                source: coreSource,
                destination: DOGE_DESTINATION,
                asset: 'DOGE',
                amount: '1',
            }),
            dispenserBuy: true,
        });

        const create = calls.find(({ body }) => body.method === 'create_send');
        expect(create.body.params).toMatchObject({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'DOGE',
            quantity: 100000000,
        });
        expect(result.expectedOutputs).toEqual([{ address: coreDestination, value: '100000000' }]);
    });

    it('converts a divisible Dogeparty asset amount to atomic quantity', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        const result = await sdk.party.composeSend(composeOptions({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'XDP',
            amount: '3.5',
        }));

        const create = calls.find(({ body }) => body.method === 'create_send');
        expect(create.body.params.quantity).toBe(350000000);
        expect(result.psbt).toMatch(/^70736274ff/);
    });

    it.each([
        ['Counterparty', counterpartySdk, CP_SOURCE, CP_SOURCE],
        ['Dogeparty', dogepartySdk, DOGE_SOURCE, DOGE_DESTINATION],
    ])('sets the %s sweep hex-memo flag', async (protocol, sdkFactory, source, destination) => {
        const calls = [];
        const sdk = sdkFactory(calls);

        await sdk.party.composeAction('sweep', {
            actionData: {
                action: 'SWEEP',
                params: {
                    VERSION: '0',
                    DESTINATION: destination,
                    BALANCES: '1',
                    OWNERSHIPS: '0',
                    ORDERS: '0',
                    SWAPS: '0',
                    DISPENSERS: '0',
                    MEMO: 'ff'.repeat(34),
                    MEMO_IS_HEX: true,
                },
            },
            sourceAddress: source,
            publicKey: PUBLIC_KEY,
            change: source,
            feePerKb: 1000,
        });

        if (protocol === 'Counterparty') {
            const request = new URL(calls[0]);
            expect(request.pathname).toBe(`/v2/addresses/${source}/compose/sweep`);
            expect(request.searchParams.get('flags')).toBe('5');
            expect(request.searchParams.get('memo')).toBe('ff'.repeat(34));
        } else {
            const request = calls.find(({ body }) => body.method === 'create_sweep');
            expect(request.body.params).toMatchObject({ flags: 5, memo: 'ff'.repeat(34) });
        }
    });

    it('refuses an oversized sweep memo before protocol compose', async () => {
        const calls = [];
        const sdk = counterpartySdk(calls);

        await expect(sdk.party.composeAction('sweep', {
            actionData: {
                action: 'SWEEP',
                params: {
                    DESTINATION: CP_SOURCE,
                    BALANCES: '1',
                    MEMO: '00'.repeat(35),
                    MEMO_IS_HEX: true,
                },
            },
            sourceAddress: CP_SOURCE,
            publicKey: PUBLIC_KEY,
            change: CP_SOURCE,
            feePerKb: 1000,
        })).rejects.toThrow('Sweep memo exceeds the 34-byte protocol limit');
        expect(calls).toEqual([]);
    });

    it('refuses a Dogeparty quantity above the JSON safe-integer limit', async () => {
        const calls = [];
        const sdk = dogepartySdk(calls);

        await expect(sdk.party.composeSend(composeOptions({
            source: DOGE_SOURCE,
            destination: DOGE_DESTINATION,
            asset: 'XDP',
            amount: '90071992.54740993',
        }))).rejects.toThrow('quantity must be a non-negative safe integer');
        expect(calls).toEqual([]);
    });
});

describe('PartyWallet Send signing and broadcast', () => {
    it('signs a fixture PSBT through the real SoftwareSigner and real SDK', async () => {
        const registry = new SDKRegistry({
            chainRegistry: defaultRegistry(),
            sdkFactory: adaptXChainSDK(XChainSDK),
            rateLimiter: null,
        });
        const privateKey = new Uint8Array(32);
        privateKey[31] = 1;
        const payment = bitcoin.payments.p2wpkh({
            pubkey: Buffer.from(PUBLIC_KEY, 'hex'),
            network: bitcoin.networks.regtest,
        });
        const psbt = new bitcoin.Psbt({ network: bitcoin.networks.regtest });
        psbt.addInput({
            hash: '11'.repeat(32),
            index: 0,
            witnessUtxo: { script: payment.output, value: 100000 },
        });
        psbt.addOutput({ address: payment.address, value: 90000 });
        const signer = new SoftwareSigner({
            id: 'party-software',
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
        signer._resolveWifForEntry = () => encodeWif(privateKey, 0xef);

        const signed = await signer.signPsbt({
            psbtHex: psbt.toHex(),
            chainId: 'bitcoin-regtest',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
        expect(signed.txid).toMatch(/^[0-9a-f]{64}$/);
    });

    it('broadcasts Counterparty with the v2 form request', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requests.push({ url: String(input), init });
            return json({ result: 'a'.repeat(64) });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-mainnet',
            explorerUrl: 'https://counterparty.example',
        });

        await expect(sdk.encoder.broadcastTx('00', { source: CP_SOURCE }))
            .resolves.toEqual({ txid: 'a'.repeat(64) });
        expect(requests[0].url).toBe('https://counterparty.example/v2/bitcoin/transactions');
        expect(String(requests[0].init.body)).toBe('signedhex=00');
    });

    it('carries the source from the prebuilt signing path into broadcast', async () => {
        const broadcastTx = vi.fn(async () => ({ txid: 'd'.repeat(64) }));
        const sdk = {
            partyWallet: true,
            encoder: { broadcastTx },
            wallet: { decomposePsbt: () => ({ inputs: [{}], outputs: [] }) },
        };
        const signer = {
            kind: 'software',
            signPsbt: vi.fn(async () => ({
                signedPsbtHex: 'signed-psbt',
                txHex: '00',
                txid: 'd'.repeat(64),
            })),
        };

        await submitWithSigner({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            chainId: 'bitcoin-mainnet',
            actionData: {
                action: 'SEND',
                params: { TICK: 'XCP', AMOUNT: '1', DESTINATION: CP_SOURCE },
            },
            encoderOpts: { pubkey: PUBLIC_KEY, sourceAddress: CP_SOURCE, change: CP_SOURCE },
            prebuiltPsbt: {
                psbtHex: '70736274ff',
                encoding: null,
                actionString: null,
                version: null,
            },
            signer,
            signingPaths: [{ inputIndex: 0, path: "m/84'/0'/0'/0/0" }],
        });

        expect(broadcastTx).toHaveBeenCalledWith('00', { source: CP_SOURCE });
    });

    it.each([
        ['dogecoin-mainnet', 'https://dogeparty.tokenscan.io/api/send_tx'],
        ['dogecoin-testnet', 'https://dogeparty-testnet.tokenscan.io/api/send_tx'],
    ])('broadcasts %s with the protocol explorer request', async (network, expectedUrl) => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requests.push({ url: String(input), init });
            return json({ tx_hash: 'b'.repeat(64) });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network });

        await expect(sdk.encoder.broadcastTx('00', { source: DOGE_SOURCE }))
            .resolves.toEqual({ txid: 'b'.repeat(64) });
        expect(requests[0].url).toBe(expectedUrl);
        expect(String(requests[0].init.body)).toBe('tx_hex=00');
    });

    it('broadcasts Dogeparty regtest through the default Dogecoin Core RPC', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requests.push({ url: String(input), init });
            return json({ result: 'c'.repeat(64), error: null, id: 'partywallet-broadcast' });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            encoderUrl: 'http://localhost:3123',
        });

        await expect(sdk.encoder.broadcastTx('00', { source: DOGE_SOURCE }))
            .resolves.toEqual({ txid: 'c'.repeat(64) });

        expect(requests).toHaveLength(1);
        expect(requests[0].url).toBe('http://127.0.0.1:28335');
        expect(JSON.parse(String(requests[0].init.body))).toMatchObject({
            method: 'sendrawtransaction',
            params: ['00'],
        });
        expect(requests[0].url).not.toContain('/api/send_tx');
    });

    it.each(['DOGE', 'XDP'])(
        'keeps regtest %s compose and broadcast on their custom servers',
        async (asset) => {
            const requests = [];
            vi.stubGlobal('fetch', vi.fn(async (input, init) => {
                const url = String(input);
                requests.push({ url, init });
                if (url === CUSTOM_DOGECORE_REGTEST) {
                    return json({ result: 'e'.repeat(64), error: null, id: 'partywallet-broadcast' });
                }
                const body = JSON.parse(String(init?.body));
                if (body.method === 'getrawtransaction') return json(dogepartyPrevious.response);
                return json(dogepartySend.response);
            }));
            const sdk = createPartySdkFactory(LocalXChainSDK)({
                network: 'dogecoin-regtest',
                explorerUrl: CUSTOM_DOGEPARTY_REGTEST,
                encoderUrl: CUSTOM_DOGECORE_REGTEST,
            });

            await sdk.party.composeSend(composeOptions({
                source: DOGE_SOURCE,
                destination: DOGE_DESTINATION,
                asset,
                amount: '1',
            }));
            await expect(sdk.encoder.broadcastTx('00', { source: DOGE_SOURCE }))
                .resolves.toEqual({ txid: 'e'.repeat(64) });

            expect(requests.some(({ url }) => url === CUSTOM_DOGEPARTY_REGTEST)).toBe(true);
            const broadcast = requests.find(({ url }) => url === CUSTOM_DOGECORE_REGTEST);
            expect(broadcast?.init.headers).toMatchObject({
                authorization: 'Basic cnBjOnJwYw==',
                'content-type': 'application/json',
            });
            expect(JSON.parse(String(broadcast?.init.body))).toEqual({
                jsonrpc: '1.0',
                id: 'partywallet-broadcast',
                method: 'sendrawtransaction',
                params: ['00'],
            });
            expect(requests.some(({ url }) => url.includes('/api/send_tx'))).toBe(false);
        },
    );
});

describe('PartyWallet Send refusal and host isolation', () => {
    it('refuses an action disabled by the Dogeparty capability matrix', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-mainnet' });

        await expect(sdk.party.composeAction('fairminter', {})).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            action: 'fairminter',
        });
        expect(fetch).not.toHaveBeenCalled();
    });

    it('never requests an xchain.io host across compose and broadcast fixtures', async () => {
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requested.push(String(input));
            if (init?.method === 'POST' && String(input).includes('/v2/bitcoin/transactions')) {
                return json({ result: 'c'.repeat(64) });
            }
            return json({
                result: {
                    ...counterpartySend.response.result,
                    lock_scripts: [`0014${'11'.repeat(20)}`],
                },
            });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });

        await sdk.party.composeSend(composeOptions({
            source: CP_SOURCE,
            destination: CP_SOURCE,
            asset: 'XCP',
            amount: '1',
        }));
        await sdk.encoder.broadcastTx('00', { source: CP_SOURCE });

        expect(requested.length).toBeGreaterThan(0);
        expect(requested.every((url) => !new URL(url).hostname.endsWith('xchain.io'))).toBe(true);
    });
});
