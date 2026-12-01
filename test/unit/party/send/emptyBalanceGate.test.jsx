// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({ overall: 'degraded', refresh: vi.fn() }),
}));

import { shapeFromReads } from '../../../../packages/core/src/flows/balances.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const CHAIN_ID = 'bitcoin-mainnet';
const DOGE_CHAIN_ID = 'dogecoin-mainnet';
const TESTNET_CHAIN_ID = 'bitcoin-testnet';
const ADDRESS = '1EmptyPartyWalletAddress1111111114oLvT2';
const DOGE_ADDRESS = 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';

// Preserve the response envelopes recorded for an unused Counterparty address.
const EMPTY_BALANCES = { result: [], next_cursor: null, result_count: 0 };
const EMPTY_UTXOS = { result: [], result_count: 0 };

class LocalXChainSDK {
    constructor(options) {
        this.wallet = {
            validateAddress: vi.fn(() => ({ valid: true, network: options.network })),
            getBitcoinNetwork: vi.fn(() => ({ name: options.network })),
        };
        this.auth = {};
    }
}

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function partyShape(sdk, { address = ADDRESS, chainId = CHAIN_ID, coin = 'bitcoin' } = {}) {
    return Promise.all([
        sdk.getBalances(address),
        sdk.getAddress(address),
    ]).then(([balResp, addrResp]) => shapeFromReads({
        balResp,
        addrResp,
        nativeTicker: coin === 'bitcoin' ? 'BTC' : 'DOGE',
        descriptor: { id: chainId, coin, networkKind: 'mainnet' },
        address,
    }));
}

function mount(fetchImpl) {
    vi.stubGlobal('fetch', vi.fn(fetchImpl));
    const bitcoinSdk = createPartySdkFactory(LocalXChainSDK)({
        network: CHAIN_ID,
        explorerUrl: 'https://btc.fixture',
    });
    const dogecoinSdk = createPartySdkFactory(LocalXChainSDK)({
        network: DOGE_CHAIN_ID,
        explorerUrl: 'https://doge.fixture/rpc/',
    });
    const readShape = () => partyShape(bitcoinSdk);
    const readDogeShape = () => partyShape(dogecoinSdk, {
        address: DOGE_ADDRESS,
        chainId: DOGE_CHAIN_ID,
        coin: 'dogecoin',
    });
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue({
            [CHAIN_ID]: [{
                id: 'address-1',
                address: ADDRESS,
                publicKey: '02ab',
                derivationPath: "m/44'/0'/0'/0/0",
                source: 'hd',
            }],
        }),
        getAddressBalances: vi.fn(readShape),
        getWalletBalances: vi.fn(async () => {
            try {
                return {
                    [CHAIN_ID]: [{ address: ADDRESS, balances: await readShape(), error: null }],
                    [DOGE_CHAIN_ID]: [{ address: DOGE_ADDRESS, balances: await readDogeShape(), error: null }],
                    // A stored inactive-network address is not evidence that this read failed.
                    [TESTNET_CHAIN_ID]: [{ address: 'testnet-unused', balances: null, error: 'not read' }],
                };
            } catch (error) {
                return {
                    [CHAIN_ID]: [{
                        address: ADDRESS,
                        balances: null,
                        error: error instanceof Error ? error.message : String(error),
                    }],
                };
            }
        }),
        listWallets: vi.fn().mockResolvedValue([{ id: 'wallet-1', name: 'Party Wallet', walletMode: 'full' }]),
        getSettings: vi.fn().mockResolvedValue({
            activeNetwork: 'mainnet',
            grace: { testSendThresholdSats: 0 },
        }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
        listMultisigReceiveAddresses: vi.fn().mockResolvedValue([]),
    };
    const messaging = new Proxy(base, {
        get(target, property) {
            if (property in target) return target[property];
            if (typeof property !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[property] = stub;
            return stub;
        },
    });

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <Send walletId="wallet-1" accountId="account-1" onBack={() => {}} />
        </MessagingProvider>,
    );
    return { messaging };
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    resetWalletModes();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet Send empty-balance gate', () => {
    it('shows the zero-balance state after complete recorded empty-address responses', async () => {
        const requested = [];
        const dogeMethods = [];
        mount(async (input, init) => {
            const url = new URL(String(input));
            requested.push(url);
            if (url.hostname === 'doge.fixture') {
                const body = JSON.parse(String(init?.body));
                dogeMethods.push(body.method);
                return jsonResponse({ jsonrpc: '2.0', id: body.id, result: [] });
            }
            if (url.pathname.includes('/balances')) return jsonResponse(EMPTY_BALANCES);
            if (url.pathname.includes('/utxos')) return jsonResponse(EMPTY_UTXOS);
            return jsonResponse({ error: 'fixture miss' }, 404);
        });

        expect(await screen.findByRole('heading', { name: 'Nothing to send yet' }))
            .toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: "Balances couldn't be checked" })).toBeNull();
        expect(requested).not.toHaveLength(0);
        expect(requested.filter((url) => url.hostname === 'doge.fixture')).toHaveLength(2);
        expect(dogeMethods.sort()).toEqual(['get_balances', 'get_unspent_txouts']);
        expect(requested.every((url) => !url.hostname.includes('testnet'))).toBe(true);
    });

    it('shows the error state for a real read failure and retries both reads', async () => {
        let failing = true;
        mount(async (input) => {
            if (failing) return jsonResponse({ error: 'read failed' }, 400);
            const url = new URL(String(input));
            if (url.hostname === 'doge.fixture') {
                return jsonResponse({ jsonrpc: '2.0', id: 0, result: [] });
            }
            if (url.pathname.includes('/balances')) return jsonResponse(EMPTY_BALANCES);
            if (url.pathname.includes('/utxos')) return jsonResponse(EMPTY_UTXOS);
            return jsonResponse({ error: 'fixture miss' }, 404);
        });

        expect(await screen.findByRole('heading', { name: "Balances couldn't be checked" }))
            .toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Nothing to send yet' })).toBeNull();

        failing = false;
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Nothing to send yet' })).toBeInTheDocument();
        });
    });
});
