// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { MessagingContext } from '../../../../packages/core/src/shared/MessagingContext.js';
import { AdvancedSection } from '../../../../packages/core/src/shared/components/formStandard/AdvancedSection.jsx';
import { FeeSection } from '../../../../packages/core/src/shared/components/formStandard/FeeSection.jsx';
import { customFeeReviewStop } from '../../../../packages/core/src/flows/feeEstimate.js';

const settingsMock = vi.hoisted(() => ({ current: { fees: {} } }));

vi.mock('../../../../packages/core/src/shared/hooks/useSettings.js', () => ({
    useSettings: () => ({ settings: settingsMock.current, loading: false }),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useFeeFiat.js', () => ({
    useFeeFiat: () => null,
}));

const PROTOCOL_FEE = {
    quote: { xchainFee: '1', requiredFeeSats: 100 },
    pending: false,
    nativeFeeProps: { checked: false, onChange: vi.fn() },
};

afterEach(() => {
    cleanup();
    settingsMock.current = { fees: {} };
});

const FEE_TIERS = {
    low: { rateValue: 1, coinAmount: '0.01', etaMinutes: 60 },
    normal: { rateValue: 2, coinAmount: '0.02', etaMinutes: 30 },
    fast: { rateValue: 3, coinAmount: '0.03', etaMinutes: 10 },
    unit: 'DOGE/kB',
};

function RestoredFeeHost() {
    const [value, setValue] = useState({ mode: 'normal' });
    return (
        <MessagingContext.Provider value={{ shell: 'web', messaging: {} }}>
            <output data-testid="fee-pick">{`${value.mode}:${value.customRate ?? ''}`}</output>
            {/* The same stop Send runs when Review is pressed: null leaves Review open. */}
            <output data-testid="review-stop">{customFeeReviewStop({ feePick: value, tiers: FEE_TIERS, estimate: FEE_TIERS[value.mode] }) ? 'blocked' : 'open'}</output>
            <FeeSection
                defaultOpen
                chainId="dogecoin-mainnet"
                coinTicker="DOGE"
                tiers={FEE_TIERS}
                value={value}
                onChange={setValue}
            />
        </MessagingContext.Provider>
    );
}

describe('PartyWallet shared fee controls', () => {
    it('does not report an unchanged remembered fee as a user edit', () => {
        const onChange = vi.fn();
        render(
            <MessagingContext.Provider value={{ shell: 'web', messaging: {} }}>
                <FeeSection
                    chainId="dogecoin-mainnet"
                    coinTicker="DOGE"
                    tiers={FEE_TIERS}
                    value={{ mode: 'normal' }}
                    onChange={onChange}
                />
            </MessagingContext.Provider>,
        );

        expect(onChange).not.toHaveBeenCalled();
    });

    it.each([
        ['empty Custom rate', { strategy: 'custom', customSatsPerKb: null }, 'normal:'],
        ['invalid Custom 0', { strategy: 'custom', customSatsPerKb: 0 }, 'normal:'],
        ['negative Custom rate', { strategy: 'custom', customSatsPerKb: -1 }, 'normal:'],
        ['non-numeric Custom rate', { strategy: 'custom', customSatsPerKb: 'five' }, 'normal:'],
        ['valid Custom 5', { strategy: 'custom', customSatsPerKb: 500_000_000 }, 'custom:5'],
    ])('restores %s safely when a form opens', async (_name, stored, expected) => {
        settingsMock.current = { fees: { 'dogecoin-mainnet': stored } };
        render(<RestoredFeeHost />);

        await waitFor(() => expect(screen.getByTestId('fee-pick')).toHaveTextContent(expected));
        expect(screen.queryByText('Custom fee rate must be greater than zero.')).toBeNull();
    });

    it.each([
        ['empty Custom rate', { strategy: 'custom', customSatsPerKb: null }],
        ['invalid Custom 0', { strategy: 'custom', customSatsPerKb: 0 }],
        ['negative Custom rate', { strategy: 'custom', customSatsPerKb: -1 }],
        ['non-numeric Custom rate', { strategy: 'custom', customSatsPerKb: 'five' }],
    ])('opens on a valid preset with Review enabled after %s', async (_name, stored) => {
        settingsMock.current = { fees: { 'dogecoin-mainnet': stored } };
        render(<RestoredFeeHost />);

        await waitFor(() => expect(screen.getByTestId('fee-pick')).toHaveTextContent(/^(low|normal|fast):$/));
        expect(screen.getByTestId('review-stop')).toHaveTextContent('open');
    });

    it('control: a Custom rate of 0 would block Review, so the check can fail', () => {
        expect(customFeeReviewStop({ feePick: { mode: 'custom', customRate: 0 }, tiers: FEE_TIERS, estimate: null })).not.toBeNull();
    });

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
