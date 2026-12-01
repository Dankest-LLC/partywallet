// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CoinpayAutopayWatcher } from '../../../../packages/core/src/notifications/CoinpayAutopayWatcher.js';
import { _resetCoinpayBatching } from '../../../../packages/core/src/flows/coinpayQueries.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { SoftwareSigner } from '../../../../packages/core/src/signers/SoftwareSigner.js';
import { encodeWif } from '../../../../packages/core/src/crypto/wif.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { rc4 } from '../../../../packages/protocol-counterparty/src/decoder/binary.ts';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const bitcoin = require('bitcoinjs-lib');
const secp256k1 = require('@bitcoinerlab/secp256k1');

const ORDER_TXID = '12'.repeat(32);
const OTHER_TXID = '34'.repeat(32);
const MATCH_ID = `${ORDER_TXID}_${OTHER_TXID}`;
const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const PRIVATE_KEY = Uint8Array.from([...new Uint8Array(31), 1]);
const BITCOIN_PAYER = 'mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r';
const BITCOIN_PAYEE = 'n2eMqTT929pb1RDNuqEnxdaLau1rxy3efi';
const DOGE_PAYER = 'nesRpRaAbTDmZHwmzBkLd2AtF7Z9L9z5S2';
const DOGE_PROTOCOL_PAYER = DOGE_PAYER;
const DOGE_PROTOCOL_PAYEE = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const DOGE_PAYEE = DOGE_PROTOCOL_PAYEE;
const PAYMENT_BASE = 50_000_000;
const BROADCAST_TXID = 'ab'.repeat(32);

function decomposePsbt(psbtHex, network) {
    const psbt = bitcoin.Psbt.fromHex(psbtHex, { network });
    const inputs = psbt.txInputs.map((input, index) => {
        const map = psbt.data.inputs[index];
        const previous = map.witnessUtxo
            ?? bitcoin.Transaction.fromBuffer(map.nonWitnessUtxo).outs[input.index];
        return { value: previous.value, sequence: input.sequence };
    });
    const outputs = psbt.txOutputs.map((output) => {
        let address = null;
        try { address = bitcoin.address.fromOutputScript(output.script, network); }
        catch { /* protocol carrier */ }
        return {
            address,
            value: output.value,
            scriptPubKeyHex: output.script.toString('hex'),
            scriptType: address ? 'p2pkh' : 'unknown',
        };
    });
    return { inputs, outputs };
}

class TestXChainSDK extends XChainSDK {
    constructor(options) {
        super(options);
        const network = options.network.startsWith('dogecoin')
            ? { ...bitcoin.networks.testnet, pubKeyHash: 0x71, scriptHash: 0xc4, wif: 0xf1 }
            : bitcoin.networks.testnet;
        this.wallet.decomposePsbt = (psbtHex) => decomposePsbt(psbtHex, network);
        this.wallet.signPsbt = (psbtHex, _wif, { inputIndices } = {}) => {
            const psbt = bitcoin.Psbt.fromHex(psbtHex, { network });
            const key = {
                publicKey: Buffer.from(PUBLIC_KEY, 'hex'),
                sign: (hash) => Buffer.from(secp256k1.sign(
                    Uint8Array.from(hash), PRIVATE_KEY,
                )),
            };
            for (const index of inputIndices ?? psbt.txInputs.keys()) psbt.signInput(index, key);
            psbt.finalizeAllInputs();
            const transaction = psbt.extractTransaction();
            return { psbtHex: psbt.toHex(), txHex: transaction.toHex(), txid: transaction.getId() };
        };
    }
}

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function rawMatch(protocol, expiry) {
    return {
        id: MATCH_ID,
        tx0_index: 77,
        tx0_hash: ORDER_TXID,
        tx1_index: 88,
        tx1_hash: OTHER_TXID,
        tx0_address: protocol === 'dogeparty' ? DOGE_PROTOCOL_PAYER : BITCOIN_PAYER,
        tx1_address: protocol === 'dogeparty' ? DOGE_PROTOCOL_PAYEE : BITCOIN_PAYEE,
        forward_asset: protocol === 'dogeparty' ? 'DOGE' : 'BTC',
        forward_quantity: PAYMENT_BASE,
        forward_quantity_normalized: '0.5',
        backward_asset: 'UNHELD',
        backward_quantity: 1,
        backward_quantity_normalized: '1',
        backward_asset_info: { divisible: false },
        block_index: 100,
        match_expire_index: expiry,
        status: 'pending',
    };
}

