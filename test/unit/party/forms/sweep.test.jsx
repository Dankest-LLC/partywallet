// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { SweepForm } from '../../../../packages/core/src/shared/routes/SweepForm.jsx';

const CHAINS = [
    {
        name: 'Counterparty',
        chainId: 'bitcoin-mainnet',
        source: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
        destination: '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC',
    },
    {
        name: 'Dogeparty',
        chainId: 'dogecoin-mainnet',
        source: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
        destination: 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ',
    },
];

function makeMessaging(chain, {
    source: sourceType = 'hd',
    sourceQuantity = '100000',
    otherQuantity = null,
    otherSource = 'hd',
    balanceReadRejects = false,
} = {}) {
    const source = {
        id: `${chain.chainId}-source`,
        address: chain.source,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: sourceType,
        signerId: 'software-signer',
    };
    const other = otherQuantity == null ? null : {
        ...source,
        id: `${chain.chainId}-other`,
        address: chain.destination,
        derivationPath: "m/44'/0'/0'/0/1",
        source: otherSource,
    };
    const ticker = chain.chainId === 'dogecoin-mainnet' ? 'DOGE' : 'BTC';
    const methods = {
        getAddressesByChain: vi.fn(async () => ({
            [chain.chainId]: other ? [source, other] : [source],
        })),
        getActiveAddresses: vi.fn(async () => ({ [chain.chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
        getAddressBalances: vi.fn(async (_requestedChainId, requestedAddress) => {
            if (balanceReadRejects && requestedAddress === chain.source) throw new Error('balance unavailable');
            return {
                native: {
                    tick: ticker,
                    quantity: String(requestedAddress === chain.source ? sourceQuantity : otherQuantity),
                    divisibility: 8,
                },
                tokens: [],
            };
        }),
        sweepPreview: vi.fn(async () => ({
            balances: { rows: [] },
            ownerships: { rows: [] },
            orders: { rows: [] },
            swaps: { rows: [] },
            dispensers: { rows: [] },
            gatedTicks: { rows: [] },
        })),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (!(property in target)) target[property] = vi.fn(async () => null);
            return target[property];
        },
    });
}

function renderSweep(chain, options) {
    const messaging = makeMessaging(chain, options);
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <SweepForm
                walletId="party-sweep"
                initialChainId={chain.chainId}
                initialFromAddress={chain.source}
                initialDestination={chain.destination}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

function resolveConfirm(messaging, chain) {
    messaging.composeForConfirm.mockResolvedValue({
        psbt: 'aa00',
        encoding: 'psbt',
        action: 'SWEEP',
        actionString: 'SWEEP|0',
        version: 0,
        chainId: chain.chainId,
        protocolFeeKnownFree: true,
        decoded: {
            summary: `Sweep balances, ownerships to ${chain.destination}`,
            details: [
                { label: 'Destination', value: chain.destination },
                { label: 'Sweeps', value: 'balances, ownerships' },
            ],
            warnings: [],
        },
    });
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
});

describe.each(CHAINS)('PartyWallet $name sweep form', (chain) => {
    it('hides refused force-close controls and emits the hex memo action field', async () => {
        const messaging = renderSweep(chain);

        expect(await screen.findByRole('switch', { name: /Token balances/ })).toBeChecked();
        expect(screen.getByRole('switch', { name: /Token ownerships/ })).toBeChecked();
        expect(screen.queryByRole('switch', { name: /Open orders/ })).toBeNull();
        expect(screen.queryByRole('switch', { name: /Open swaps/ })).toBeNull();
        expect(screen.queryByRole('switch', { name: /Open dispensers/ })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /^Memo/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Memo' }), {
            target: { value: 'deadbeef' },
        });
        fireEvent.click(screen.getByRole('switch', { name: 'Hex memo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'SWEEP',
            params: {
                VERSION: '0',
                DESTINATION: chain.destination,
                BALANCES: '1',
                OWNERSHIPS: '1',
                ORDERS: '0',
                SWAPS: '0',
                DISPENSERS: '0',
                MEMO: 'deadbeef',
                MEMO_IS_HEX: '1',
            },
        });
    });

    it('shows a typed memo on confirm and omits an empty memo', async () => {
        const messaging = renderSweep(chain);
        resolveConfirm(messaging, chain);

        await screen.findByRole('switch', { name: /Token balances/ });
        fireEvent.click(screen.getByRole('button', { name: /^Memo/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Memo' }), {
            target: { value: 'Treasury consolidation' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        const facts = await screen.findByTestId('confirm-facts');
        expect(within(facts).getByText('Memo', { selector: 'dt' })).toBeTruthy();
        expect(within(facts).getByTitle('Treasury consolidation')).toBeTruthy();
        const rows = Array.from(facts.querySelectorAll('dt')).map((label) => ({
            label: label.textContent,
            value: label.nextElementSibling?.getAttribute('title') || label.nextElementSibling?.textContent,
        }));
        expect(rows.filter((row) => ['To', 'From', 'Memo'].includes(row.label))).toEqual([
            { label: 'To', value: chain.destination },
            { label: 'From', value: chain.source },
            { label: 'Memo', value: 'Treasury consolidation' },
        ]);
        expect(rows.findIndex((row) => row.label === 'Memo'))
            .toBe(rows.findIndex((row) => row.label === 'From') + 1);

        cleanup();
        const emptyMessaging = renderSweep(chain);
        resolveConfirm(emptyMessaging, chain);
        await screen.findByRole('switch', { name: /Token balances/ });
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        const emptyFacts = await screen.findByTestId('confirm-facts');
        expect(within(emptyFacts).queryByText('Memo', { selector: 'dt' })).toBeNull();
    });

    it('refuses an empty signing source before compose', async () => {
        const messaging = renderSweep(chain, { sourceQuantity: '0' });

        await screen.findByRole('switch', { name: /Token balances/ });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(chain.chainId, chain.source));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        expect(await screen.findAllByText(
            'This wallet has no funds to send yet. Open Receive to add funds first.',
        )).not.toHaveLength(0);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('points to another funded address when the signing source is empty', async () => {
        const messaging = renderSweep(chain, {
            sourceQuantity: '0',
            otherQuantity: '100000',
        });

        await screen.findByRole('switch', { name: /Token balances/ });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledTimes(2));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        const ticker = chain.chainId === 'dogecoin-mainnet' ? 'DOGE' : 'BTC';
        expect(await screen.findAllByText(
            `This address holds no ${ticker}. A send spends from one address, not from the whole wallet, so pick the address that holds it in the From field above.`,
        )).not.toHaveLength(0);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('ignores a funded watch-only address when the signing source is empty', async () => {
        const messaging = renderSweep(chain, {
            sourceQuantity: '0',
            otherQuantity: '100000',
            otherSource: 'watch-only',
        });

        await screen.findByRole('switch', { name: /Token balances/ });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(chain.chainId, chain.source));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        expect(await screen.findAllByText(
            'This wallet has no funds to send yet. Open Receive to add funds first.',
        )).not.toHaveLength(0);
        expect(messaging.getAddressBalances).not.toHaveBeenCalledWith(chain.chainId, chain.destination);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('does not block compose when the source balance read fails', async () => {
        const messaging = renderSweep(chain, { balanceReadRejects: true });

        await screen.findByRole('switch', { name: /Token balances/ });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(chain.chainId, chain.source));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
    });
});

describe('PartyWallet Counterparty sweep source refusal', () => {
    it('refuses a watch-only source before compose', async () => {
        const chain = CHAINS[0];
        const messaging = renderSweep(chain, { source: 'watch-only' });

        expect(await screen.findByText(
            'This address is watch-only, so it cannot sign transactions.',
        )).toBeInTheDocument();
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });
});

describe('PartyWallet sweep memo validation', () => {
    it('refuses malformed hex and text over the 34-byte protocol cap', async () => {
        const messaging = renderSweep(CHAINS[0]);

        await screen.findByRole('switch', { name: /Token balances/ });
        fireEvent.click(screen.getByRole('button', { name: /^Memo/ }));
        const memo = screen.getByRole('textbox', { name: 'Memo' });
        fireEvent.change(memo, { target: { value: 'abc' } });
        fireEvent.click(screen.getByRole('switch', { name: 'Hex memo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        expect(await screen.findAllByText(
            'Hex memo must contain an even number of hexadecimal characters.',
        )).not.toHaveLength(0);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('switch', { name: 'Hex memo' }));
        fireEvent.change(memo, { target: { value: '1234567890123456789012345678901😀' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sweep' }));

        expect(await screen.findAllByText(
            'Memo is 35 bytes; the protocol accepts at most 34 bytes.',
        )).not.toHaveLength(0);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });
});
