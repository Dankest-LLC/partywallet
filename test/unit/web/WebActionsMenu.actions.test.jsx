// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import WebActionsMenu from '../../../packages/web/src/WebActionsMenu.jsx';

afterEach(cleanup);

function renderActions(chainId) {
    const onIssue = vi.fn();
    render(
        <MessagingProvider shell="web" messaging={{}}>
            <WebActionsMenu
                entries={(buildActionEntries) => buildActionEntries({
                    onResetSupply: vi.fn(),
                    onFairMint: vi.fn(),
                }, { pairsTrezor: false, chainId })}
                onNavigate={vi.fn()}
                onBack={vi.fn()}
                onIssue={onIssue}
                onSweep={vi.fn()}
                onAirdrop={vi.fn()}
                onPayCoinpay={vi.fn()}
                onLockAddress={vi.fn()}
                onMultisigSign={vi.fn()}
                hasBtcAddress
                hasGovernanceAddress={false}
                hasDexSurface
                pairsTrezor={false}
                chainId={chainId}
            />
        </MessagingProvider>,
    );
    return onIssue;
}

describe('WebActionsMenu protocol catalogue', () => {
    it.each([
        ['Counterparty', 'bitcoin-mainnet', true],
        ['Dogeparty', 'dogecoin-mainnet', false],
    ])('opens Issue token from All actions for a %s account', (_protocol, chainId, hasFairMint) => {
        const onIssue = renderActions(chainId);

        const issue = screen.getByRole('button', { name: /^Issue token/ });
        fireEvent.click(issue);
        expect(onIssue).toHaveBeenCalledOnce();
        expect(Boolean(screen.queryByRole('button', { name: /^Fair mint/ }))).toBe(hasFairMint);
        expect(screen.queryByRole('button', { name: /Attach|Detach|Move to UTXO/i })).toBeNull();
    });
});