function protocolTransaction(protocol, { tampered = false } = {}) {
    const network = protocol === 'counterparty'
        ? bitcoin.networks.regtest
        : { ...bitcoin.networks.testnet, pubKeyHash: 0x71, scriptHash: 0xc4, wif: 0xf1 };
    const source = protocol === 'counterparty' ? BITCOIN_PAYER : DOGE_PAYER;
    const payee = protocol === 'counterparty' ? BITCOIN_PAYEE : DOGE_PAYEE;
    const sourcePayment = bitcoin.payments.p2pkh({ pubkey: Buffer.from(PUBLIC_KEY, 'hex'), network });
    const fundingPayment = protocol === 'counterparty'
        ? bitcoin.payments.p2wpkh({ pubkey: Buffer.from(PUBLIC_KEY, 'hex'), network })
        : sourcePayment;
    const previous = new bitcoin.Transaction();
    previous.addInput(Buffer.alloc(32), 0xffffffff);
    previous.addOutput(fundingPayment.output, 100_000_000);
    const message = Buffer.concat([
        Buffer.from(protocol === 'counterparty' ? 'CNTRPRTY' : 'XX'),
        Buffer.from([0, 0, 0, 11]),
        Buffer.from(ORDER_TXID, 'hex'),
        Buffer.from(OTHER_TXID, 'hex'),
    ]);
    const carrier = bitcoin.script.compile([
        bitcoin.opcodes.OP_RETURN,
        Buffer.from(rc4(message, Buffer.from(previous.getId(), 'hex'))),
    ]);
    const recipient = tampered ? source : payee;
    if (protocol === 'counterparty') {
        const psbt = new bitcoin.Psbt({ network });
        psbt.addInput({
            hash: previous.getId(),
            index: 0,
            witnessUtxo: { script: fundingPayment.output, value: 100_000_000 },
        });
        psbt.addOutput({ address: recipient, value: PAYMENT_BASE });
        psbt.addOutput({ script: carrier, value: 0 });
        psbt.addOutput({ address: source, value: 49_990_000 });
        return {
            rawtransaction: psbt.data.globalMap.unsignedTx.toBuffer().toString('hex'),
            psbt: psbt.toBase64(),
            lock_scripts: [fundingPayment.output.toString('hex')],
            inputs_values: [100_000_000],
            btc_fee: 10_000,
            previousHex: previous.toHex(),
        };
    }
    const unsigned = new bitcoin.Transaction();
    unsigned.addInput(previous.getHash(), 0);
    unsigned.addOutput(bitcoin.address.toOutputScript(recipient, network), PAYMENT_BASE);
    unsigned.addOutput(carrier, 0);
    unsigned.addOutput(sourcePayment.output, 49_990_000);
    return {
        tx_hex: unsigned.toHex(),
        previousHex: previous.toHex(),
        doge_in: 100_000_000,
        doge_out: PAYMENT_BASE,
        doge_change: 49_990_000,
        doge_fee: 10_000,
    };
}

function counterpartyFetch(expiry, tip, composed, requests) {
    const match = rawMatch('counterparty', expiry);
    return vi.fn(async (input, init = {}) => {
        const url = new URL(String(input));
        requests.push({ url: String(input), init });
        if (url.pathname === '/v2/') return json({
            result: { counterparty_height: tip, backend_height: tip, network: 'regtest' },
        });
        if (url.pathname === `/v2/transactions/${ORDER_TXID}`) return json({
            result: {
                tx_hash: ORDER_TXID,
                tx_index: 77,
                transaction_type: 'order',
                events: [{ event: 'OPEN_ORDER', params: { tx_index: 77, status: 'open' } }],
            },
        });
        if (url.pathname.includes('/v2/bitcoin/transactions/')) {
            return json({ result: { hex: composed.previousHex } });
        }
        if (url.pathname === '/v2/order_matches') return json({ result: [match], result_count: 1 });
        if (url.pathname.endsWith('/compose/btcpay')) return json({ result: composed });
        if (url.pathname === '/v2/bitcoin/transactions' && init.method === 'POST') {
            return json({ result: BROADCAST_TXID });
        }
        return json({ error: 'fixture miss' }, 404);
    });
}

