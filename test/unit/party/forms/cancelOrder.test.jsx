// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@xchain-wallet/core/ui', () => {
    const EmptyIcon = () => null;
    return {
        Button: ({ children }) => <button type="button">{children}</button>,
        FormPage: ({ children }) => <>{children}</>,
        Icon: {
            CheckIcon: EmptyIcon,
            MarketIcon: EmptyIcon,
            PencilIcon: EmptyIcon,
            SignIcon: EmptyIcon,
            XIcon: EmptyIcon,
        },
        Input: ({ help: _help, label, optional: _optional, ...props }) => (
            <input aria-label={label} {...props} />
        ),
        PageHeader: ({ title }) => <h1>{title}</h1>,
        Screen: ({ children }) => <>{children}</>,
        StatusMessage: ({ children }) => <div>{children}</div>,
    };
});

vi.mock('../../../../packages/core/src/shared/components/formStandard/index.js', () => ({
    FeeSection: () => null,
    FormAction: ({ children }) => <button type="submit">{children}</button>,
    FormFrame: ({ action, children, fee, from }) => (
        <form>{from}{children}{fee}{action}</form>
    ),
    FormSection: ({ children }) => <section>{children}</section>,
    FromSection: () => null,
    MemoSection: () => <section data-testid="memo-section">Memo</section>,
    useFormSections: () => ({ bind: () => ({}) }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useDemoGuard.jsx', () => ({
    useDemoGuard: () => null,
}));

vi.mock('../../../../packages/core/src/shared/hooks/useNativeFee.js', () => ({
    useNativeFee: () => ({ flag: false, mandatory: false, toggleProps: {} }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useOwnerActionLane.js', () => ({
    useOwnerActionLane: () => ({ composing: false, isWatcherMode: false, open: false }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useProtocolFeeQuote.js', () => ({
    useProtocolFeeQuote: () => ({ pending: false, quote: null }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useSettings.js', () => ({
    useSettings: () => ({ settings: {} }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useSignerReady.js', () => ({
    useSignerReady: () => false,
}));

import { OrderActionPanel } from '../../../../packages/core/src/shared/routes/OrderActionPanel.jsx';

function renderOrder(type, chainId) {
    return render(
        <OrderActionPanel
            type={type}
            item={{
                chainId,
                key: `${chainId}:7`,
                owner: { address: 'source-address' },
                row: {
                    action_index: 7,
                    get_amount: '2',
                    get_coin: 'BTC',
                    get_tick: 'BTC',
                    give_amount: '1',
                    give_coin: 'XCP',
                    give_tick: 'XCP',
                },
            }}
            chainAddresses={[]}
            variant="full"
            walletId="wallet-1"
            messaging={{}}
            onDone={() => {}}
            onBack={() => {}}
        />,
    );
}

afterEach(cleanup);

describe('Cancel order field visibility', () => {
    it.each(['bitcoin-regtest', 'dogecoin-regtest'])(
        'hides the refused memo section on %s',
        (chainId) => {
            renderOrder('cancel', chainId);

            expect(screen.queryByTestId('memo-section')).not.toBeInTheDocument();
        },
    );

    it('keeps the memo section on edit order', () => {
        renderOrder('edit', 'bitcoin-regtest');

        expect(screen.getByTestId('memo-section')).toBeInTheDocument();
    });
});
