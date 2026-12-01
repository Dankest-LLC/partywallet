// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { ToastHost } from '../../../../packages/core/src/shared/components/ToastHost.jsx';
import { DetailCard } from '../../../../packages/core/src/shared/routes/HistoryDetailCard.jsx';
import { TokenDetail } from '../../../../packages/core/src/shared/routes/TokenDetail.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

const TXID = 'a'.repeat(64);

function messaging(overrides = {}) {
    return new Proxy({
        getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
        getTokenInfo: vi.fn().mockResolvedValue({ creator: 'bc1qcreator' }),
        getAddressesByChain: vi.fn().mockResolvedValue({ 'bitcoin-mainnet': [] }),
        getAddressHistory: vi.fn().mockResolvedValue([]),
        getHoldersForToken: vi.fn().mockResolvedValue({ data: [] }),
        getSupplyHistory: vi.fn().mockResolvedValue([]),
        listGatedContent: vi.fn().mockResolvedValue([]),
        listContacts: vi.fn().mockResolvedValue([]),
        ...overrides,
    }, {
        get(target, property, receiver) {
            if (typeof property !== 'string') return Reflect.get(target, property, receiver);
            if (!(property in target)) target[property] = vi.fn().mockResolvedValue(null);
            return target[property];
        },
    });
}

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

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
    vi.restoreAllMocks();
});

afterAll(() => {
    globalThis.ResizeObserver = savedResizeObserver;
});

describe('PartyWallet explorer links in routes', () => {
    it('renders a Counterparty History detail link to Tokenscan', () => {
        const entry = {
            chainId: 'bitcoin-mainnet',
            action: 'SEND',
            tick: 'XCP',
            amount: '1',
            txHash: TXID,
            blockIndex: 900000,
            timestamp: 1796068800,
            raw: { party_protocol: 'counterparty', confirmed: true },
        };

        render(
            <MessagingProvider shell="web" messaging={messaging()}>
                <ToastHost>
                    <DetailCard
                        entry={entry}
                        chainTip={900001}
                        walletId="wallet"
                        showFiatInHistory={false}
                        fiatCurrency="USD"
                        walletAddresses={[]}
                    />
                </ToastHost>
            </MessagingProvider>,
        );

        expect(screen.getByRole('link', { name: /View on Tokenscan/i }))
            .toHaveAttribute('href', `https://cp20.tokenscan.io/tx/${TXID}`);
    });

    it('opens a Counterparty token detail on its Tokenscan asset page', () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        render(
            <MessagingProvider shell="web" messaging={messaging()}>
                <TokenDetail
                    walletId="wallet"
                    chainId="bitcoin-mainnet"
                    tick="PEPECASH"
                    kind="token"
                    quantity="1"
                    divisibility={8}
                    onBack={() => {}}
                />
            </MessagingProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Open PEPECASH on Tokenscan' }));
        expect(open).toHaveBeenCalledWith(
            'https://cp20.tokenscan.io/asset/PEPECASH',
            '_blank',
            'noopener,noreferrer',
        );
    });
});

