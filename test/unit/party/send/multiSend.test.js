// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import {
    assertNoTamper, buildExpectedOutputs, TamperDetectedError,
} from '../../../../packages/core/src/flows/confirmChecks.js';
import { encodeWif } from '../../../../packages/core/src/crypto/wif.js';
import { SoftwareSigner } from '../../../../packages/core/src/signers/SoftwareSigner.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import {
    composePartySendForConfirm,
} from '../../../../packages/party/src/sdk/partySend.js';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const bitcoin = require('bitcoinjs-lib');

const counterpartySend = JSON.parse(readFileSync(
    'test/fixtures/counterparty/compose/send.json',
    'utf8',
));
const counterpartyMpma = JSON.parse(readFileSync(
    'test/fixtures/counterparty/txs/mpma.json',
    'utf8',
));

const PRIVATE_KEY = Uint8Array.from({ length: 32 }, (_, index) => (index === 31 ? 1 : 0));
const PUBLIC_KEY = Buffer.from(
    '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    'hex',
);
const PUBLIC_KEY_HEX = PUBLIC_KEY.toString('hex');
const CORE_REGTEST = bitcoin.networks.regtest;
const SOURCE_PAYMENT = bitcoin.payments.p2pkh({ pubkey: PUBLIC_KEY, network: CORE_REGTEST });
const SOURCE = SOURCE_PAYMENT.address;
const COUNTERPARTY_SOURCE = counterpartySend.request.source;
// Read the recorded source key: Counterparty puts it last in every 1-of-3 carrier.
const MPMA_SOURCE_KEY_HEX = Buffer.from(
    bitcoin.script.decompile(bitcoin.Transaction.fromHex(counterpartyMpma.rawHex).outs[0].script)[3],
).toString('hex');
const MPMA_INPUT_COUNT = bitcoin.Transaction.fromHex(counterpartyMpma.rawHex).ins.length;

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function bareMultisigScript(marker) {
    const first = Buffer.from(`02${marker.repeat(64).slice(0, 64)}`, 'hex');
    const second = Buffer.from(`03${(marker + 1).repeat(64).slice(0, 64)}`, 'hex');
    return bitcoin.script.compile([
        bitcoin.opcodes.OP_1,
        first,
        second,
        PUBLIC_KEY,
        bitcoin.opcodes.OP_3,
        bitcoin.opcodes.OP_CHECKMULTISIG,
    ]);
}

function previousTransaction() {
    const transaction = new bitcoin.Transaction();
    transaction.version = 1;
    transaction.addInput(Buffer.alloc(32, 7), 0xffffffff);
    transaction.addOutput(SOURCE_PAYMENT.output, 10_000_000);
    return transaction;
}

function unsignedPsbt(rawTransaction) {
    const transaction = bitcoin.Transaction.fromHex(rawTransaction);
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
    return psbt.toBase64();
}

function multiSendTransaction(previous, { extraOutput = false, carrierValue = 1_000_000 } = {}) {
    const transaction = new bitcoin.Transaction();
    transaction.version = 1;
    transaction.addInput(previous.getHash(), 0);
    transaction.addOutput(bareMultisigScript('1'), carrierValue);
    transaction.addOutput(bareMultisigScript('2'), carrierValue);
    if (extraOutput) {
        const attacker = bitcoin.payments.p2pkh({
            hash: Buffer.alloc(20, 9),
            network: CORE_REGTEST,
        });
        transaction.addOutput(attacker.output, 500_000);
    }
    transaction.addOutput(
        SOURCE_PAYMENT.output,
        10_000_000 - (2 * carrierValue) - (extraOutput ? 500_000 : 0) - 1_000_000,
    );
    return transaction;
}

function actionData(source = SOURCE) {
    return {
        action: 'SEND',
        params: {
            TICK: 'XDP',
            LEGS: [
                { TICK: 'XDP', AMOUNT: '1', DESTINATION: source },
                { TICK: 'PWMSEND', AMOUNT: '2', DESTINATION: source },
            ],
        },
    };
}

