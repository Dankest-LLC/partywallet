// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DispenserDetail } from '../../../../packages/core/src/shared/routes/DispenserDetail.jsx';
import { DispensersList } from '../../../../packages/core/src/shared/routes/DispensersList.jsx';

const CHAIN = 'bitcoin-mainnet';
const OWNER = 'bc1qownerownerownerownerownerownerownerown';
const ADDRESS = {
    id: 'owner-1',
    chainId: CHAIN,
    address: OWNER,
    publicKey: '02aa',
    derivationPath: "m/84'/0'/0'/0/0",
    source: 'hd',
    signerId: 'signer-1',
};

function dispenser(remaining) {
    return {
        action_index: '4040',
        block_index: 100,
        source: OWNER,
        get_address: OWNER,
        give_tick: 'PARTY',
        give_amount: '1',
        give_escrow: '5',
        get_coin: 'BTC',
        get_amount: '0.001',
        status: 'valid',
        current_status: 'open',
        escrow_remaining: String(remaining),
        state: { status: 'open', give_remaining: String(remaining) },
    };
}

function messagingForRefill() {
    let confirmed = false;
    const current = (fresh) => dispenser(confirmed && fresh ? 8 : 5);
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [CHAIN]: [ADDRESS] })),
        getActiveAddresses: vi.fn(async () => ({ [CHAIN]: ADDRESS.id })),
        getDispensersForSource: vi.fn(async (request) => ({ data: [current(request.opts?.fresh)] })),
        getDispenserByActionIndex: vi.fn(async (request) => current(request.fresh)),
        getDispenses: vi.fn(async () => ({ data: [] })),
        getDispenserLifecycle: vi.fn(async () => ({ data: [] })),
        getWalletBalances: vi.fn(async () => ({
            [CHAIN]: [{
                address: OWNER,
                balances: {
                    native: { tick: 'BTC', quantity: '100000000', divisibility: 8 },
                    tokens: [{ tick: 'PARTY', quantity: '100', divisibility: 0 }],
                },
            }],
        })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
        getListByActionIndex: vi.fn(async () => null),
        composeForConfirm: vi.fn(async () => ({
            psbt: 'aa00',
            encoding: 'psbt',
            actionString: 'DISPENSER',
            version: 2,
            chainId: CHAIN,
            decoded: { summary: 'Refill dispenser', details: [], warnings: [] },
        })),
        preflight: vi.fn(async () => ({
            schemaVersion: 1,
            verdict: 'pass',
            restricted: false,
            checksRun: ['local'],
            findings: [],
            unverified: [],
            quote: null,
            stateHeight: 1,
            elapsedMs: 1,
        })),
        reserve: vi.fn(async () => ({ id: 'reservation' })),
        releaseReservation: vi.fn(async () => undefined),
        releaseEncoderInputs: vi.fn(async () => undefined),
        dispenserAction: vi.fn(async () => {
            confirmed = true;
            return { txid: 'refill-txid' };
        }),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn(async () => []);
        },
    });
}

beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 1200,
        height: 800,
        top: 0,
        right: 1200,
        bottom: 800,
        left: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('PartyWallet dispenser refresh after refill', () => {
    it('re-reads the detail and enclosing list when Approve confirms the refill', async () => {
        const messaging = messagingForRefill();
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <DispensersList
                    walletId="party-wallet"
                    onOpenDispenser={() => {}}
                    onBack={() => {}}
                    selectedDispenser={{ chainId: CHAIN, actionIndex: '4040' }}
                    onSelectDispenser={() => {}}
                    renderDispenser={(ref) => (
                        <DispenserDetail
                            walletId="party-wallet"
                            chainId={ref.chainId}
                            actionIndex={ref.actionIndex}
                            onBack={() => {}}
                            embedded
                        />
                    )}
                />
            </MessagingProvider>,
        );

        expect(await screen.findByText('5 of 5 left')).toBeInTheDocument();
        const actions = await screen.findByRole('list', { name: 'Dispenser actions' });
        fireEvent.click(within(actions).getByRole('button', { name: /^Refill/ }));
        fireEvent.change(await screen.findByLabelText(/^Refill amount/), { target: { value: '3' } });
        await waitFor(() => expect(screen.getByRole('button', { name: 'Refill Dispenser' })).not.toBeDisabled());
        fireEvent.click(screen.getByRole('button', { name: 'Refill Dispenser' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));

        expect(await screen.findByText('Refill submitted.')).toBeInTheDocument();
        await waitFor(() => expect(messaging.getDispensersForSource).toHaveBeenCalledTimes(2));
        expect(await screen.findByText('8 of 8 left')).toBeInTheDocument();
        await waitFor(() => expect(messaging.getDispenserByActionIndex.mock.calls.length).toBeGreaterThan(2));
        expect(messaging.getDispensersForSource).toHaveBeenLastCalledWith(expect.objectContaining({
            opts: expect.objectContaining({ fresh: true }),
        }));
        expect(messaging.getDispenserByActionIndex).toHaveBeenLastCalledWith(expect.objectContaining({ fresh: true }));
    });
});