function dogepartyFetch(expiry, tip, composed, requests) {
    const match = rawMatch('dogeparty', expiry);
    return vi.fn(async (input, init) => {
        if (String(input).endsWith('/api/send_tx')) {
            requests.push({ url: String(input), request: { method: 'sendrawtransaction' } });
            return json({ tx_hash: BROADCAST_TXID });
        }
        const request = JSON.parse(String(init.body));
        requests.push({ url: String(input), request });
        const filters = Array.isArray(request.params?.filters)
            ? request.params.filters
            : [request.params?.filters].filter(Boolean);
        let result = [];
        if (request.method === 'get_running_info') result = { last_block: { block_index: tip } };
        else if (request.method === 'fee_per_kb') result = 1000;
        else if (request.method === 'get_transactions') result = [{ tx_hash: ORDER_TXID, tx_index: 77 }];
        else if (request.method === 'get_orders') result = [{ tx_hash: ORDER_TXID, tx_index: 77, status: 'open' }];
        else if (request.method === 'get_order_matches') {
            const field = filters[0]?.field;
            result = field === 'tx1_address' ? [] : [match];
        } else if (request.method === 'create_dogepay') result = composed;
        else if (request.method === 'getrawtransaction') result = { hex: composed.previousHex };
        else if (request.method === 'sendrawtransaction') result = BROADCAST_TXID;
        return json({ jsonrpc: '2.0', id: request.id, result });
    });
}

function makeVault({ chainId, coin, network, sourceAddress, publicKey }) {
    const consent = {
        schemaVersion: 1,
        id: `${chainId}::${ORDER_TXID}`,
        walletId: 'wallet-1',
        chainId,
        sourceAddress,
        txid: ORDER_TXID,
        orderActionIndex: null,
        giveCoinAmount: '10',
        getTick: 'UNHELD',
        getAmount: '10',
        autopay: true,
        payments: [],
        createdAt: new Date(0).toISOString(),
    };
    const consents = new Map([[consent.id, consent]]);
    const leases = new Map();
    const pending = new Map();
    return {
        consents,
        settings: {
            get: vi.fn(async () => ({ ads: { enabled: false, perChain: {} } })),
            put: vi.fn(async () => {}),
        },
        autopayOrders: {
            get: vi.fn(async (id) => consents.get(id) ?? null),
            list: vi.fn(async () => [...consents.values()]),
            put: vi.fn(async (row) => { consents.set(row.id, row); }),
        },
        autopayLeases: {
            get: vi.fn(async (id) => leases.get(id) ?? null),
            put: vi.fn(async (row) => { leases.set(row.id, row); }),
        },
        pendingTxs: {
            list: vi.fn(async () => [...pending.values()]),
            get: vi.fn(async (id) => pending.get(id) ?? null),
            put: vi.fn(async (row) => { pending.set(row.id, row); }),
        },
        wallets: { get: vi.fn(async () => ({
            id: 'wallet-1', importedKeys: [{ addressId: 'address-1' }],
        })) },
        accounts: {
            get: vi.fn(async () => ({ id: 'account-1', walletId: 'wallet-1' })),
            findBy: vi.fn(async () => [{ id: 'account-1', walletId: 'wallet-1' }]),
        },
        addresses: {
            list: vi.fn(async () => [{
                id: 'address-1',
                accountId: null,
                source: 'imported-wif',
                chain: coin,
                network,
                address: sourceAddress,
                publicKey,
                derivationPath: null,
            }]),
        },
    };
}