function counterpartyActionData() {
    return {
        action: 'SEND',
        params: {
            TICK: 'XCP',
            LEGS: [
                { TICK: 'XCP', AMOUNT: '1', DESTINATION: COUNTERPARTY_SOURCE },
                { TICK: 'XCP', AMOUNT: '2', DESTINATION: COUNTERPARTY_SOURCE },
            ],
        },
    };
}

function dogepartySdk({ extraOutput = false, carrierValue = 1_000_000 } = {}) {
    const previous = previousTransaction();
    const transaction = multiSendTransaction(previous, { extraOutput, carrierValue });
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
        const body = JSON.parse(String(init?.body));
        calls.push(body);
        if (body.method === 'getrawtransaction') {
            return json({ result: { hex: previous.toHex() }, id: body.id, jsonrpc: '2.0' });
        }
        if (body.method === 'get_asset_info') {
            return json({ result: [{ asset: 'PWMSEND', divisible: true }], id: body.id, jsonrpc: '2.0' });
        }
        if (body.method === 'create_send') {
            return json({
                result: {
                    doge_in: 10_000_000,
                    doge_out: (2 * carrierValue) + (extraOutput ? 500_000 : 0),
                    doge_change: 10_000_000 - (2 * carrierValue)
                        - (extraOutput ? 500_000 : 0) - 1_000_000,
                    doge_fee: 1_000_000,
                    tx_hex: transaction.toHex(),
                },
                id: body.id,
                jsonrpc: '2.0',
            });
        }
        throw new Error(`Unexpected Dogeparty method ${body.method}`);
    }));
    const sdk = createPartySdkFactory(XChainSDK)({
        network: 'dogecoin-regtest',
        explorerUrl: 'https://dogeparty.example/rpc',
    });
    return { sdk, calls };
}

async function composeDogepartyMultiSend(options) {
    const { sdk, calls } = dogepartySdk(options);
    const composed = await composePartySendForConfirm({
        sdk,
        actionData: actionData(),
        encoderOpts: {
            pubkey: PUBLIC_KEY_HEX,
            change: SOURCE,
            feePerKb: 1_000_000,
        },
        source: SOURCE,
    });
    return { sdk, calls, composed };
}

