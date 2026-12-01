// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { TokenDetail } from '../../../../packages/core/src/shared/routes/TokenDetail.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

const CHAIN = 'bitcoin-regtest';

let savedResizeObserver;
beforeAll(() => {
    class StubObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() { return []; }
    }
    savedResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = globalThis.ResizeObserver || StubObserver;
});

afterAll(() => { globalThis.ResizeObserver = savedResizeObserver; });
afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
});

describe('PartyWallet token detail controls', () => {
    it('renders Receive and History while hiding Send and Exchange', () => {
        const messaging = {
            getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
            getTokenInfo: vi.fn().mockResolvedValue({ creator: 'bcrt1qcreator' }),
            getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN]: [] }),
            getHoldersForToken: vi.fn().mockResolvedValue({ data: [] }),
            getSupplyHistory: vi.fn().mockResolvedValue([]),
            listGatedContent: vi.fn().mockResolvedValue([]),
        };
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <TokenDetail
                    walletId="wallet"
                    chainId={CHAIN}
                    tick="PARTY"
                    kind="token"
                    quantity="0"
                    onBack={() => {}}
                    onSend={vi.fn()}
                    onReceive={vi.fn()}
                    onBuy={vi.fn()}
                    onViewActivity={vi.fn()}
                />
            </MessagingProvider>,
        );

        expect(screen.getByRole('button', { name: /^Receive\b/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /^Send\b/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Exchange\b/ })).toBeNull();
        expect(screen.getByRole('tab', { name: /History/ })).toBeTruthy();
        expect(screen.queryByText('No balance to send.')).toBeNull();
    });
});
