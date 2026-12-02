// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { ToastHost } from '../../../../packages/core/src/shared/components/ToastHost.jsx';
import { History } from '../../../../packages/core/src/shared/routes/History.jsx';
import { createPartyHistoryMethods } from '../../../../packages/party/src/sdk/history.js';
import { resetBackStackForTests } from '../../../../packages/core/src/ui/backStack.js';

const BTC_CHAIN = 'bitcoin-regtest';
const DOGE_CHAIN = 'dogecoin-regtest';
const BTC_ADDRESS = 'bcrt1q7gt98vnw24ymat9u06w8dupj6kc80lfcwvcrqr';
const DOGE_WALLET_ADDRESS = 'mojdeqBxwR2QNETWvBxJuJtHPMtkg6vUmf';
const DOGEPARTY_ADDRESS = 'ncQqd3nYMmxA16jgy2cwsZRreNQe3uNUFC';

function mountHistory() {
    const dogepartyQuery = {
        getHistory: vi.fn(async ({ address }) => ({
            address,
            data: [],
            confirmed: {
                data: address === DOGEPARTY_ADDRESS ? [{
                    tx_hash: 'a2890901cb09e76da5a72c731bd81776038c30ec63637a8ad6f36c03fe873a0b',
                    tx_type: 'issuance',
                    asset: 'PWDPNAMED',
                    quantity: '1000',
                    block_index: 249,
                    direction: 'in',
                }] : [],
            },
            mempool: { data: [] },
        })),
        getMempool: vi.fn(async () => ({ data: [] })),
    };
    const dogeparty = createPartyHistoryMethods(dogepartyQuery, 'dogeparty');
    const messaging = {
        getAddressesByChain: vi.fn().mockResolvedValue({
            [BTC_CHAIN]: [{ address: BTC_ADDRESS }],
            [DOGE_CHAIN]: [{ address: DOGE_WALLET_ADDRESS }],
        }),
        getAddressHistory: vi.fn(({ chainId, address, opts }) => {
            if (chainId === DOGE_CHAIN) return dogeparty.getHistory(address, opts || {});
            return Promise.resolve({
                data: [{
                    action_index: 1070,
                    action: 'ISSUE',
                    asset: 'PWPROOFNAMED',
                    quantity: '1000',
                    block_index: 252,
                    timestamp: 1796179380,
                    tx_hash: 'counterparty-history-row',
                    source: address,
                    confirmed: true,
                    party_protocol: 'counterparty',
                }],
                total: 1,
            });
        }),
        getAddressMempool: vi.fn(({ chainId, address }) => (
            chainId === DOGE_CHAIN
                ? dogeparty.getUnconfirmed(address)
                : Promise.resolve({ data: [] })
        )),
        getPendingTxsForAddress: vi.fn().mockResolvedValue([]),
        getIndexerWatermark: vi.fn().mockResolvedValue({ watermark: null }),
        listContacts: vi.fn().mockResolvedValue([]),
        getSettings: vi.fn().mockResolvedValue({ activeNetwork: 'regtest' }),
    };

    const view = render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ToastHost>
                <History walletId="party-history-wallet" accountId="party-history-account" />
            </ToastHost>
        </MessagingProvider>,
    );
    return { dogepartyQuery, view };
}

beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    globalThis.localStorage?.clear();
    globalThis.sessionStorage?.clear();
    resetBackStackForTests();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 20, 0, 0, 0));
});

afterEach(() => {
    cleanup();
    resetBackStackForTests();
    vi.useRealTimers();
});

describe('PartyWallet all-networks History', () => {
    it('shows Dogeparty regtest entries beside Counterparty entries', async () => {
        const { dogepartyQuery, view } = mountHistory();

        await waitFor(() => expect(
            view.container.querySelector('[data-history-key^="bitcoin-regtest:"]'),
        ).toBeInTheDocument());
        await waitFor(() => expect(
            view.container.querySelector('[data-history-key^="dogecoin-regtest:"]'),
        ).toHaveTextContent('PWDPNAMED'));
        await waitFor(() => expect(dogepartyQuery.getHistory).toHaveBeenCalledWith({
            address: DOGEPARTY_ADDRESS,
        }));
        await waitFor(() => expect(dogepartyQuery.getMempool).toHaveBeenCalledWith({
            address: DOGEPARTY_ADDRESS,
        }));
    });
});