function assertApproved(sdk, composed) {
    return assertNoTamper({
        psbtHex: composed.psbt,
        expected: composed.expectedOutputs,
        ownAddresses: [SOURCE],
        decomposePsbt: (hex) => sdk.wallet.decomposePsbt(hex),
        actionString: composed.actionString,
        decodeActionFromPsbt: (hex) => sdk.decoder.decodeActionStringFromPsbt(hex),
        psbt: composed.psbt,
        carrierScripts: [],
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet multi-send compose and signing', () => {
    it('composes Counterparty MPMA with multisig and approves its exact carriers', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            requests.push(String(input));
            const request = new URL(String(input));
            if (request.searchParams.get('encoding') === 'opreturn') {
                return json({ error: 'One `OP_RETURN` output per transaction' }, 400);
            }
            return json({
                result: {
                    ...counterpartySend.response.result,
                    rawtransaction: counterpartyMpma.rawHex,
                    psbt: unsignedPsbt(counterpartyMpma.rawHex),
                    inputs_values: Array(MPMA_INPUT_COUNT)
                        .fill(counterpartySend.response.result.inputs_values[0]),
                    lock_scripts: Array(MPMA_INPUT_COUNT).fill(`0014${'11'.repeat(20)}`),
                },
            });
        }));
        const sdk = createPartySdkFactory(XChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });

        const composed = await sdk.party.composeAction('mpma', {
            actionData: counterpartyActionData(),
            sourceAddress: COUNTERPARTY_SOURCE,
            publicKey: MPMA_SOURCE_KEY_HEX,
            change: COUNTERPARTY_SOURCE,
            feePerKb: 1000,
        });

        const composeRequests = requests.map((request) => new URL(request));
        expect(composeRequests[0].pathname).toBe(`/v2/addresses/${COUNTERPARTY_SOURCE}/compose/mpma`);
        expect(composeRequests.map((request) => request.searchParams.get('encoding')))
            .toEqual(['multisig']);
        expect(composeRequests[0].searchParams.getAll('assets')).toEqual(['XCP,XCP']);
        expect(composed.encoding).toBe('MULTISIGN');
        expect(composed.carrierOutputs).toHaveLength(6);
        expect(composed.networkFeeSats).toBe(counterpartySend.response.result.btc_fee);

        const transaction = bitcoin.Transaction.fromHex(counterpartyMpma.rawHex);
        const outputs = transaction.outs.map((output) => {
            let address = null;
            try { address = bitcoin.address.fromOutputScript(output.script, bitcoin.networks.bitcoin); } catch {}
            return {
                address,
                scriptPubKeyHex: output.script.toString('hex'),
                scriptType: address ? 'p2pkh' : 'unknown',
                value: output.value,
            };
        });
        const expected = buildExpectedOutputs({
            customOutputs: composed.expectedOutputs,
            encoding: composed.encoding,
            carrierOutputs: composed.carrierOutputs,
        });
        expect(assertNoTamper({
            psbtHex: composed.psbt,
            expected,
            ownAddresses: outputs.flatMap((output) => output.address ? [output.address] : []),
            decomposePsbt: () => ({ inputs: [], outputs }),
            actionString: composed.actionString,
            decodeActionFromPsbt: () => ({ ok: false, reason: 'no-op-return' }),
            psbt: composed.psbt,
            carrierScripts: [],
        }).outputSet).toMatchObject({ ok: true, carrierCount: 6 });
    });

    it('composes distinct text and hex memos for each recipient', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            requests.push(String(input));
            return json({
                result: {
                    ...counterpartySend.response.result,
                    rawtransaction: counterpartyMpma.rawHex,
                    psbt: unsignedPsbt(counterpartyMpma.rawHex),
                    inputs_values: Array(MPMA_INPUT_COUNT)
                        .fill(counterpartySend.response.result.inputs_values[0]),
                    lock_scripts: Array(MPMA_INPUT_COUNT).fill(`0014${'11'.repeat(20)}`),
                },
            });
        }));
        const counterparty = createPartySdkFactory(XChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });
        const memos = {
            action: 'SEND',
            params: {
                TICK: 'XCP',
                LEGS: [
                    { AMOUNT: '1', DESTINATION: COUNTERPARTY_SOURCE, MEMO: 'first' },
                    {
                        AMOUNT: '2',
                        DESTINATION: COUNTERPARTY_SOURCE,
                        MEMO: 'ab'.repeat(34),
                        MEMO_IS_HEX: true,
                    },
                ],
            },
        };

        await counterparty.party.composeAction('mpma', {
            actionData: memos,
            sourceAddress: COUNTERPARTY_SOURCE,
            publicKey: MPMA_SOURCE_KEY_HEX,
            change: COUNTERPARTY_SOURCE,
            feePerKb: 1000,
        });

        const counterpartyRequest = new URL(requests[0]);
        expect(counterpartyRequest.searchParams.getAll('memos')).toEqual([
            'first', 'ab'.repeat(34),
        ]);
        expect(counterpartyRequest.searchParams.getAll('memos_are_hex')).toEqual([
            'false', 'true',
        ]);

        const { sdk: dogeparty, calls } = dogepartySdk();
        await composePartySendForConfirm({
            sdk: dogeparty,
            actionData: {
                ...memos,
                params: {
                    ...memos.params,
                    TICK: 'XDP',
                    LEGS: memos.params.LEGS.map((leg) => ({
                        ...leg,
                        DESTINATION: SOURCE,
                    })),
                },
            },
            encoderOpts: {
                pubkey: PUBLIC_KEY_HEX,
                change: SOURCE,
                feePerKb: 1_000_000,
            },
            source: SOURCE,
        });

        const dogepartyRequest = calls.find(({ method }) => method === 'create_send');
        expect(dogepartyRequest.params).toMatchObject({
            memo: ['first', 'ab'.repeat(34)],
            memo_is_hex: [false, true],
        });
    });

    it('refuses an oversized per-recipient memo before protocol compose', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(XChainSDK)({
            network: 'bitcoin-testnet',
            explorerUrl: 'https://counterparty.example',
        });
        const oversized = counterpartyActionData();
        oversized.params.LEGS[1].MEMO = 'x'.repeat(35);

        await expect(sdk.party.composeAction('mpma', {
            actionData: oversized,
            sourceAddress: COUNTERPARTY_SOURCE,
            publicKey: MPMA_SOURCE_KEY_HEX,
            change: COUNTERPARTY_SOURCE,
            feePerKb: 1000,
        })).rejects.toThrow('Send leg 2 memo exceeds the 34-byte protocol limit');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('approves and signs a two-asset Dogeparty PSBT with bare-multisig data outputs', async () => {
        const { sdk, calls, composed } = await composeDogepartyMultiSend();
        const approval = assertApproved(sdk, composed);
        expect(approval.outputSet).toMatchObject({ ok: true, carrierCount: 2 });
        expect(composed.encoding).toBe('MULTISIGN');
        expect(composed.expectedOutputs.carrierExactCount).toBe(2);

        const create = calls.find(({ method }) => method === 'create_send');
        expect(create.params).toMatchObject({
            asset: ['XDP', 'PWMSEND'],
            quantity: [100_000_000, 200_000_000],
            encoding: 'auto',
            multisig_dust_size: 1_000_000,
        });

        const signer = new SoftwareSigner({
            id: 'party-dogeparty-software',
            displayName: 'PartyWallet software signer',
            chainRegistry: defaultRegistry(),
            walletEncryption: {},
            sdkRegistry: { get: () => sdk },
        });
        signer._acceptUnlockedState({
            mnemonicBytes: new Uint8Array(0),
            seed: new Uint8Array(0),
            importedWifs: new Map(),
            masterKey: null,
        });
        signer._resolveWifForEntry = () => encodeWif(PRIVATE_KEY, 0xef);

        const signed = await signer.signPsbt({
            psbtHex: composed.psbt,
            chainId: 'dogecoin-regtest',
            signingPaths: [{ inputIndex: 0, addressId: 'fixture-key' }],
        });

        expect(signed.txHex).toMatch(/^[0-9a-f]+$/);
        expect(signed.txid).toMatch(/^[0-9a-f]{64}$/);
    });

    it('still rejects an extra spendable output beside valid data carriers', async () => {
        const { sdk, composed } = await composeDogepartyMultiSend({ extraOutput: true });

        expect(() => assertApproved(sdk, composed)).toThrow(expect.objectContaining({
            name: TamperDetectedError.name,
            message: 'The transaction contains 1 output(s) you did not approve.',
        }));
    });

    it('rejects a missing exact data carrier', async () => {
        const { sdk, composed } = await composeDogepartyMultiSend();
        composed.expectedOutputs.carriers.push({
            ...composed.expectedOutputs.carriers[0],
            scriptPubKeyHex: bareMultisigScript('3').toString('hex'),
        });

        expect(() => assertApproved(sdk, composed)).toThrow(expect.objectContaining({
            name: TamperDetectedError.name,
            details: expect.objectContaining({ reason: 'carrier-missing' }),
        }));
    });

    it('rejects bare-multisig outputs above the protocol dust ceiling', async () => {
        const { sdk, composed } = await composeDogepartyMultiSend({ carrierValue: 1_000_001 });

        expect(() => assertApproved(sdk, composed)).toThrow(expect.objectContaining({
            name: TamperDetectedError.name,
        }));
    });
});
