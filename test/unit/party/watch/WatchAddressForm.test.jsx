// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
    WatchAddressForm,
    watchChainIds,
} from '../../../../packages/party/src/watch/WatchAddressForm.jsx';
import { WATCH_MESSAGES } from '../../../../packages/party/src/watch/messages.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';

describe('WatchAddressForm', () => {
    const regtestSettings = {
        activeNetwork: 'regtest',
        fees: {
            'bitcoin-regtest': { strategy: 'normal' },
            'dogecoin-regtest': { strategy: 'normal' },
        },
    };

    it('offers Bitcoin and Dogecoin regtest only in a regtest build configuration', () => {
        const registry = defaultRegistry();
        expect(watchChainIds(registry, false, regtestSettings)).toEqual([
            'bitcoin-regtest',
            'dogecoin-regtest',
        ]);
        expect(watchChainIds(registry, false)).not.toContain('bitcoin-regtest');
        expect(watchChainIds(registry, false)).not.toContain('dogecoin-regtest');
    });

    it('offers only mainnets normally and adds testnets in Developer Mode', () => {
        const registry = defaultRegistry();
        expect(watchChainIds(registry, false)).toEqual([
            'bitcoin-mainnet',
            'dogecoin-mainnet',
        ]);
        expect(watchChainIds(registry, true)).toEqual([
            'bitcoin-mainnet',
            'dogecoin-mainnet',
            'bitcoin-testnet',
            'dogecoin-testnet',
        ]);
    });

    it('submits the selected chain, trimmed address, and optional label then goes Home', async () => {
        const onAdd = vi.fn().mockResolvedValue({ id: 'watch-1' });
        const onSuccess = vi.fn();
        render(
            <WatchAddressForm
                walletId="wallet-1"
                accountId="account-1"
                onAdd={onAdd}
                onBack={() => {}}
                onSuccess={onSuccess}
            />,
        );

        fireEvent.change(screen.getByLabelText(WATCH_MESSAGES.addressLabel), {
            target: { value: '  1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH  ' },
        });
        fireEvent.change(screen.getByLabelText(WATCH_MESSAGES.labelLabel), {
            target: { value: '  Savings  ' },
        });
        fireEvent.click(screen.getByRole('button', { name: WATCH_MESSAGES.add }));

        await waitFor(() => expect(onAdd).toHaveBeenCalledWith({
            chainId: 'bitcoin-mainnet',
            address: '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH',
            label: 'Savings',
        }));
        expect(onSuccess).toHaveBeenCalledTimes(1);
    });
});
