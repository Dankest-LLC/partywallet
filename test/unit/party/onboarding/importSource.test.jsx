// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { ImportWallet } from '../../../../packages/core/src/shared/routes/ImportWallet.jsx';

const PHRASE = 'submit can jungle kitchen right asset nominee child engine crater cherry phrase';
const PASSWORD = 'correct-horse-battery';
const FIRST_FREEWALLET_ADDRESS = '1LsQw9nMrX6DcAqEHecdsdGxfWsBE5udrm';

afterEach(cleanup);

function renderImport({ standardHasHistory, freewalletHasHistory }) {
    const getWalletHistoryBatch = vi.fn(async ({ addresses }) => {
        const isFreewallet = addresses[0] === FIRST_FREEWALLET_ADDRESS;
        const hasHistory = isFreewallet ? freewalletHasHistory : standardHasHistory;
        return { actions: hasHistory ? [{ action_index: '1' }] : [] };
    });
    const importMnemonic = vi.fn(async () => ({ walletId: 'wallet-1' }));
    render(
        <MessagingProvider shell="web" messaging={{ getWalletHistoryBatch, importMnemonic }}>
            <ImportWallet mode="fresh" onBack={() => {}} onImported={() => {}} />
        </MessagingProvider>,
    );
    fireEvent.change(screen.getByLabelText('Recovery phrase'), { target: { value: PHRASE } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    return { getWalletHistoryBatch, importMnemonic };
}

function expectTwoBulkReads(getWalletHistoryBatch) {
    expect(getWalletHistoryBatch).toHaveBeenCalledTimes(2);
    for (const [request] of getWalletHistoryBatch.mock.calls) {
        expect(request).toMatchObject({
            chainId: 'bitcoin-mainnet',
            limit: 1,
        });
        expect(request.addresses).toHaveLength(10);
    }
    expect(getWalletHistoryBatch.mock.calls[1][0].addresses.slice(0, 3)).toEqual([
        '1LsQw9nMrX6DcAqEHecdsdGxfWsBE5udrm',
        '12H4c6qoYdAvhz6ZhxeL32VvTTLm5D8AKJ',
        '14yu6aihwyLVEUaV9gChVDLQL6r5Z8LcVN',
    ]);
}

describe('FreeWallet BIP39 import source', () => {
    it.each([
        [true, false, 'bip39'],
        [false, true, 'freewallet-bip39'],
    ])('imports the only derivation with history', async (
        standardHasHistory,
        freewalletHasHistory,
        format,
    ) => {
        const { getWalletHistoryBatch, importMnemonic } = renderImport({
            standardHasHistory,
            freewalletHasHistory,
        });

        await waitFor(() => expect(importMnemonic).toHaveBeenCalledWith(
            expect.objectContaining({ mnemonic: PHRASE, format }),
        ));
        expectTwoBulkReads(getWalletHistoryBatch);
    });

    it.each([
        [false, false, 'FreeWallet', 'freewallet-bip39'],
        [true, true, 'Another wallet', 'bip39'],
    ])('asks for the wallet when history is ambiguous', async (
        standardHasHistory,
        freewalletHasHistory,
        choice,
        format,
    ) => {
        const { getWalletHistoryBatch, importMnemonic } = renderImport({
            standardHasHistory,
            freewalletHasHistory,
        });

        const prompt = await screen.findByRole('group', {
            name: 'Which wallet did this recovery phrase come from?',
        });
        expect(within(prompt).getByText(
            'Choose FreeWallet if you created it there. Otherwise choose another wallet.',
        )).toBeInTheDocument();
        expect(importMnemonic).not.toHaveBeenCalled();
        expectTwoBulkReads(getWalletHistoryBatch);

        fireEvent.click(within(prompt).getByRole('button', { name: choice }));
        await waitFor(() => expect(importMnemonic).toHaveBeenCalledWith(
            expect.objectContaining({ mnemonic: PHRASE, format }),
        ));
        expect(getWalletHistoryBatch).toHaveBeenCalledTimes(2);
    });
});
