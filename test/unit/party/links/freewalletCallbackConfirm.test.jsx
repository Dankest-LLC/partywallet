// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { registry as registryLib } from '@xchain-wallet/core';

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { SignMessageForm } from '../../../../packages/core/src/shared/routes/SignMessageForm.jsx';
import { deepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import { nextFreewalletFormPrefill } from '../../../../packages/party/src/links/freewalletFormPrefill.js';

const registry = registryLib.defaultRegistry();
const WALLET_ID = 'callback-confirm-wallet';
const CHAIN_ID = 'bitcoin-mainnet';
const ADDRESS = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
const SIGNATURE = 'signed-callback-value';
const HOST = 'example.com';
const CALLBACK_LINK = `counterparty:${ADDRESS}?action=sign&message=signed+message&callback=https%3A%2F%2Fexample.com%2Fdone`;
const NO_CALLBACK_LINK = `counterparty:${ADDRESS}?action=sign&message=signed+message`;
const DEVELOP_NO_CALLBACK_HTML_SHA256 = '451b7de0da6161c10a82c269f00d9b6395a03ba8efa831e9fac82aed36fcb612';

const SOURCE = Object.freeze({
    id: 'callback-source',
    address: ADDRESS,
    label: 'Login address',
    publicKey: '02aa',
    derivationPath: "m/44'/0'/0'/0/0",
    source: 'hd',
    role: 'receive',
});

function messagingFor(callbackResult = { sent: true }) {
    const methods = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN_ID]: [SOURCE] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [CHAIN_ID]: SOURCE }),
        getSettings: vi.fn().mockResolvedValue({ walletMode: 'full', activeNetwork: 'mainnet' }),
        listWallets: vi.fn().mockResolvedValue([{ id: WALLET_ID, name: 'Primary wallet' }]),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        signMessageRequest: vi.fn().mockResolvedValue({ signature: SIGNATURE }),
        sendFreewalletCallback: vi.fn().mockResolvedValue(callbackResult),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn().mockResolvedValue({});
        },
    });
}

function signProps(link) {
    return nextFreewalletFormPrefill(deepLinkRoute(link, registry), null).props;
}

function renderSign(link, { messaging = messagingFor(), onBack = vi.fn() } = {}) {
    const rendered = render(
        <MessagingProvider shell="web" messaging={messaging}>
            <SignMessageForm walletId={WALLET_ID} onBack={onBack} {...signProps(link)} />
        </MessagingProvider>,
    );
    return { messaging, onBack, ...rendered };
}

async function sign(link = CALLBACK_LINK, options) {
    const rendered = renderSign(link, options);
    await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(ADDRESS));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
    await waitFor(() => expect(rendered.messaging.signMessageRequest).toHaveBeenCalledTimes(1));
    return rendered;
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('FreeWallet sign-in callback confirmation', () => {
    it('keeps the signed no-callback DOM byte-identical to the captured develop baseline', async () => {
        const rendered = await sign(NO_CALLBACK_LINK);
        await waitFor(() => expect(screen.getByRole('textbox', { name: 'Signature' })).toHaveTextContent(SIGNATURE));
        expect(rendered.messaging.sendFreewalletCallback).not.toHaveBeenCalled();
        expect(screen.queryByText(`Send sign-in to ${HOST}`)).toBeNull();
        expect(createHash('sha256').update(rendered.container.innerHTML).digest('hex'))
            .toBe(DEVELOP_NO_CALLBACK_HTML_SHA256);
    });

    it('renders layout 2 after signing a callback link', async () => {
        await sign();

        expect(await screen.findByText('Confirm')).toBeInTheDocument();
        expect(screen.getByText(`Send sign-in to ${HOST}`)).toBeInTheDocument();
        const facts = screen.getByTestId('confirm-facts');
        expect(within(facts).getByText('Send to').nextElementSibling).toHaveTextContent(HOST);
        expect(within(facts).getByText('Connection').nextElementSibling).toHaveTextContent('HTTPS, encrypted');
        expect(within(facts).getByText('Address').nextElementSibling).toHaveAttribute('title', ADDRESS);
        expect(within(facts).getByLabelText(ADDRESS)).toHaveTextContent('1BoatS…ETtpyT');
        expect(within(facts).getByText('Signing with').nextElementSibling).toHaveTextContent('Primary wallet');
        expect(within(facts).getByText('Signature').nextElementSibling).toHaveTextContent('Attached');
        expect(screen.getByText('Signed message')).toBeInTheDocument();
        expect(screen.getByTestId('confirm-message-text')).toHaveTextContent('signed message');
        expect(screen.getByText('Cancel sends nothing.')).toBeInTheDocument();
        expect(screen.getByText('The signature stays on this device.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
    });

    it('sends the signed values once and shows the settled success', async () => {
        let settle;
        const messaging = messagingFor();
        messaging.sendFreewalletCallback.mockImplementation(() => new Promise((resolve) => { settle = resolve; }));
        await sign(CALLBACK_LINK, { messaging });
        const send = await screen.findByRole('button', { name: 'Send' });

        fireEvent.click(send);
        fireEvent.click(send);
        expect(messaging.sendFreewalletCallback).toHaveBeenCalledTimes(1);
        expect(messaging.sendFreewalletCallback).toHaveBeenCalledWith({
            url: 'https://example.com/done',
            address: ADDRESS,
            message: 'signed message',
            signature: SIGNATURE,
        });

        settle({ sent: true });
        expect(await screen.findByText(`Sent to ${HOST}.`)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    });

    it.each([
        [{ sent: true, unconfirmed: true }, `Sent to ${HOST}. The site did not confirm it arrived.`],
        [{ sent: false, reason: 'SEND_FAILED' }, `Not sent. ${HOST} could not be reached.`],
        [{ sent: false, reason: 'NOT_CONFIRMED' }, `Not sent. ${HOST} could not be reached.`],
    ])('shows the settled callback result for %j', async (outcome, wording) => {
        await sign(CALLBACK_LINK, { messaging: messagingFor(outcome) });
        fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
        expect(await screen.findByText(wording)).toBeInTheDocument();
    });

    it.each([
        ['Cancel', 'button'],
        ['Back to previous screen', 'button'],
    ])('%s cancels without transport and returns to the retained signature', async (name, role) => {
        const rendered = await sign();
        fireEvent.click(await screen.findByRole(role, { name }));

        await waitFor(() => expect(screen.getByRole('heading', { name: 'Sign Message' })).toBeInTheDocument());
        expect(screen.getByRole('textbox', { name: 'Signature' })).toHaveTextContent(SIGNATURE);
        expect(rendered.messaging.sendFreewalletCallback).not.toHaveBeenCalled();
        expect(screen.queryByText(`Send sign-in to ${HOST}`)).toBeNull();
    });
});
