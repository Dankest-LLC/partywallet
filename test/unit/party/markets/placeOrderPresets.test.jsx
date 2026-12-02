// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import {
    PlaceOrderPanel,
    placeOrderExpirationPresets,
} from '../../../../packages/core/src/shared/components/PlaceOrderPanel.jsx';
import {
    publishWalletModes,
    resetWalletModes,
} from '../../../../packages/core/src/shared/hooks/useWalletMode.js';

function protocolOrderExpiry(chainId) {
    if (chainId.startsWith('bitcoin-')) return { maxBlocks: 65_535, blockSeconds: 10 * 60 };
    if (chainId.startsWith('dogecoin-')) return { maxBlocks: 129_600, blockSeconds: 60 };
    return null;
}

function mount(chainId, layout) {
    publishWalletModes({ wallets: [{ id: 'w', walletMode: 'full' }], activeWalletId: 'w' });
    const address = { id: 'a1', address: 'protocol-address', source: 'hd', signerId: 's1' };
    const messaging = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [address] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [chainId]: address.id }),
        getWalletBalances: vi.fn().mockResolvedValue({}),
        getSettings: vi.fn().mockResolvedValue({}),
        listWallets: vi.fn().mockResolvedValue([{ id: 'w', name: 'W', walletMode: 'full' }]),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
        quoteProtocolFee: vi.fn().mockResolvedValue(null),
    };
    return render(
        <MessagingProvider shell="desktop" messaging={messaging}>
            <PlaceOrderPanel
                walletId="w"
                chainId={chainId}
                tick1="TOKEN"
                tick2={chainId.startsWith('dogecoin-') ? 'XDP' : 'XCP'}
                layout={layout}
                view="market"
            />
        </MessagingProvider>,
    );
}

afterEach(() => {
    cleanup();
    resetWalletModes();
    vi.restoreAllMocks();
});

describe('market order expiration presets', () => {
    it.each([
        ['bitcoin-mainnet', 600, 65_535],
        ['dogecoin-mainnet', 60, 129_600],
    ])('keeps every preset within the %s protocol cap', (chainId, blockSeconds, maxBlocks) => {
        const terms = protocolOrderExpiry(chainId);
        expect(terms).toEqual({ blockSeconds, maxBlocks });
        const presets = placeOrderExpirationPresets(chainId, protocolOrderExpiry);
        expect(presets.map(({ id }) => id)).toEqual(['1d', '1w', '1m', 'default']);
        for (const preset of presets.filter(({ days }) => days != null)) {
            expect(Math.ceil((preset.days * 86400) / terms.blockSeconds)).toBeLessThanOrEqual(terms.maxBlocks);
        }
    });

    it('removes only timed presets that exceed an injected protocol cap', () => {
        const constrained = () => ({ maxBlocks: 1_000, blockSeconds: 600 });
        expect(placeOrderExpirationPresets('bitcoin-mainnet', constrained).map(({ id }) => id))
            .toEqual(['1d', 'default']);
    });

    it('shows the cap-safe choices on Dogeparty in both panel layouts', async () => {
        const panel = mount('dogecoin-mainnet', 'panel');
        const select = await screen.findByLabelText('Expiration');
        fireEvent.click(select);
        expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent))
            .toEqual(['1 day', '1 week', '1 month', 'Default window', 'Custom…']);
        panel.unmount();

        mount('dogecoin-mainnet', 'trade');
        fireEvent.click(await screen.findByRole('button', { name: 'Expiration: 1 week' }));
        expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent))
            .toEqual(['1 day', '1 week', '1 month', 'Default window', 'Custom…']);
    });
});
