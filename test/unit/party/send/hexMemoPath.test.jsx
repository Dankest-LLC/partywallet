// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({ overall: 'online', refresh: vi.fn() }),
}));

import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const require = createRequire(import.meta.url);
const bitcoin = require('bitcoinjs-lib');
const counterpartySend = JSON.parse(readFileSync('test/fixtures/counterparty/compose/send.json', 'utf8'));
const dogepartySend = JSON.parse(readFileSync('test/fixtures/dogeparty/create-send.json', 'utf8'));
const dogepartyPrevious = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/getrawtransaction-order.json',
    'utf8',
));

const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const MEMO = 'deadbeef0102030405';
const DOGE_TESTNET = {
    messagePrefix: '\x19Dogecoin Signed Message:\n',
    bech32: 'tdge',
    bip32: { public: 0x043587cf, private: 0x04358394 },
    pubKeyHash: 0x71,
    scriptHash: 0xc4,
    wif: 0xf1,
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

class LocalXChainSDK {
    constructor(options) {
        const network = String(options?.network || '').startsWith('dogecoin-')
            ? DOGE_TESTNET
            : bitcoin.networks.testnet;
        this.wallet = {
            deriveAddress: vi.fn(),
            signPsbt: vi.fn(),
            txidOf: vi.fn(),
            validateAddress: vi.fn(() => ({ valid: true })),
            getBitcoinNetwork: () => network,
            decomposePsbt: (hex) => {
                const psbt = bitcoin.Psbt.fromHex(hex, { network });
                const transaction = bitcoin.Transaction.fromBuffer(psbt.data.globalMap.unsignedTx.toBuffer());
                return {
                    inputs: psbt.data.inputs.map((input) => ({ value: input.witnessUtxo?.value })),
                    outputs: transaction.outs.map((output) => {
                        let address = null;
                        try {
                            address = bitcoin.address.fromOutputScript(output.script, network);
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

function sourceAddress({ chainId, source }) {
    const dogecoin = chainId.startsWith('dogecoin-');
    return {
        schemaVersion: 4,
        id: `${dogecoin ? 'doge' : 'btc'}-address-1`,
        accountId: 'account-1',
        chain: dogecoin ? 'dogecoin' : 'bitcoin',
        network: 'testnet',
        source: 'hd',
        addressType: 'p2pkh',
        derivationPath: "m/44'/1'/0'/0/0",
        address: source,
        publicKey: PUBLIC_KEY,
        label: 'Source',
        pinned: false,
        hidden: false,
        signerId: 'signer-1',
        role: 'receive',
        createdAt: '2026-12-01T00:00:00.000Z',
    };
}

function protocolHarness({ chainId, source, protocol }) {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        if (protocol === 'counterparty') {
            calls.push(String(input));
            return json({
                result: {
                    ...counterpartySend.response.result,
                    lock_scripts: [`0014${'11'.repeat(20)}`],
                },
            });
        }
        const body = JSON.parse(String(init?.body));
        calls.push(body);
        return json(body.method === 'getrawtransaction'
            ? dogepartyPrevious.response
            : dogepartySend.response);
    }));
    const sdk = createPartySdkFactory(LocalXChainSDK)({
        network: chainId,
        explorerUrl: protocol === 'counterparty'
            ? 'https://counterparty.example'
            : 'https://dogeparty.example/rpc',
    });
    const address = sourceAddress({ chainId, source });
    const vault = {
        wallets: memCollection([{
            id: 'wallet-1', schemaVersion: 1, name: 'Wallet', format: 'bip39', importedKeys: [],
        }]),
        accounts: memCollection([{
            schemaVersion: 2,
            id: 'account-1',
            walletId: 'wallet-1',
            index: 0,
            name: 'Main',
            activeAddressByChainId: { [chainId]: address.id },
            createdAt: '2026-12-01T00:00:00.000Z',
        }]),
        addresses: memCollection([address]),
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
    return { address, calls, composeForConfirm };
}

function componentMessaging({ chainId, address, tick, composeForConfirm }) {
    const balances = {
        native: { tick: chainId.startsWith('dogecoin-') ? 'DOGE' : 'BTC', quantity: '100000000', divisibility: 8 },
        tokens: [{ tick, quantity: '1000000000', divisibility: 8 }],
    };
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [address] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [chainId]: address }),
        getAddressBalances: vi.fn().mockResolvedValue(balances),
        getWalletBalances: vi.fn().mockResolvedValue({
            [chainId]: [{ address: address.address, balances, error: null }],
        }),
        listWallets: vi.fn().mockResolvedValue([{ id: 'wallet-1', name: 'Wallet', walletMode: 'full' }]),
        getSettings: vi.fn().mockResolvedValue({
            activeNetwork: 'testnet',
            lastUsedChain: { testnet: chainId },
            grace: { testSendThresholdSats: 0 },
            privacy: { formDraftTtlMs: 0 },
        }),
        updateSettings: vi.fn().mockResolvedValue({}),
        signerReady: vi.fn().mockResolvedValue({ ready: false }),
        getSignerStatus: vi.fn().mockResolvedValue({ unlocked: false }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
        getAddressHistory: vi.fn().mockResolvedValue([]),
        listMultisigReceiveAddresses: vi.fn().mockResolvedValue([]),
        gatedSendReadiness: vi.fn().mockResolvedValue({ state: 'ungated' }),
        composeForConfirm: vi.fn(composeForConfirm),
        preflight: vi.fn().mockResolvedValue({ verdict: 'pass', findings: [] }),
        reserve: vi.fn().mockResolvedValue(null),
        releaseReservation: vi.fn().mockResolvedValue(null),
        checkInputLiveness: vi.fn().mockResolvedValue({ verdict: 'live', spent: [] }),
        requoteNativeFee: vi.fn().mockResolvedValue(null),
    };
    return new Proxy(base, {
        get(target, property) {
            if (property in target) return target[property];
            if (typeof property !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[property] = stub;
            return stub;
        },
    });
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    resetWalletModes();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet Send hex memo production path', () => {
    it.each([
        {
            name: 'Counterparty',
            protocol: 'counterparty',
            chainId: 'bitcoin-testnet',
            tick: 'XCP',
            source: counterpartySend.request.source,
            destination: counterpartySend.request.source,
        },
        {
            name: 'Dogeparty',
            protocol: 'dogeparty',
            chainId: 'dogecoin-testnet',
            tick: 'XDP',
            source: dogepartySend.request.params.source,
            destination: dogepartySend.request.params.destination,
        },
    ])('passes the Raw hex choice to $name compose', async (row) => {
        publishWalletModes({
            wallets: [{ id: 'wallet-1', walletMode: 'full' }],
            activeWalletId: 'wallet-1',
        });
        const harness = protocolHarness(row);
        const messaging = componentMessaging({ ...row, ...harness });

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <Send
                    walletId="wallet-1"
                    accountId="account-1"
                    onBack={() => {}}
                    prefill={{
                        chainId: row.chainId,
                        tick: row.tick,
                        address: row.destination,
                        amount: '1',
                        memo: MEMO,
                    }}
                />
            </MessagingProvider>,
        );

        fireEvent.click(await screen.findByRole('button', { name: /^Memo\b/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Memo format: Text' }));
        fireEvent.click(screen.getByRole('option', { name: 'Raw hex' }));
        fireEvent.click(screen.getByRole('button', { name: 'Send', exact: true }));

        if (row.protocol === 'counterparty') {
            await waitFor(() => expect(harness.calls.some((entry) => String(entry).includes('/compose/send'))).toBe(true));
            const request = new URL(harness.calls.find((entry) => String(entry).includes('/compose/send')));
            expect(request.searchParams.get('memo')).toBe(MEMO);
            expect(request.searchParams.get('memo_is_hex')).toBe('true');
        } else {
            await waitFor(() => expect(harness.calls.some((entry) => entry.method === 'create_send')).toBe(true));
            const request = harness.calls.find((entry) => entry.method === 'create_send');
            expect(request.params).toMatchObject({ memo: MEMO, memo_is_hex: true });
        }
    });
});
