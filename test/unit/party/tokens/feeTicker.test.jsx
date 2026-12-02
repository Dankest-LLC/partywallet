// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import { FeesCard } from '../../../../packages/core/src/shared/components/FeesCard.jsx';
import { ConfirmActionModal } from '../../../../packages/core/src/shared/components/ConfirmActionModal.jsx';

afterEach(cleanup);

const PASS_REPORT = {
    verdict: 'pass',
    restricted: false,
    findings: [{ code: 'DRYRUN_VALID', severity: 'info', source: 'dryrun', message: 'ok', data: {} }],
    unverified: [],
    stateHeight: 100,
    quote: { xchainFee: '0.50000000' },
};

const CASES = [
    ['bitcoin-mainnet', 'BTC', 'XCP'],
    ['dogecoin-mainnet', 'DOGE', 'XDP'],
];

function feeCard(chainId, nativeTicker) {
    return (
        <FeesCard
            chainId={chainId}
            feeSelector={<div>Network fee selector</div>}
            tiers={{ normal: { coinAmount: '0.00001' } }}
            value={{ mode: 'normal' }}
            coinTicker={nativeTicker}
            quote={{ xchainFee: '0.50000000' }}
            fiat={{}}
        />
    );
}

function confirmation(chainId, nativeTicker, overrides = {}) {
    return (
        <ConfirmActionModal
            phase="ready"
            composed={{ psbt: 'x', action: 'ISSUE', chainId }}
            report={PASS_REPORT}
            reportLoading={false}
            acknowledged={new Set()}
            onAcknowledge={() => {}}
            canApprove
            onApprove={vi.fn()}
            onReject={vi.fn()}
            decoded={{ summary: 'Issue PARTYTEST', details: [], warnings: [] }}
            chainLabel={nativeTicker === 'BTC' ? 'Bitcoin' : 'Dogecoin'}
            credentials={<input aria-label="Password" />}
            credentialsReady
            nativeTicker={nativeTicker}
            {...overrides}
        />
    );
}

describe('PartyWallet protocol fee tickers', () => {
    it.each(CASES)('shows the protocol asset throughout the %s fee card', (chainId, nativeTicker, protocolTicker) => {
        const { container } = render(feeCard(chainId, nativeTicker));

        expect(container.querySelector('[data-fees-row="protocol"]')).toHaveTextContent(`0.5 ${protocolTicker}`);
        expect(container.querySelector('[data-fees-row="total"]')).toHaveTextContent(`0.00001 ${nativeTicker} + 0.5 ${protocolTicker}`);
        expect(container).not.toHaveTextContent('XCHAIN');
    });

    it.each(CASES)('shows the protocol asset in the %s confirmation', (chainId, nativeTicker, protocolTicker) => {
        render(confirmation(chainId, nativeTicker));

        expect(screen.getByTestId('confirm-fee-protocol')).toHaveTextContent(`0.5 ${protocolTicker}`);
        expect(screen.getByTestId('confirm-modal')).not.toHaveTextContent('XCHAIN');
    });

    it.each(CASES)('relabels the form fee in the %s confirmation', (chainId, nativeTicker, protocolTicker) => {
        render(confirmation(chainId, nativeTicker, {
            report: null,
            summary: { protocolFee: { amount: '0.25', ticker: 'XCHAIN' } },
        }));

        expect(screen.getByTestId('confirm-fee-protocol')).toHaveTextContent(`0.25 ${protocolTicker}`);
        expect(screen.getByTestId('confirm-modal')).not.toHaveTextContent('XCHAIN');
    });
});
