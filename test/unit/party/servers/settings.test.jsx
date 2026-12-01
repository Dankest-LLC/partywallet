// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PARTY_SERVER_MESSAGES } from '../../../../packages/party/src/sdk/serverSettings.js';

let settingsRecord;
let settingsUpdate;

vi.mock('../../../../packages/core/src/shared/hooks/useSettings.js', () => ({
    useSettings: () => ({ settings: settingsRecord, loading: false, error: null, update: settingsUpdate }),
}));
vi.mock('../../../../packages/core/src/shared/useMessaging.js', () => ({
    useMessaging: () => ({ messaging: {} }),
}));

const { EndpointsHarness } = await import('../../components/networkRowHarness.jsx');

beforeEach(() => {
    settingsRecord = { developerMode: true, sdkEndpoints: {} };
    settingsUpdate = vi.fn().mockResolvedValue(undefined);
});

afterEach(() => cleanup());

function openNetwork(chainId) {
    fireEvent.click(document.querySelector(`[data-network-row="${chainId}"] button`));
    return screen.getByRole('region');
}

describe('PartyWallet server editor', () => {
    it('round-trips a custom server and resets it to the protocol default', async () => {
        const view = render(<EndpointsHarness />);
        const block = openNetwork('bitcoin-mainnet');
        const input = within(block).getByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.counterparty.label,
        });

        expect(input).toHaveValue('https://cp20-api.tokenscan.io:4001');
        expect(within(block).queryByRole('textbox', { name: 'Encoder URL' })).toBeNull();
        expect(within(block).queryByRole('textbox', { name: 'Hub URL' })).toBeNull();

        fireEvent.change(input, { target: { value: 'https://counterparty.example/api/' } });
        fireEvent.click(within(block).getByRole('button', { name: 'Save Endpoints' }));

        await waitFor(() => expect(settingsUpdate).toHaveBeenCalledWith({
            sdkEndpoints: {
                'bitcoin-mainnet': {
                    explorerUrl: 'https://counterparty.example/api',
                    encoderUrl: 'https://encoder.xchain.io/BTC',
                    hubUrl: 'https://hub.xchain.io/BTC',
                    custom: true,
                },
            },
        }));

        settingsRecord = {
            ...settingsRecord,
            sdkEndpoints: settingsUpdate.mock.calls[0][0].sdkEndpoints,
        };
        view.rerender(<EndpointsHarness />);
        fireEvent.click(within(block).getByRole('button', { name: /Reset to Default/ }));

        await waitFor(() => expect(settingsUpdate).toHaveBeenLastCalledWith({
            sdkEndpoints: {
                'bitcoin-mainnet': {
                    explorerUrl: 'https://cp20-api.tokenscan.io:4001',
                    encoderUrl: 'https://encoder.xchain.io/BTC',
                    hubUrl: 'https://hub.xchain.io/BTC',
                    custom: false,
                },
            },
        }));
    });

    it('rejects a malformed server URL without persisting it', () => {
        render(<EndpointsHarness />);
        const block = openNetwork('dogecoin-mainnet');
        const input = within(block).getByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.dogeparty.label,
        });

        fireEvent.change(input, { target: { value: 'not a URL' } });
        fireEvent.click(within(block).getByRole('button', { name: 'Save Endpoints' }));

        expect(settingsUpdate).not.toHaveBeenCalled();
        expect(input).toHaveAttribute('aria-invalid', 'true');
    });
});
