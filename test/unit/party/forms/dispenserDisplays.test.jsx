// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DispensersList } from '../../../../packages/core/src/shared/routes/DispensersList.jsx';
import { DispenserDetail } from '../../../../packages/core/src/shared/routes/DispenserDetail.jsx';
import { DispenserExplorer } from '../../../../packages/core/src/shared/routes/DispenserExplorer.jsx';

const CHAIN = 'bitcoin-mainnet';
const OWNER = 'bc1qownerownerownerownerownerownerownerown';
const ORACLE = 'bc1qoracleoracleoracleoracleoracleoracleorac';
const ADDRESS = {
    id: 'owner-1',
    chainId: CHAIN,
    address: OWNER,
    publicKey: '02aa',
    derivationPath: "m/84'/0'/0'/0/0",
    source: 'hd',
    signerId: 'signer-1',
};
const REFILLED_ORACLE_DISPENSER = {
    action_index: '4040',
    block_index: 100,
    source: OWNER,
    address: OWNER,
    give_tick: 'PARTY',
    give_amount: '1',
    give_escrow: '20',
    get_coin: 'BTC',
    get_amount: '0.00001234',
    satoshirate: 1234,
    oracle_address: ORACLE,
    status: 'valid',
    current_status: 'open',
    escrow_remaining: '30',
    dispense_count: '0',
    state: { status: 'open', give_remaining: '20' },
};
const ORACLE_BROADCASTS = {
    data: [{ text: 'BTC-USD', status: 'valid', block_index: 99 }],
};

afterEach(cleanup);

function withDefaults(methods) {
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn().mockResolvedValue({});
        },
    });
}

function provider(messaging, child) {
    return <MessagingProvider shell="web" messaging={messaging}>{child}</MessagingProvider>;
}

describe('PartyWallet dispenser protocol displays', () => {
    it('shows chain escrow after refill and formats protocol cents in My dispensers', async () => {
        const messaging = withDefaults({
            getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN]: [ADDRESS] }),
            getDispensersForSource: vi.fn().mockResolvedValue({ data: [REFILLED_ORACLE_DISPENSER] }),
            getBroadcastsForAddress: vi.fn().mockResolvedValue(ORACLE_BROADCASTS),
            getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
        });
        render(provider(messaging, (
            <DispensersList walletId="party-list" onOpenDispenser={() => {}} onBack={() => {}} />
        )));

        await waitFor(() => expect(messaging.getBroadcastsForAddress).toHaveBeenCalled());
        expect(await screen.findByText('12.34 USD')).toBeInTheDocument();
        expect(screen.getByText('30 of 30 left')).toBeInTheDocument();
        expect(document.body.textContent).not.toContain('0.00001234 BTC');
        expect(messaging.getBroadcastsForAddress).toHaveBeenCalledWith(expect.objectContaining({
            chainId: CHAIN,
            address: ORACLE,
        }));
    });

    it('shows chain escrow and protocol fiat price on the close screen', async () => {
        const closingDispenser = {
            ...REFILLED_ORACLE_DISPENSER,
            current_status: 'cancelling',
            cancelled_by: OWNER,
            state: { status: 'cancelling', give_remaining: '20' },
        };
        const messaging = withDefaults({
            getDispenserByActionIndex: vi.fn().mockResolvedValue(closingDispenser),
            getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN]: [ADDRESS] }),
            getActiveAddresses: vi.fn().mockResolvedValue({ [CHAIN]: ADDRESS.id }),
            getDispenses: vi.fn().mockResolvedValue({ data: [] }),
            getDispenserLifecycle: vi.fn().mockResolvedValue({ data: [] }),
            getBroadcastsForAddress: vi.fn().mockResolvedValue(ORACLE_BROADCASTS),
            getWalletBalances: vi.fn().mockResolvedValue({}),
            getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
            signerReady: vi.fn().mockResolvedValue({ ready: true }),
            getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
            getListByActionIndex: vi.fn().mockResolvedValue(null),
        });
        render(provider(messaging, (
            <DispenserDetail
                walletId="party-detail"
                chainId={CHAIN}
                actionIndex="4040"
                onBack={() => {}}
            />
        )));

        await waitFor(() => expect(messaging.getBroadcastsForAddress).toHaveBeenCalled());
        await waitFor(() => expect(document.body.textContent).toContain('12.34 USD'));
        expect(document.body.textContent).toContain('remaining 30 PARTY in escrow');
        expect(document.body.textContent).not.toContain('0.00001234 BTC');
    });

    it('formats protocol cents with the oracle currency in dispenser search', async () => {
        const messaging = withDefaults({
            getSettings: vi.fn().mockResolvedValue({ schemaVersion: 2, activeNetwork: 'mainnet' }),
            getDispensersForToken: vi.fn().mockResolvedValue({ data: [REFILLED_ORACLE_DISPENSER] }),
            getDispensersForAddress: vi.fn().mockResolvedValue({ data: [] }),
            getBroadcastsForAddress: vi.fn().mockResolvedValue(ORACLE_BROADCASTS),
        });
        render(provider(messaging, (
            <DispenserExplorer onOpenDispenser={() => {}} onBack={() => {}} />
        )));

        fireEvent.click(screen.getByRole('button', { name: 'Filter dispensers' }));
        await waitFor(() => expect(screen.queryByText('Loading available networks...')).toBeNull());
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'PARTY' } });
        fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });

        expect((await screen.findAllByText('12.34 USD')).length).toBeGreaterThan(0);
        expect(document.body.textContent).not.toContain('0.00001234 BTC');
    });
});
