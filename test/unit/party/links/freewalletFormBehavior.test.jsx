// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { registry as registryLib } from '@xchain-wallet/core';

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { BroadcastForm } from '../../../../packages/core/src/shared/routes/BroadcastForm.jsx';
import { SignMessageForm } from '../../../../packages/core/src/shared/routes/SignMessageForm.jsx';
import { deepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import { nextFreewalletFormPrefill } from '../../../../packages/party/src/links/freewalletFormPrefill.js';

const registry = registryLib.defaultRegistry();
const WALLET_ID = 'freewallet-prefill-wallet';
const CHAIN_ID = 'bitcoin-mainnet';
const OWN_ADDRESS = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
const FOREIGN_ADDRESS = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';
const DOGE_CHAIN_ID = 'dogecoin-mainnet';
const DOGE_ADDRESS = 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';
const SOURCE = Object.freeze({
    id: 'own-source',
    address: OWN_ADDRESS,
    publicKey: '02aa',
    derivationPath: "m/44'/0'/0'/0/0",
    source: 'hd',
    role: 'receive',
});

function messagingFor() {
    const methods = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN_ID]: [SOURCE] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [CHAIN_ID]: SOURCE }),
        getSettings: vi.fn().mockResolvedValue({ walletMode: 'full', activeNetwork: 'mainnet' }),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        signMessageRequest: vi.fn().mockResolvedValue({ signature: 'signed' }),
        sendFreewalletCallback: vi.fn().mockResolvedValue(undefined),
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

