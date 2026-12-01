// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { AdvancedActionsForm } from '../../../../packages/core/src/shared/routes/AdvancedActionsForm.jsx';
import { submitFailureMessage } from '../../../../packages/core/src/shared/utils/submitFailureMessage.js';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';
import { hydrateEnvelopeError } from '../../../../packages/extension/src/background/MessageHost.js';
import {
    PARTY_ACTION_REFUSAL_NAME,
    partyActionFieldRefusal,
} from '../../../../packages/party/src/sdk/partyActionRefusals.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { selectOption, selectOptionValues } from '../../../helpers/selectOption.js';

const CHAIN = 'bitcoin-testnet';
const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const REFUSAL = 'Amount must be empty for a free fair mint because the minter sets the quantity.';

const sourceAddress = {
    schemaVersion: 4,
    id: 'address-1',
    accountId: 'account-1',
    chain: 'bitcoin',
    network: 'testnet',
    source: 'hd',
    addressType: 'p2pkh',
    derivationPath: "m/44'/1'/0'/0/0",
    address: SOURCE,
    publicKey: PUBLIC_KEY,
    label: 'BTC Address #1',
    pinned: false,
    hidden: false,
    signerId: 'signer-1',
    role: 'receive',
    createdAt: '2026-12-01T00:00:00.000Z',
};

function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
}

function memCollection(initial = []) {
    const records = new Map(initial.map((record) => [record.id, clone(record)]));
    return {
        get: async (id) => clone(records.get(id) ?? null),
        list: async () => Array.from(records.values(), clone),
        put: async (record) => { records.set(record.id, clone(record)); },
        findBy: async (field, value) => Array.from(records.values())
            .filter((record) => record[field] === value)
            .map(clone),
    };
}

function json(body) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

class LocalXChainSDK {
    constructor() {
        this.wallet = {
            deriveAddress: vi.fn(),
            signPsbt: vi.fn(),
            txidOf: vi.fn(),
            validateAddress: vi.fn(),
            getBitcoinNetwork: () => ({ dustThreshold: 546 }),
            decomposePsbt: vi.fn(),
        };
        this.auth = {};
    }
}

function createHostMessaging() {
    const reads = [];
    vi.stubGlobal('fetch', vi.fn(async (input) => {
        const url = new URL(String(input));
        reads.push(url);
        if (url.pathname === '/v2/assets/PWFIXTURE/fairminters') {
            return json({ result: [{
                asset: 'PWFIXTURE',
                price: 0,
                max_mint_per_tx: 2_000_000_000,
                max_mint_per_tx_normalized: '20',
                divisible: true,
                asset_info: { divisible: true },
                status: 'open',
            }] });
        }
        throw new Error(`Unexpected request: ${url.pathname}`);
    }));
    const sdk = createPartySdkFactory(LocalXChainSDK)({
        network: CHAIN,
        explorerUrl: 'https://counterparty.example',
    });
    const settings = {
        schemaVersion: 2,
        activeNetwork: 'testnet',
        fees: {},
        ads: { enabled: false, perChain: {} },
        privacy: { changeAddressRotation: false },
    };
    const vault = {
        wallets: memCollection([{
            id: 'wallet-1', schemaVersion: 1, name: 'Wallet', format: 'bip39', importedKeys: [],
        }]),
        accounts: memCollection([{
            schemaVersion: 2,
            id: 'account-1',
            walletId: 'wallet-1',
            index: 0,
            name: 'Main',
            activeAddressByChainId: {},
            createdAt: '2026-12-01T00:00:00.000Z',
        }]),
        addresses: memCollection([sourceAddress]),
        settings: { get: vi.fn().mockResolvedValue(settings) },
    };
    const host = createBackgroundHost({
        vault,
        chainRegistry: defaultRegistry(),
        sdkRegistry: { get: () => sdk },
        broadcastQueueStorage: null,
        signThrottleStorage: null,
        logConsoleStorage: null,
    });
    let refusalEnvelope = null;
    const call = async (type, request) => {
        const response = await host.handle({ type, request });
        if (response.ok) return response.result;
        refusalEnvelope = response.error;
        throw hydrateEnvelopeError(response.error);
    };
    return {
        reads,
        refusalEnvelope: () => refusalEnvelope,
        messaging: {
            getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN]: [sourceAddress] }),
            getActiveAddresses: vi.fn().mockResolvedValue({}),
            getSettings: vi.fn().mockResolvedValue(settings),
            signerReady: vi.fn().mockResolvedValue({ ready: false }),
            listActions: (request) => call('sdk.listActions', request),
            getActionFormats: (request) => call('sdk.getActionFormats', request),
            getActionFields: (request) => call('sdk.getActionFields', request),
            validateAction: (request) => call('sdk.validateAction', request),
            composeForConfirm: (request) => call('action.composeForConfirm', request),
            checkInputLiveness: vi.fn(),
            releaseEncoderInputs: vi.fn(),
            requoteNativeFee: vi.fn(),
            preflight: vi.fn(),
            reserve: vi.fn(),
            releaseReservation: vi.fn(),
            advancedAction: vi.fn(),
            advancedActionHw: vi.fn(),
        },
    };
}

afterEach(() => {
    cleanup();
    resetWalletModes();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet Advanced action refusal seam', () => {
    it('shows a free fair mint refusal on AMOUNT after the shared host round trip', async () => {
        publishWalletModes({
            wallets: [{ id: 'wallet-1', walletMode: 'full' }],
            activeWalletId: 'wallet-1',
        });
        const { messaging, reads, refusalEnvelope } = createHostMessaging();

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <AdvancedActionsForm walletId="wallet-1" onBack={() => {}} />
            </MessagingProvider>,
        );

        const action = await screen.findByLabelText('Action');
        await waitFor(() => expect(selectOptionValues(action)).toContain('FAIRMINT'));
        selectOption(action, 'FAIRMINT');
        fireEvent.change(await screen.findByLabelText('TICK'), { target: { value: 'PWFIXTURE' } });
        fireEvent.change(await screen.findByLabelText('AMOUNT'), { target: { value: '10' } });
        await waitFor(() => expect(screen.getByRole('button', { name: 'Sign Action' })).toBeEnabled());
        fireEvent.click(screen.getByRole('button', { name: 'Sign Action' }));

        const amount = await screen.findByLabelText('AMOUNT');
        await waitFor(() => expect(amount).toHaveAttribute('aria-invalid', 'true'));
        expect(screen.getAllByText(REFUSAL).length).toBeGreaterThan(0);
        expect(refusalEnvelope()).toEqual(expect.objectContaining({
            name: PARTY_ACTION_REFUSAL_NAME,
            message: REFUSAL,
        }));
        expect(refusalEnvelope()).not.toHaveProperty('field');
        expect(reads.some((url) => url.pathname.endsWith('/compose/fairmint'))).toBe(false);
    });

    it('does not reveal the same text from an untyped error', () => {
        const error = new Error(REFUSAL);

        expect(partyActionFieldRefusal(error)).toBeNull();
        expect(submitFailureMessage(error, { fallback: error.message }))
            .toBe("Couldn't complete this. Something went wrong. Try again.");
    });
});
