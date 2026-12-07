// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const reachability = vi.hoisted(() => ({ overall: 'normal' }));

vi.mock('../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({
        overall: reachability.overall,
        loading: false,
        perChain: [],
        lastChecked: null,
        refresh: vi.fn(),
        error: null,
    }),
}));

const { MessagingProvider } = await import('../../../packages/core/src/shared/MessagingProvider.jsx');
const { Send } = await import('../../../packages/core/src/shared/routes/Send.jsx');

const BTC = {
    chainId: 'bitcoin-mainnet',
    tick: 'BTC',
    from: 'bc1qsendersendersendersendersendersendersa',
    to: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
    balances: {
        native: { tick: 'BTC', quantity: '300000000', divisibility: 8 },
        tokens: [],
    },
};

const DOGEPARTY = {
    chainId: 'dogecoin-mainnet',
    tick: 'XDP',
    from: 'DHy1Qk7Zx8dCn4eW1sT9pVb2xKq3rLm5Ns',
    to: 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ',
    balances: {
        native: { tick: 'DOGE', quantity: '500000000', divisibility: 8 },
        tokens: [{ tick: 'XDP', quantity: '300000000', divisibility: 8 }],
    },
};

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
    });
    return { promise, resolve, reject };
}

function makeMessaging(fixture, addressRead) {
    const entry = { address: fixture.from, balances: fixture.balances, error: null };
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue({
            [fixture.chainId]: [{
                id: 'source',
                address: fixture.from,
                publicKey: '02ab',
                derivationPath: "m/44'/0'/0'/0/0",
                source: 'hd',
            }],
        }),
        getActiveAddresses: vi.fn().mockResolvedValue({
            [fixture.chainId]: { id: 'source', address: fixture.from },
        }),
        getAddressBalances: vi.fn(() => addressRead()),
        getWalletBalances: vi.fn().mockResolvedValue({ [fixture.chainId]: [entry] }),
        getSettings: vi.fn().mockResolvedValue({
            walletMode: 'full',
            activeNetwork: 'mainnet',
            grace: { testSendThresholdSats: 0 },
        }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
        gatedSendReadiness: vi.fn().mockResolvedValue({ state: 'ungated' }),
    };
    return new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[prop] = stub;
            return stub;
        },
    });
}

function tree(fixture, messaging) {
    return (
        <MessagingProvider shell="web" messaging={messaging}>
            <Send
                walletId="wallet-1"
                prefill={{
                    chainId: fixture.chainId,
                    tick: fixture.tick,
                    address: fixture.to,
                    amount: '999999',
                }}
                onBack={() => {}}
            />
        </MessagingProvider>
    );
}

async function expectOverBalance(fixture) {
    const amount = await screen.findByLabelText(/^Amount \(/);
    await waitFor(() => expect(amount).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Amount exceeds the available balance.')).toBeInTheDocument();
    expect(screen.getByText(`3 ${fixture.tick} available`)).toBeInTheDocument();
}

beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reachability.overall = 'normal';
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('Send over-balance validation after a balance read', () => {
    it.each([
        ['native coin on Counterparty', BTC],
        ['token on Dogeparty', DOGEPARTY],
    ])('shows the Amount error when the delayed %s balance resolves during a degraded verdict', async (_name, fixture) => {
        reachability.overall = 'degraded';
        const read = deferred();
        render(tree(fixture, makeMessaging(fixture, () => read.promise)));

        const amount = await screen.findByLabelText(/^Amount \(/);
        expect(amount).not.toHaveAttribute('aria-invalid');

        await act(async () => { read.resolve(fixture.balances); });

        await expectOverBalance(fixture);
    });

    it.each([
        ['native coin on Counterparty', BTC],
        ['token on Dogeparty', DOGEPARTY],
    ])('keeps the %s Amount error while a same-source refetch is slow and after it fails', async (_name, fixture) => {
        const firstMessaging = makeMessaging(fixture, () => Promise.resolve(fixture.balances));
        const view = render(tree(fixture, firstMessaging));
        await expectOverBalance(fixture);

        const reread = deferred();
        const nextMessaging = makeMessaging(fixture, () => reread.promise);
        view.rerender(tree(fixture, nextMessaging));

        await waitFor(() => expect(nextMessaging.getAddressBalances).toHaveBeenCalled());
        expect(screen.getByLabelText(/^Amount \(/)).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByText('Amount exceeds the available balance.')).toBeInTheDocument();

        await act(async () => { reread.reject(new Error('fresh balance read failed')); });

        expect(screen.getByLabelText(/^Amount \(/)).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByText('Amount exceeds the available balance.')).toBeInTheDocument();
    });
});
