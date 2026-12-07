// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import {
    AdvancedActionsForm,
    advancedActionFieldShown,
} from '../../../../packages/core/src/shared/routes/AdvancedActionsForm.jsx';
import { counterpartyDescriptor } from '../../../../packages/protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../../packages/protocol-dogeparty/src/descriptor.ts';
import { createPartyActionIntrospection } from '../../../../packages/party/src/sdk/actionIntrospection.js';
import { selectOption, selectOptionValues } from '../../../helpers/selectOption.js';

const SOURCES = {
    'bitcoin-mainnet': {
        id: 'bitcoin-source',
        address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    },
    'dogecoin-mainnet': {
        id: 'dogecoin-source',
        address: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/3'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    },
};

function makeMessaging(chainId, overrides = {}) {
    const source = SOURCES[chainId];
    const introspection = createPartyActionIntrospection(
        chainId.startsWith('bitcoin-') ? counterpartyDescriptor : dogepartyDescriptor,
    );
    return {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chainId]: source.id })),
        getSettings: vi.fn(async () => ({})),
        getAddressBalances: vi.fn(async () => ({
            native: { tick: 'BTC', divisibility: 8, quantity: '100000000' },
            tokens: [{ tick: 'PWFIXTURE', divisibility: 8, quantity: '100000000' }],
        })),
        signerReady: vi.fn(async () => ({ ready: true })),
        listActions: vi.fn(async () => introspection.getActions()),
        getActionFormats: vi.fn(async ({ action }) => introspection.getActionFormats(action)),
        getActionFields: vi.fn(async ({ action }) => introspection.getActionFields(action)),
        validateAction: vi.fn(async ({ action, params }) => introspection.validateAction(action, params)),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
        checkInputLiveness: vi.fn(),
        releaseEncoderInputs: vi.fn(),
        requoteNativeFee: vi.fn(),
        preflight: vi.fn(),
        reserve: vi.fn(),
        releaseReservation: vi.fn(),
        advancedAction: vi.fn(),
        advancedActionHw: vi.fn(),
        ...overrides,
    };
}

function mountAdvanced(chainId, overrides = {}) {
    publishWalletModes({
        wallets: [{ id: 'wallet-1', walletMode: 'full' }],
        activeWalletId: 'wallet-1',
    });
    const messaging = makeMessaging(chainId, overrides);
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <AdvancedActionsForm walletId="wallet-1" onBack={() => {}} />
        </MessagingProvider>,
    );
    return messaging;
}

async function chooseAction(action) {
    const picker = await screen.findByLabelText('Action');
    await waitFor(() => expect(picker).toBeEnabled());
    selectOption(picker, action);
}

afterEach(() => {
    cleanup();
    resetWalletModes();
    vi.restoreAllMocks();
});

