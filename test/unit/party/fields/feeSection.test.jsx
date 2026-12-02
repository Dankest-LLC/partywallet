// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MessagingContext } from '../../../../packages/core/src/shared/MessagingContext.js';
import { AdvancedSection } from '../../../../packages/core/src/shared/components/formStandard/AdvancedSection.jsx';
import { FeeSection } from '../../../../packages/core/src/shared/components/formStandard/FeeSection.jsx';

vi.mock('../../../../packages/core/src/shared/hooks/useSettings.js', () => ({
    useSettings: () => ({ settings: { fees: {} }, loading: false }),
}));

const PROTOCOL_FEE = {
    quote: { xchainFee: '1', requiredFeeSats: 100 },
    pending: false,
    nativeFeeProps: { checked: false, onChange: vi.fn() },
};

afterEach(() => cleanup());

describe('PartyWallet shared fee controls', () => {
    it.each([
        ['Counterparty', 'bitcoin-mainnet', 'BTC'],
        ['Dogeparty', 'dogecoin-mainnet', 'DOGE'],
    ])('hides pay-in-coin on %s while keeping the protocol fee row', (_protocol, chainId, ticker) => {
        const { container } = render(
            <FeeSection
                defaultOpen
                chainId={chainId}
                coinTicker={ticker}
                fixedFee="0.00001"
                fees={PROTOCOL_FEE}
            />,
        );

        expect(container.querySelector('[data-fees-row="protocol"]')).toHaveTextContent('Protocol fee');
        expect(screen.queryByRole('switch', { name: `Pay protocol fee in ${ticker}` })).toBeNull();
    });
});

describe('PartyWallet shared advanced controls', () => {
    function renderAdvanced(chainId) {
        const messaging = {
            getAddressUtxos: vi.fn().mockResolvedValue({ utxos: [] }),
        };
        render(
            <MessagingContext.Provider value={{ shell: 'web', messaging }}>
                <AdvancedSection
                    formKey={`party-fields-${chainId}`}
                    chainId={chainId}
                    address="source-address"
                    walletId="wallet-1"
                    caps={{ rbf: true, coins: true, change: true }}
                />
            </MessagingContext.Provider>,
        );
        const section = screen.getByRole('button', { name: /^Advanced/ }).closest('[data-form-section]');
        fireEvent.click(within(section).getByRole('button', { name: /^Advanced/ }));
        return section;
    }

    it('keeps Counterparty replace-by-fee and change address controls', () => {
        const section = renderAdvanced('bitcoin-mainnet');

        expect(within(section).getByRole('switch', { name: 'Allow a higher network fee later' })).toBeInTheDocument();
        expect(within(section).getByRole('textbox', { name: 'Change address' })).toBeInTheDocument();
    });

    it('hides Dogeparty replace-by-fee and change address but keeps coin control', () => {
        const section = renderAdvanced('dogecoin-mainnet');

        expect(within(section).queryByRole('switch', { name: 'Allow a higher network fee later' })).toBeNull();
        expect(within(section).queryByRole('textbox', { name: 'Change address' })).toBeNull();
        expect(within(section).getByRole('switch', { name: 'Coin control enabled' })).toBeInTheDocument();
    });
});
