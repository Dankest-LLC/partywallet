// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DispenserDetail } from '../../../../packages/core/src/shared/routes/DispenserDetail.jsx';

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', 'bc1qownerownerownerownerownerownerownerown', 'BTC'],
    ['Dogeparty', 'dogecoin-mainnet', 'DOwnerOwnerOwnerOwnerOwnerOwnerOwner1', 'DOGE'],
];

function makeMessaging(chainId, owner, coin) {
    const dispenser = {
        action_index: '3030',
        block_index: 100,
        source: owner,
        get_address: owner,
        give_tick: 'PARTY',
        give_amount: '1',
        give_escrow: '100',
        get_coin: coin,
        get_amount: '0.001',
        status: 'valid',
        current_status: 'open',
        state: {
            status: 'open',
            give_remaining: '40',
            expiration: 1893456000,
            allow_list: '77',
            block_list: '88',
        },
    };
    const address = {
        id: `${chainId}-owner`,
        chainId,
        address: owner,
        publicKey: '02aa',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'signer-1',
    };
    const methods = {
        getDispenserByActionIndex: vi.fn().mockResolvedValue(dispenser),
        getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [address] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [chainId]: address.id }),
        getDispenses: vi.fn().mockResolvedValue({ data: [] }),
        getDispenserLifecycle: vi.fn().mockResolvedValue({ data: [] }),
        getWalletBalances: vi.fn().mockResolvedValue({}),
        getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
        getListByActionIndex: vi.fn().mockResolvedValue(null),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn().mockResolvedValue({});
        },
    });
}

function renderDetail(chainId, owner, coin) {
    render(
        <MessagingProvider shell="web" messaging={makeMessaging(chainId, owner, coin)}>
            <DispenserDetail
                walletId={`party-${chainId}`}
                chainId={chainId}
                actionIndex="3030"
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
}

afterEach(cleanup);

describe.each(CHAINS)('PartyWallet %s dispenser detail', (_protocol, chainId, owner, coin) => {
    it('keeps refill and close while hiding refused edit controls', async () => {
        renderDetail(chainId, owner, coin);

        const actions = await screen.findByRole('list', { name: 'Dispenser actions' });
        expect(within(actions).getByRole('button', { name: /^Refill/ })).toBeInTheDocument();
        expect(within(actions).getByRole('button', { name: /^Close/ })).toBeInTheDocument();
        expect(within(actions).queryByRole('button', { name: /^Change expiration/ })).toBeNull();
        expect(within(actions).queryByRole('button', { name: /^Allow and block lists/ })).toBeNull();

        fireEvent.click(within(actions).getByRole('button', { name: /^Refill/ }));
        expect(await screen.findByRole('button', { name: 'Refill Dispenser' })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Refill amount/)).toBeInTheDocument();
        expect(screen.queryByLabelText('New expiration')).toBeNull();
        expect(screen.queryByLabelText('Allow list')).toBeNull();
        expect(screen.queryByLabelText('Block list')).toBeNull();
    });

    it('uses PartyWallet explorer copy', async () => {
        renderDetail(chainId, owner, coin);

        const actions = await screen.findByRole('list', { name: 'Dispenser actions' });
        const explorer = within(actions).getByRole('link', { name: /^View on the PartyWallet explorer/ });
        expect(explorer.getAttribute('href')).toContain('3030');
        expect(within(actions).queryByText(/XChain explorer/)).toBeNull();
    });
});
