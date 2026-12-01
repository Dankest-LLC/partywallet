// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createRequire } from 'node:module';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { DispenserDetail } from '../../../../packages/core/src/shared/routes/DispenserDetail.jsx';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { useFakeTimeouts } from '../../../helpers/fakeTimeouts.js';

const require = createRequire(import.meta.url);
const bitcoin = require('bitcoinjs-lib');

const CHAIN = 'bitcoin-testnet';
const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const DISPENSER = bitcoin.address.toBase58Check(Buffer.alloc(20, 2), 0x6f);

const sourceAddress = {
    schemaVersion: 4,
    id: 'address-1',
    accountId: 'account-1',
    chain: 'bitcoin',
    network: 'testnet',
    source: 'hd',
    addressType: 'p2pkh',
    derivationPath: "m/44'/1'/0'/0/0",
    address: SOURCE,
    publicKey: PUBLIC_KEY,
    label: 'BTC Address #1',
    pinned: false,
    hidden: false,
    signerId: 'signer-1',
    role: 'receive',
    createdAt: '2026-12-01T00:00:00.000Z',
};

const dispenser = {
    action_index: '42',
    source: DISPENSER,
    address: DISPENSER,
    give_tick: 'PWFIXTURE',
    give_amount: '10',
    get_tick: null,
    get_coin: 'BTC',
    get_amount: '0.00100000',
    fiat: null,
    fiat_amount: null,
    oracle_address: null,
    escrow_remaining: '100',
    status: 'open',
    current_status: 'open',
};

function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
}

function memCollection(initial = []) {
    const records = new Map(initial.map((record) => [record.id, clone(record)]));
    return {
        get: async (id) => clone(records.get(id) ?? null),
        list: async () => Array.from(records.values(), clone),
        put: async (record) => { records.set(record.id, clone(record)); },
        findBy: async (field, value) => Array.from(records.values())
            .filter((record) => record[field] === value)
            .map(clone),
    };
}

function json(body) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function composedResponse(url) {
    const target = new URL(url);
    const method = target.pathname.endsWith('/compose/dispense') ? 'dispense' : 'send';
    const destination = target.searchParams.get(method === 'dispense' ? 'dispenser' : 'destination');
    const quantity = Number(target.searchParams.get('quantity'));
    const input = bitcoin.payments.p2wpkh({
        pubkey: Buffer.from(PUBLIC_KEY, 'hex'),
        network: bitcoin.networks.testnet,
    });
    const carrier = bitcoin.payments.embed({
        data: [Buffer.from(`CNTRPRTY:${method}`, 'utf8')],
    });
    const psbt = new bitcoin.Psbt({ network: bitcoin.networks.testnet });
    psbt.addInput({
        hash: '11'.repeat(32),
        index: 0,
        witnessUtxo: { script: input.output, value: quantity + 10_000 },
    });
    psbt.addOutput({ script: carrier.output, value: 0 });
    psbt.addOutput({ address: destination, value: quantity });
    return {
        result: {
            rawtransaction: psbt.data.globalMap.unsignedTx.toBuffer().toString('hex'),
            psbt: psbt.toBase64(),
            params: {},
            name: method,
        },
    };
}

class LocalXChainSDK {
    constructor() {
        this.wallet = {
            deriveAddress: vi.fn(),
            signPsbt: vi.fn(),
            txidOf: vi.fn(),
            validateAddress: vi.fn(),
            getBitcoinNetwork: () => ({ dustThreshold: 546 }),
            decomposePsbt: (hex) => {
                const psbt = bitcoin.Psbt.fromHex(hex, { network: bitcoin.networks.testnet });
                const transaction = bitcoin.Transaction.fromBuffer(psbt.data.globalMap.unsignedTx.toBuffer());
                return {
                    inputs: psbt.data.inputs.map((input) => ({ value: input.witnessUtxo?.value })),
                    outputs: transaction.outs.map((output) => {
                        let address = null;
                        try {
                            address = bitcoin.address.fromOutputScript(output.script, bitcoin.networks.testnet);
                        } catch {
                            address = null;
                        }
                        return {
                            address,
                            scriptPubKeyHex: output.script.toString('hex'),
                            scriptType: address ? 'p2pkh' : 'unknown',
                            value: output.value,
                        };
                    }),
                };
            },
        };
        this.auth = {};
    }
}