function softwareSigner(sdk, chainRegistry, wifVersion) {
    const signer = new SoftwareSigner({
        id: 'party-autopay',
        displayName: 'PartyWallet software signer',
        chainRegistry,
        walletEncryption: {},
        sdkRegistry: { get: () => sdk },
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

async function drive(protocol, expiry, { tampered = false } = {}) {
    const tip = 102;
    const chainId = protocol === 'counterparty' ? 'bitcoin-regtest' : 'dogecoin-testnet';
    const coin = protocol === 'counterparty' ? 'bitcoin' : 'dogecoin';
    const network = protocol === 'counterparty' ? 'regtest' : 'testnet';
    const sourceAddress = protocol === 'counterparty' ? BITCOIN_PAYER : DOGE_PAYER;
    const composed = protocolTransaction(protocol, { tampered });
    const requests = [];
    vi.stubGlobal('fetch', protocol === 'counterparty'
        ? counterpartyFetch(expiry, tip, composed, requests)
        : dogepartyFetch(expiry, tip, composed, requests));
    const sdk = createPartySdkFactory(TestXChainSDK)({
        network: chainId,
        ...(protocol === 'counterparty'
            ? { explorerUrl: 'http://127.0.0.1:24000' }
            : {
                explorerUrl: 'http://127.0.0.1:24005/rpc/',
            }),
    });
    const vault = makeVault({ chainId, coin, network, sourceAddress, publicKey: PUBLIC_KEY });
    const sdkRegistry = { get: vi.fn(() => sdk) };
    const chainRegistry = defaultRegistry();
    const signer = softwareSigner(sdk, chainRegistry, protocol === 'counterparty' ? 0xef : 0xf1);
    const signPsbt = vi.spyOn(signer, 'signPsbt');
    const notify = vi.fn(async () => {});
    const logger = { debug: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const watcher = new CoinpayAutopayWatcher({
        vault,
        sdkRegistry,
        chainRegistry,
        getSigner: () => signer,
        getSettings: async () => ({ notifications: { incomingReceipts: true } }),
        notify,
        shellKind: 'web',
        logger,
    });
    await watcher.pollOnce();
    return { notify, sdk, vault, signPsbt, requests };
}

afterEach(() => {
    _resetCoinpayBatching();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet auto pay protocol path', () => {
    it.each(['counterparty', 'dogeparty'])(
        'composes, software-signs, and broadcasts a depth-confirmed pending %s match',
        async (protocol) => {
            const { notify, sdk, vault, signPsbt, requests } = await drive(protocol, 200);

            expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: 'coinpay-autopaid' }));
            expect([...vault.consents.values()][0].orderActionIndex).toBe('77');
            const status = await sdk.getStatus();
            expect(Object.values(status.last_block)).toContain(102);
            expect(signPsbt).toHaveBeenCalledTimes(1);
            expect(requests.some((request) => (
                protocol === 'counterparty'
                    ? new URL(request.url).pathname.endsWith('/compose/btcpay')
                    : request.request.method === 'create_dogepay'
            ))).toBe(true);
            expect(requests.some((request) => (
                protocol === 'counterparty'
                    ? new URL(request.url).pathname === '/v2/bitcoin/transactions'
                        && request.init.method === 'POST'
                    : request.request.method === 'sendrawtransaction'
            ))).toBe(true);
            expect([...vault.consents.values()][0]).toMatchObject({
                orderActionIndex: '77',
                payments: [{
                    orderMatchActionIndex: MATCH_ID,
                    txid: expect.stringMatching(/^[0-9a-f]{64}$/),
                }],
            });
        },
    );

    it.each(['counterparty', 'dogeparty'])(
        'skips a pending %s match at its expiry block',
        async (protocol) => {
            const { signPsbt, vault } = await drive(protocol, 101);

            expect(signPsbt).not.toHaveBeenCalled();
            expect([...vault.consents.values()][0].payments).toEqual([]);
        },
    );

    it('refuses a protocol-composed transaction whose payment output was tampered', async () => {
        const { notify, signPsbt, requests } = await drive('counterparty', 200, { tampered: true });

        expect(signPsbt).not.toHaveBeenCalled();
        expect(requests.some(({ url, init }) => (
            new URL(url).pathname === '/v2/bitcoin/transactions' && init.method === 'POST'
        ))).toBe(false);
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: 'coinpay-autopay-manual' }));
    });
});