function renderSign(link, {
    messaging = messagingFor(),
    onBack = vi.fn(),
    onSignInCallbackPending = vi.fn(),
} = {}) {
    const rendered = render(
        <MessagingProvider shell="web" messaging={messaging}>
            <SignMessageForm
                walletId={WALLET_ID}
                onBack={onBack}
                onSignInCallbackPending={onSignInCallbackPending}
                {...signProps(link)}
            />
        </MessagingProvider>,
    );
    return { messaging, onBack, onSignInCallbackPending, ...rendered };
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('FreeWallet sign link form behavior', () => {
    it('shows a multiline value and signs the exact CRLF bytes from the link', async () => {
        const { messaging } = renderSign(
            `counterparty:${OWN_ADDRESS}?action=sign&message=first%0D%0Asecond`,
        );

        const field = await screen.findByLabelText('Message');
        expect(field.value.replace(/\r\n/g, '\n')).toBe('first\nsecond');
        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(OWN_ADDRESS));
        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        await waitFor(() => expect(messaging.signMessageRequest).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'first\r\nsecond' }),
        ));
    });

    it('lets a link prefill beat a saved draft and selects its owned address', async () => {
        localStorage.setItem(`xc:formdraft:sign-message:${WALLET_ID}`, JSON.stringify({
            savedAt: Date.now(),
            network: 'mainnet',
            values: { chainId: CHAIN_ID, addressId: 'other-source', message: 'stored draft' },
        }));
        renderSign(`counterparty:${OWN_ADDRESS}?action=sign&message=linked-message`);

        expect(await screen.findByLabelText('Message')).toHaveValue('linked-message');
        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(OWN_ADDRESS));
        expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
    });

    it('refuses a foreign linked address without substituting an owned address', async () => {
        const { messaging } = renderSign(
            `counterparty:${FOREIGN_ADDRESS}?action=sign&message=foreign-address`,
        );

        expect(await screen.findByText('This link requests an address that this wallet cannot sign for.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /^Signing with Bitcoin$/ }));
        expect(screen.queryByLabelText('Signing address')).toBeNull();
        expect(screen.queryByText(OWN_ADDRESS)).toBeNull();
        expect(screen.getByRole('button', { name: 'Sign Message' })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        expect(messaging.signMessageRequest).not.toHaveBeenCalled();
    });

    it('uses the link family on the active network when no address is named', async () => {
        const messaging = messagingFor();
        const dogeSource = {
            ...SOURCE,
            id: 'doge-source',
            address: DOGE_ADDRESS,
        };
        messaging.getAddressesByChain.mockResolvedValue({
            [CHAIN_ID]: [SOURCE],
            [DOGE_CHAIN_ID]: [dogeSource],
        });
        messaging.getActiveAddresses.mockResolvedValue({
            [CHAIN_ID]: SOURCE,
            [DOGE_CHAIN_ID]: dogeSource,
        });
        renderSign('dogewallet:?action=sign&message=doge-family', { messaging });

        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(DOGE_ADDRESS));
        expect(screen.getByLabelText('Message')).toHaveValue('doge-family');
    });

    it('creates an inert pending callback from signed values and drops it on confirm back', async () => {
        const fetchSpy = vi.fn();
        vi.stubGlobal('fetch', fetchSpy);
        const xhrOpen = vi.spyOn(XMLHttpRequest.prototype, 'open');
        const { messaging, onBack, onSignInCallbackPending } = renderSign(
            `counterparty:${OWN_ADDRESS}?action=sign&message=callback-message&callback=https%3A%2F%2Fexample.com%2Fdone`,
        );

        expect(await screen.findByLabelText('Message')).toHaveValue('callback-message');
        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(OWN_ADDRESS));
        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        await waitFor(() => expect(messaging.signMessageRequest).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(onSignInCallbackPending).toHaveBeenLastCalledWith(
            expect.objectContaining({
                host: 'example.com',
                address: OWN_ADDRESS,
                message: 'callback-message',
                signature: 'signed',
            }),
        ));
        expect(messaging.sendFreewalletCallback).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByRole('button', { name: 'Back to previous screen' }));
        expect(onBack).not.toHaveBeenCalled();
        expect(onSignInCallbackPending).toHaveBeenLastCalledWith(null);
        expect(screen.getByRole('textbox', { name: 'Signature' })).toHaveTextContent('signed');
        expect(messaging.sendFreewalletCallback).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(xhrOpen).not.toHaveBeenCalled();
    });

    it('confirm sends the exact address, message, signature, and parsed href once', async () => {
        const { messaging, onSignInCallbackPending } = renderSign(
            `counterparty:${OWN_ADDRESS}?action=sign&message=signed+message&callback=https%3A%2F%2FEXAMPLE.com%2Fa%2F..%2Fdone`,
        );
        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(OWN_ADDRESS));
        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        await waitFor(() => expect(onSignInCallbackPending).toHaveBeenLastCalledWith(expect.any(Object)));
        const pending = onSignInCallbackPending.mock.calls.at(-1)[0];
        await expect(pending.confirm()).resolves.toEqual({ sent: true });
        expect(messaging.sendFreewalletCallback).toHaveBeenCalledWith({
            url: 'https://example.com/done',
            address: OWN_ADDRESS,
            message: 'signed message',
            signature: 'signed',
        });
        await pending.confirm();
        expect(messaging.sendFreewalletCallback).toHaveBeenCalledTimes(1);
    });

    it('invalidates pending callbacks on edit, re-sign, and unmount', async () => {
        const rendered = renderSign(
            `counterparty:${OWN_ADDRESS}?action=sign&message=first&callback=https%3A%2F%2Fexample.com%2Fdone`,
        );
        await waitFor(() => expect(screen.getByLabelText('Signing address')).toHaveValue(OWN_ADDRESS));
        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        await waitFor(() => expect(rendered.onSignInCallbackPending)
            .toHaveBeenLastCalledWith(expect.any(Object)));
        const first = rendered.onSignInCallbackPending.mock.calls.at(-1)[0];

        fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
        fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'second' } });
        expect(rendered.onSignInCallbackPending).toHaveBeenLastCalledWith(null);
        await expect(first.confirm()).resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });

        fireEvent.click(screen.getByRole('button', { name: 'Sign Message' }));
        await waitFor(() => expect(rendered.onSignInCallbackPending.mock.calls.at(-1)[0])
            .toEqual(expect.objectContaining({ message: 'second' })));
        const second = rendered.onSignInCallbackPending.mock.calls.at(-1)[0];
        rendered.unmount();
        await expect(second.confirm()).resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });
        expect(rendered.messaging.sendFreewalletCallback).not.toHaveBeenCalled();
    });
});

describe('FreeWallet broadcast link form behavior', () => {
    it('places the routed message in the existing broadcast field', async () => {
        const messaging = messagingFor();
        const props = nextFreewalletFormPrefill(
            deepLinkRoute('counterparty:?action=broadcast&message=linked-broadcast', registry),
            null,
        ).props;
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <BroadcastForm
                    walletId={WALLET_ID}
                    initialChainId={CHAIN_ID}
                    initialFromAddress={OWN_ADDRESS}
                    onBack={() => {}}
                    {...props}
                />
            </MessagingProvider>,
        );

        expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('linked-broadcast');
    });
});
