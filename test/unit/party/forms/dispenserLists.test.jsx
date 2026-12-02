// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DispensersList } from '../../../../packages/core/src/shared/routes/DispensersList.jsx';

const CHAINS = ['bitcoin-mainnet', 'dogecoin-mainnet'];

afterEach(cleanup);

function renderList(chainId) {
    const messaging = {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [] })),
        getDispensersForSource: vi.fn(async () => ({ data: [] })),
        getDispensersForToken: vi.fn(async () => ({ data: [] })),
    };
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <DispensersList
                walletId={`party-${chainId}`}
                marketAsset={{ chainId, tick: 'PARTY', kind: 'token' }}
                onOpenDispenser={() => {}}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
}

describe('PartyWallet dispenser list fields', () => {
    it.each(CHAINS)('hides Expired on %s', async (chainId) => {
        renderList(chainId);

        fireEvent.click(screen.getByRole('button', { name: 'Filter dispensers' }));
        fireEvent.click(screen.getByRole('combobox', { name: 'Status' }));

        expect(await screen.findByRole('option', { name: 'Closed' })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: 'Expired' })).toBeNull();
    });

    it.each(CHAINS)('hides the token payment side on %s', (chainId) => {
        renderList(chainId);

        expect(screen.getByText('You get')).toBeInTheDocument();
        expect(screen.queryByText('You pay with')).toBeNull();
        expect(screen.queryByRole('button', { name: /Flip to You pay with/ })).toBeNull();
    });
});