function createHost() {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = String(input);
        urls.push(url);
        return json(composedResponse(url));
    }));
    const sdk = createPartySdkFactory(LocalXChainSDK)({
        network: CHAIN,
        explorerUrl: 'https://counterparty.example',
    });
    sdk.getBalances = vi.fn().mockResolvedValue({ native: null, tokens: [] });
    const vault = {
        wallets: memCollection([{ id: 'wallet-1', schemaVersion: 1, name: 'Wallet', format: 'bip39', importedKeys: [] }]),
        accounts: memCollection([{
            schemaVersion: 2,
            id: 'account-1',
            walletId: 'wallet-1',
            index: 0,
            name: 'Main',
            activeAddressByChainId: {},
            createdAt: '2026-12-01T00:00:00.000Z',
        }]),
        addresses: memCollection([sourceAddress]),
        settings: {
            get: vi.fn().mockResolvedValue({
                schemaVersion: 2,
                activeNetwork: 'testnet',
                fees: {},
                ads: { enabled: false, perChain: {} },
                privacy: { changeAddressRotation: false },
            }),
        },
    };
    const host = createBackgroundHost({
        vault,
        chainRegistry: defaultRegistry(),
        sdkRegistry: { get: () => sdk },
        broadcastQueueStorage: null,
        signThrottleStorage: null,
        logConsoleStorage: null,
    });
    const composeForConfirm = async (request) => {
        const response = await host.handle({ type: 'action.composeForConfirm', request });
        if (!response.ok) throw new Error(response.error?.message || 'Confirm compose failed');
        return response.result;
    };
    return { composeForConfirm, urls };
}

function componentMessaging(composeForConfirm) {
    return {
        getDispenserByActionIndex: vi.fn().mockResolvedValue(dispenser),
        getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN]: [sourceAddress] }),
        getDispenses: vi.fn().mockResolvedValue({ data: [] }),
        getWalletBalances: vi.fn().mockResolvedValue({
            [CHAIN]: [{
                address: SOURCE,
                balances: {
                    native: { tick: 'BTC', quantity: '1000000', divisibility: 8 },
                    tokens: [],
                },
            }],
        }),
        getSettings: vi.fn().mockResolvedValue({}),
        getSignerStatus: vi.fn().mockResolvedValue({ unlocked: false }),
        getDispensersForAddress: vi.fn().mockResolvedValue({ data: [dispenser] }),
        composeForConfirm: vi.fn(composeForConfirm),
        preflight: vi.fn().mockResolvedValue({ verdict: 'pass', findings: [] }),
        reserve: vi.fn().mockResolvedValue(null),
        releaseReservation: vi.fn().mockResolvedValue(null),
        checkInputLiveness: vi.fn().mockResolvedValue({ verdict: 'live', spent: [] }),
        requoteNativeFee: vi.fn().mockResolvedValue(null),
        sendToken: vi.fn(),
        sendAssetHw: vi.fn(),
    };
}

afterEach(() => {
    cleanup();
    resetWalletModes();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet dispenser Buy confirm seam', () => {
    it('composes a DispenserDetail Buy through the shared host dispense route', async () => {
        publishWalletModes({ wallets: [{ id: 'wallet-1', walletMode: 'full' }], activeWalletId: 'wallet-1' });
        useFakeTimeouts();
        const { composeForConfirm, urls } = createHost();
        const messaging = componentMessaging(composeForConfirm);

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <DispenserDetail
                    walletId="wallet-1"
                    chainId={CHAIN}
                    actionIndex={dispenser.action_index}
                    onBack={() => {}}
                    onCanceled={() => {}}
                />
            </MessagingProvider>,
        );
        for (let pass = 0; pass < 3; pass += 1) {
            await act(async () => { await vi.advanceTimersByTimeAsync(400); });
        }
        vi.useRealTimers();
        fireEvent.click(await screen.findByTestId('dispenser-buy-row'));
        const buy = await screen.findByRole('button', { name: /^Buy 1 Dispense$/ });
        await waitFor(() => expect(buy).toBeEnabled());
        fireEvent.click(buy);

        await screen.findByTestId('confirm-approve');
        expect(messaging.composeForConfirm).toHaveBeenCalledWith(expect.objectContaining({
            dispenserBuy: true,
            to: DISPENSER,
            tick: 'BTC',
            amount: '0.001',
        }));
        const endpoint = new URL(urls.find((url) => url.includes('/compose/')));
        expect(endpoint.pathname).toBe(`/v2/addresses/${SOURCE}/compose/dispense`);
        expect(Object.fromEntries(endpoint.searchParams)).toMatchObject({
            dispenser: DISPENSER,
            quantity: '100000',
        });
    });

    it('keeps an ordinary Send to the dispenser address on no-dispense send', async () => {
        const { composeForConfirm, urls } = createHost();
        await composeForConfirm({
            walletId: 'wallet-1',
            chainId: CHAIN,
            from: sourceAddress,
            to: DISPENSER,
            tick: 'BTC',
            amount: '0.001',
            feePerKb: 1000,
        });

        const endpoint = new URL(urls.find((url) => url.includes('/compose/')));
        expect(endpoint.pathname).toBe(`/v2/addresses/${SOURCE}/compose/send`);
        expect(Object.fromEntries(endpoint.searchParams)).toMatchObject({
            destination: DISPENSER,
            asset: 'BTC',
            quantity: '100000',
            no_dispense: 'true',
        });
    });
});
