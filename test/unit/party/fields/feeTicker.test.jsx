// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FeeSection } from '../../../../packages/core/src/shared/components/formStandard/FeeSection.jsx';

const TIERS = {
    normal: { coinAmount: '0.00001', etaMinutes: 30, rate: '2 sat/vB' },
};

afterEach(() => cleanup());

describe('PartyWallet shared fee tickers', () => {
    it.each([
        ['Counterparty', 'bitcoin-mainnet', 'BTC', 'XCP'],
        ['Dogeparty', 'dogecoin-mainnet', 'DOGE', 'XDP'],
    ])('names the %s fee in the closed summary and protocol row', (_protocol, chainId, coinTicker, protocolTicker) => {
        const { container } = render(
            <FeeSection
                chainId={chainId}
                coinTicker={coinTicker}
                tiers={TIERS}
                value={{ mode: 'normal' }}
                onChange={() => {}}
                fees={{
                    quote: { xchainFee: '1.25' },
                    pending: false,
                    nativeSwitch: false,
                }}
            />,
        );

        expect(container.querySelector('[data-section-summary]'))
            .toHaveTextContent(`Normal · 0.00001 ${coinTicker} + 1.25 ${protocolTicker}`);

        fireEvent.click(screen.getByRole('button', { name: /^Speed and Fees/ }));
        expect(container.querySelector('[data-fees-row="protocol"]'))
            .toHaveTextContent(`Protocol fee1.25 ${protocolTicker}`);
    });
});
