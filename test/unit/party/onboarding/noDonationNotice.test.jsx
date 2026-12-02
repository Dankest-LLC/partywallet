// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { CreateWallet } from '../../../../packages/core/src/shared/routes/CreateWallet.jsx';
import { ImportWallet } from '../../../../packages/core/src/shared/routes/ImportWallet.jsx';
import { composePartyActionForConfirm } from '../../../../packages/party/src/sdk/partyActions.js';
import { composePartySendForConfirm } from '../../../../packages/party/src/sdk/partySend.js';

const PHRASE = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const PASSWORD = 'correct-horse-battery';
const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';

vi.mock('@xchain-wallet/core', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        crypto: { ...actual.crypto, generateBip39Mnemonic: () => PHRASE },
    };
});

afterEach(() => {
    cleanup();
    localStorage.clear();
});

function provider(messaging, child) {
    return (
        <MessagingProvider shell="web" messaging={messaging}>
            {child}
        </MessagingProvider>
    );
}

async function finishCreate(onCreated) {
    const messaging = {
        importMnemonic: vi.fn(async () => ({ walletId: 'wallet-created' })),
    };
    render(provider(
        messaging,
        <CreateWallet mode="fresh" onBack={() => {}} onCreated={onCreated} />,
    ));
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reveal Recovery Phrase' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /saved my recovery phrase/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Verify Recovery Phrase' }));
    const words = PHRASE.split(' ');
    for (const input of await screen.findAllByLabelText(/^Word \d+$/)) {
        const position = Number(input.labels[0].textContent.match(/\d+/)[0]);
        fireEvent.change(input, { target: { value: words[position - 1] } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Create Wallet' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
}

describe('PartyWallet onboarding donation notice', () => {
    it('finishes wallet creation directly', async () => {
        const onCreated = vi.fn();

        await finishCreate(onCreated);

        expect(screen.queryByText('Automatic Donations')).toBeNull();
    });

    it('finishes wallet import directly', async () => {
        const onImported = vi.fn();
        const messaging = {
            importMnemonic: vi.fn(async () => ({ walletId: 'wallet-imported' })),
        };
        render(provider(
            messaging,
            <ImportWallet mode="fresh" onBack={() => {}} onImported={onImported} />,
        ));
        fireEvent.change(screen.getByLabelText('Recovery phrase'), { target: { value: PHRASE } });
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: PASSWORD } });
        fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: PASSWORD } });
        fireEvent.click(screen.getByRole('button', { name: 'Import' }));

        await waitFor(() => expect(onImported).toHaveBeenCalledOnce());
        expect(screen.queryByText('Automatic Donations')).toBeNull();
    });
});

describe('PartyWallet composer donation outputs', () => {
    it('disables donations for both party confirmation composers', async () => {
        const sdk = {
            network: 'bitcoin-testnet',
            party: {
                composeAction: vi.fn(async () => ({
                    actionString: 'approved-action',
                    psbt: '70736274ff',
                    encoding: 'OP_RETURN',
                    bareNativePayment: false,
                    expectedOutputs: [],
                    carrierOutputs: [],
                })),
            },
        };
        const actionData = {
            action: 'SEND',
            params: { VERSION: '0', ASSET: 'XCP', QUANTITY: '1', DESTINATION: SOURCE },
        };
        const encoderOpts = {
            pubkey: '02'.padEnd(66, '1'),
            change: SOURCE,
            customOutputs: [],
        };

        const [action, send] = await Promise.all([
            composePartyActionForConfirm({ sdk, actionData, encoderOpts, source: SOURCE }),
            composePartySendForConfirm({ sdk, actionData, encoderOpts, source: SOURCE }),
        ]);

        for (const composed of [action, send]) {
            expect(composed.adsPlan).toEqual({ canSubmit: false });
            expect(composed.deferredOutputs).toEqual([]);
            expect(composed.expectedOutputs.addressed).not.toContainEqual(
                expect.objectContaining({ isAds: true }),
            );
        }
    });
});
