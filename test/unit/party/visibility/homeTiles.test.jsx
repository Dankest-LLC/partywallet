// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
    messagingContext: { messaging: {}, shell: 'web' },
    collectibleKeys: new Set(),
}));

vi.mock('../../../../packages/core/src/shared/components/TotalBalanceHero.jsx', () => ({
    TotalBalanceHero: () => null,
}));
vi.mock('../../../../packages/core/src/shared/components/PortfolioChart.jsx', () => ({
    PortfolioChart: () => null,
}));
vi.mock('../../../../packages/core/src/shared/useMessaging.js', () => ({
    useMessaging: () => mocks.messagingContext,
}));
vi.mock('../../../../packages/core/src/shared/hooks/useSettings.js', () => ({
    useSettings: () => ({ settings: {}, loading: false }),
}));
vi.mock('../../../../packages/core/src/shared/hooks/useCollectibleKeys.js', () => ({
    useCollectibleKeys: () => mocks.collectibleKeys,
}));
vi.mock('../../../../packages/core/src/shared/hooks/useFiatRate.js', () => ({
    useNativeFiatRates: () => ({}),
    useTokenFiatRates: () => ({}),
    priceNativeRows: (rows) => rows,
    priceTokenRows: (rows) => rows,
}));

import { HomeTabs } from '../../../../packages/core/src/shared/components/HomeTabs.jsx';

const chainRegistry = {
    byCoin: () => [],
    get: () => null,
    all: () => [],
};

afterEach(cleanup);

describe('PartyWallet Home controls', () => {
    it('renders Receive and the Buy Coins empty-state action that opens the Exchange', () => {
        const onBuy = vi.fn();
        render(
            <HomeTabs
                chainRegistry={chainRegistry}
                balances={{}}
                walletId="wallet"
                networkFilter="all"
                coinFamilies={[]}
                onNetworkFilterChange={() => {}}
                onTokenQueryChange={() => {}}
                onReceive={vi.fn()}
                onBuy={onBuy}
            />,
        );

        expect(screen.getByRole('button', { name: 'Receive' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Buy Coins' }));
        expect(onBuy).toHaveBeenCalledTimes(1);
    });
});
