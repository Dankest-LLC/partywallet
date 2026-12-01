// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { TokenHistoryTab } from '../../../../packages/core/src/shared/components/TokenHistoryTab.jsx';
import { ToastHost } from '../../../../packages/core/src/shared/components/ToastHost.jsx';
import { History } from '../../../../packages/core/src/shared/routes/History.jsx';
import { createPartyHistoryMethods } from '../../../../packages/party/src/sdk/history.js';
import { resetBackStackForTests } from '../../../../packages/core/src/ui/backStack.js';

const counterpartyPage1 = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/history-page-1.json',
    'utf8',
));
const counterpartyPage2 = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/history-page-2.json',
    'utf8',
));
const counterpartyMempool = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/mempool.json',
    'utf8',
));
const dogepartyReplay = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/query/replay.json',
    'utf8',
));

const BTC_CHAIN = 'bitcoin-mainnet';
const DOGE_CHAIN = 'dogecoin-mainnet';
const BTC_ADDRESS = 'bc1qwallet1';

function dogepartyResponse(path) {
    return dogepartyReplay.exchanges.find((exchange) => exchange.path === path)?.response;
}

function mappedHistory() {
    const dogeAddress = dogepartyReplay.address;
    const counterparty = createPartyHistoryMethods({
        getHistory: vi.fn(async () => counterpartyPage1),
        getHistoryPage: vi.fn(async () => counterpartyPage2),
        getMempool: vi.fn(async () => counterpartyMempool),
    }, 'counterparty');
    const dogeparty = createPartyHistoryMethods({
        getHistory: vi.fn(async () => ({
            address: dogeAddress,
            confirmed: dogepartyResponse(`/api/history/${dogeAddress}`),
            mempool: dogepartyResponse(`/api/mempool/${dogeAddress}`),
            data: [],
        })),
        getMempool: vi.fn(async () => dogepartyResponse(`/api/mempool/${dogeAddress}`)),
    }, 'dogeparty');
    return { [BTC_CHAIN]: counterparty, [DOGE_CHAIN]: dogeparty };
}

function mountHistory() {
    const methods = mappedHistory();
    const messaging = {
        getAddressesByChain: vi.fn().mockResolvedValue({
            [BTC_CHAIN]: [{ address: BTC_ADDRESS }],
            [DOGE_CHAIN]: [{ address: dogepartyReplay.address }],
        }),
        getAddressHistory: vi.fn(({ chainId, address, opts }) => (
            methods[chainId].getHistory(address, opts || {})
        )),
        getAddressMempool: vi.fn(({ chainId, address }) => (
            methods[chainId].getUnconfirmed(address)
        )),
        getPendingTxsForAddress: vi.fn().mockResolvedValue([]),
        getIndexerWatermark: vi.fn().mockResolvedValue({ watermark: null }),
        listContacts: vi.fn().mockResolvedValue([]),
        getSettings: vi.fn().mockResolvedValue({}),
    };
    const view = render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ToastHost>
                <History walletId="party-history-wallet" accountId="party-history-account" />
            </ToastHost>
        </MessagingProvider>,
    );
    return { messaging, view };
}

function renderedRows(view) {
    return [...view.container.querySelectorAll('[data-history-key]')];
}

beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    globalThis.localStorage?.clear();
    globalThis.sessionStorage?.clear();
    resetBackStackForTests();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 30, 12, 0, 0, 0));
});

afterEach(() => {
    cleanup();
    resetBackStackForTests();
    vi.useRealTimers();
});

describe('PartyWallet History page', () => {
    it('shows recorded protocol rows by default and after Reset Filters', async () => {
        const { view } = mountHistory();

        await waitFor(() => expect(renderedRows(view)).toHaveLength(5));
        expect(screen.queryByText('No results for these filters')).toBeNull();
        expect(screen.getByRole('button', { name: /Transfer.*Confirmed/i })).toBeInTheDocument();
        expect(screen.getAllByText('Pending')).toHaveLength(2);

        const filterButton = screen.getByRole('button', { name: 'History filters' });
        fireEvent.click(filterButton);
        fireEvent.change(screen.getByLabelText('Search history'), { target: { value: 'no fixture matches' } });
        expect(await screen.findByText('No results for "no fixture matches"')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));
        await waitFor(() => expect(renderedRows(view)).toHaveLength(5));
        expect(screen.queryByText(/No results for/)).toBeNull();
        expect(screen.getByLabelText('From date')).toHaveValue('');
        expect(screen.getByLabelText('To date')).toHaveValue('');
    });

    it('shows the recorded Dogeparty row on the native coin History tab', async () => {
        const dogeAddress = dogepartyReplay.address;
        const dogeparty = mappedHistory()[DOGE_CHAIN];
        const messaging = {
            getAddressesByChain: vi.fn().mockResolvedValue({
                [DOGE_CHAIN]: [{ address: dogeAddress }],
            }),
            getAddressHistory: vi.fn(({ address }) => dogeparty.getHistory(address)),
        };

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <TokenHistoryTab
                    walletId="party-history-wallet"
                    chainId={DOGE_CHAIN}
                    tick="DOGE"
                    isNative
                />
            </MessagingProvider>,
        );

        expect(await screen.findByRole('button', { name: /Transfer.*Confirmed/i }))
            .toBeInTheDocument();
    });
});