describe('PartyWallet Advanced action form', () => {
    it('applies the audited field policy to both protocols', () => {
        const hiddenOnBoth = [
            ['ISSUE', 'MAX_SUPPLY'],
            ['ISSUE', 'LOCK_MINT'],
            ['ISSUE', 'LOCK_MINT_SUPPLY'],
            ['ISSUE', 'LOCK_MAX_MINT'],
            ['ISSUE', 'LOCK_SLEEP'],
            ['ISSUE', 'LOCK_CALLBACK'],
            ['MINT', 'DESTINATION'],
            ['DIVIDEND', 'MEMO'],
            ['SWEEP', 'ORDERS'],
            ['SWEEP', 'SWAPS'],
            ['SWEEP', 'DISPENSERS'],
            ['DISPENSER', 'GET_TICK'],
        ];

        for (const chainId of ['bitcoin-mainnet', 'dogecoin-mainnet']) {
            for (const [action, field] of hiddenOnBoth) {
                expect(advancedActionFieldShown(action, field, chainId), `${chainId}:${action}.${field}`)
                    .toBe(false);
            }
        }
        expect(advancedActionFieldShown('ISSUE', 'LOCK_DESCRIPTION', 'bitcoin-mainnet')).toBe(true);
        expect(advancedActionFieldShown('ISSUE', 'LOCK_DESCRIPTION', 'dogecoin-mainnet')).toBe(false);
        expect(advancedActionFieldShown('DISPENSER', 'GET_ADDRESS', 'bitcoin-mainnet')).toBe(false);
        expect(advancedActionFieldShown('DISPENSER', 'GET_ADDRESS', 'dogecoin-mainnet')).toBe(true);
    });

    it.each([
        ['bitcoin-mainnet', true],
        ['dogecoin-mainnet', false],
    ])('renders reachable issuance fields and hides refused fields on %s', async (chainId, descriptionLock) => {
        mountAdvanced(chainId);
        await chooseAction('ISSUE');

        expect(await screen.findByLabelText('RESET')).toBeInTheDocument();
        if (descriptionLock) expect(screen.getByLabelText('MIME_TYPE')).toBeInTheDocument();
        else expect(screen.queryByLabelText('MIME_TYPE')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('MAX_SUPPLY')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('LOCK_MINT')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('LOCK_MINT_SUPPLY')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('LOCK_MAX_MINT')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('LOCK_SLEEP')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('LOCK_CALLBACK')).not.toBeInTheDocument();
        expect(Boolean(screen.queryByLabelText('LOCK_DESCRIPTION'))).toBe(descriptionLock);
        expect(screen.getByText(
            'Pick any available protocol action to compose it from its raw fields.',
        )).toBeInTheDocument();
    });

    it('filters every Dogeparty-missing capability even if a host over-reports it', async () => {
        mountAdvanced('dogecoin-mainnet', {
            listActions: vi.fn().mockResolvedValue([
                'SEND', 'FAIRMINTER', 'FAIRMINT', 'ATTACH', 'DETACH', 'MOVETOUTXO',
                'POOLDEPOSIT', 'POOLWITHDRAW',
            ]),
        });

        const picker = await screen.findByLabelText('Action');
        await waitFor(() => expect(picker).toBeEnabled());
        expect(selectOptionValues(picker)).toEqual(['', 'SEND']);
    });

    it('emits issuance reset and MIME type in the raw action object', async () => {
        const messaging = mountAdvanced('bitcoin-mainnet');
        await chooseAction('ISSUE');
        selectOption(await screen.findByLabelText('Format version'), '0');
        fireEvent.change(screen.getByLabelText('TICK'), { target: { value: 'PWFIXTURE' } });
        fireEvent.change(screen.getByLabelText('MINT_SUPPLY'), { target: { value: '100' } });
        fireEvent.change(screen.getByLabelText('RESET'), { target: { value: '1' } });
        fireEvent.change(screen.getByLabelText('MIME_TYPE'), { target: { value: 'image/png' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign Action' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'ISSUE',
            params: {
                VERSION: '0',
                TICK: 'PWFIXTURE',
                MINT_SUPPLY: '100',
                RESET: '1',
                MIME_TYPE: 'image/png',
            },
        });
    });

    it('emits broadcast value and fee in the raw action object', async () => {
        const messaging = mountAdvanced('dogecoin-mainnet');
        await chooseAction('BROADCAST');
        fireEvent.change(await screen.findByLabelText('MESSAGE'), { target: { value: 'Price update' } });
        fireEvent.change(screen.getByLabelText('VALUE'), { target: { value: '12.5' } });
        fireEvent.change(screen.getByLabelText('FEE'), { target: { value: '0.01' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign Action' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'BROADCAST',
            params: {
                MESSAGE: 'Price update',
                VALUE: '12.5',
                FEE: '0.01',
            },
        });
    });

    it('refuses an ATTACH amount above the selected source balance at AMOUNT', async () => {
        const messaging = mountAdvanced('bitcoin-mainnet');
        await chooseAction('ATTACH');
        fireEvent.change(await screen.findByLabelText('TICK'), { target: { value: 'PWFIXTURE' } });
        fireEvent.change(screen.getByLabelText('AMOUNT'), { target: { value: '1.00000001' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign Action' }));

        await waitFor(() => expect(screen.getByLabelText('AMOUNT')).toHaveAttribute('aria-invalid', 'true'));
        expect(screen.getAllByText('Amount exceeds the available balance.').length).toBeGreaterThan(0);
        expect(messaging.getAddressBalances).toHaveBeenCalledWith(
            'bitcoin-mainnet',
            SOURCES['bitcoin-mainnet'].address,
        );
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('AMOUNT'), { target: { value: '1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign Action' }));
        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
    });
});
