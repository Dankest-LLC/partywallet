// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
    PARTY_SERVER_MESSAGES,
    customPartyBroadcastServerFromOptions,
} from '../../../../packages/party/src/sdk/serverSettings.js';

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
    it('hides registry refresh and names default and custom servers', () => {
        settingsRecord = {
            ...settingsRecord,
            sdkEndpoints: {
                'bitcoin-mainnet': {
                    explorerUrl: 'https://counterparty.example:8443/api',
                    custom: true,
                },
            },
        };
        render(<EndpointsHarness />);

        expect(screen.queryByRole('button', { name: 'Refresh Now' })).toBeNull();
        expect(screen.queryByText(/No refresh yet/)).toBeNull();
        expect(within(document.querySelector('[data-network-row="bitcoin-mainnet"]')).getByText('counterparty.example:8443')).toBeInTheDocument();
        expect(within(document.querySelector('[data-network-row="dogecoin-mainnet"]')).getByText('Default server')).toBeInTheDocument();
        expect(within(document.querySelector('[data-network-row="bitcoin-regtest"]')).getByText('Default server')).toBeInTheDocument();
        expect(screen.queryByText('Default endpoint')).toBeNull();
    });

    it('uses PartyWallet wording for the server form', () => {
        render(<EndpointsHarness />);
        const block = openNetwork('dogecoin-mainnet');

        expect(within(block).getByText('Server changes')).toBeInTheDocument();
        expect(within(block).getByText(/Saving makes this the server PartyWallet uses/)).toBeInTheDocument();
        expect(within(block).getByRole('button', { name: 'Save server' })).toBeInTheDocument();
        expect(within(block).queryByText('Endpoint Changes')).toBeNull();
        expect(within(block).queryByRole('button', { name: 'Save Endpoints' })).toBeNull();
    });

    it.each([
        ['bitcoin-mainnet', PARTY_SERVER_MESSAGES.counterparty.label],
        ['dogecoin-mainnet', PARTY_SERVER_MESSAGES.dogeparty.label],
    ])('shows one server field for %s', (chainId, label) => {
        render(<EndpointsHarness />);
        const block = openNetwork(chainId);

        expect(within(block).getAllByRole('textbox')).toHaveLength(1);
        expect(within(block).getByRole('textbox', { name: label })).toBeInTheDocument();
        expect(within(block).queryByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.dogecoinBroadcast.label,
        })).toBeNull();
    });

    it('shows and saves both Dogecoin regtest servers with their own defaults', async () => {
        render(<EndpointsHarness />);
        const block = openNetwork('dogecoin-regtest');
        const apiInput = within(block).getByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.dogeparty.label,
        });
        const broadcastInput = within(block).getByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.dogecoinBroadcast.label,
        });

        expect(within(block).getAllByRole('textbox')).toHaveLength(2);
        expect(apiInput).toHaveValue('http://127.0.0.1:24005/rpc/');
        expect(broadcastInput).toHaveValue('http://127.0.0.1:28335');

        fireEvent.change(broadcastInput, { target: { value: 'http://localhost:38335/' } });
        fireEvent.click(within(block).getByRole('button', { name: 'Save server' }));

        await waitFor(() => expect(settingsUpdate).toHaveBeenCalledWith({
            sdkEndpoints: {
                'dogecoin-regtest': {
                    explorerUrl: 'http://127.0.0.1:24005/rpc',
                    encoderUrl: 'http://localhost:38335',
                    hubUrl: 'http://localhost:10000',
                    custom: true,
                },
            },
        }));
        const saved = settingsUpdate.mock.calls[0][0].sdkEndpoints['dogecoin-regtest'];
        expect(customPartyBroadcastServerFromOptions('dogecoin-regtest', saved))
            .toBe('http://localhost:38335');
    });

    it('validates the Dogecoin broadcast server before saving', () => {
        render(<EndpointsHarness />);
        const block = openNetwork('dogecoin-regtest');
        const broadcastInput = within(block).getByRole('textbox', {
            name: PARTY_SERVER_MESSAGES.dogecoinBroadcast.label,
        });

        fireEvent.change(broadcastInput, { target: { value: 'http://dogecoin.example' } });
        fireEvent.click(within(block).getByRole('button', { name: 'Save server' }));

        expect(settingsUpdate).not.toHaveBeenCalled();
        expect(broadcastInput).toHaveAttribute('aria-invalid', 'true');
    });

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
        fireEvent.click(within(block).getByRole('button', { name: 'Save server' }));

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
        fireEvent.click(within(block).getByRole('button', { name: 'Save server' }));

        expect(settingsUpdate).not.toHaveBeenCalled();
        expect(input).toHaveAttribute('aria-invalid', 'true');
    });
});
