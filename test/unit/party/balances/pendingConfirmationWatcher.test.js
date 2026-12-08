// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    PARTY_CONFIRMATION_MAX_AGE_MS,
    PARTY_CONFIRMATION_POLL_MS,
    createPartyPendingConfirmationWatcher,
} from '../../../../packages/party/src/pending/PartyPendingConfirmationWatcher.js';

const TXID_A = 'aa'.repeat(32);
const TXID_B = 'bb'.repeat(32);

function setupWatcher(chainId, rows) {
    const getTransaction = vi.fn();
    for (const row of rows) getTransaction.mockResolvedValueOnce(row);
    const sdk = { partyWallet: true, getTransaction };
    const markWalletDataStale = vi.fn();
    const watcher = createPartyPendingConfirmationWatcher({
        getSdk: vi.fn((requestedChainId) => (requestedChainId === chainId ? sdk : null)),
        onConfirmed: markWalletDataStale,
    });
    return { getTransaction, markWalletDataStale, watcher };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('PartyWallet pending confirmation watcher', () => {
    it.each([
        ['BTC', 'bitcoin-regtest'],
        ['DOGE', 'dogecoin-regtest'],
    ])('tracks a plain %s send with coin transaction status and stops once confirmed', async (
        _ticker,
        chainId,
    ) => {
        const getTransaction = vi.fn();
        const getTransactionStatus = vi.fn()
            .mockResolvedValueOnce({ status: 'mempool' })
            .mockResolvedValueOnce({ status: 'confirmed', confirmations: 1 });
        const onConfirmed = vi.fn();
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction, getTransactionStatus }),
            onConfirmed,
        });

        expect(watcher.watchBroadcast({
            chainId,
            result: { txid: TXID_A, action: null },
        })).toBe(true);

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransactionStatus).toHaveBeenCalledTimes(1);
        expect(getTransactionStatus).toHaveBeenLastCalledWith(TXID_A);
        expect(getTransaction).not.toHaveBeenCalled();
        expect(onConfirmed).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransactionStatus).toHaveBeenCalledTimes(2);
        expect(getTransaction).not.toHaveBeenCalled();
        expect(onConfirmed).toHaveBeenCalledOnce();
        expect(onConfirmed).toHaveBeenCalledWith({ chainId, txid: TXID_A, native: true });

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS * 3);
        expect(getTransactionStatus).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['Counterparty', 'bitcoin-regtest'],
        ['Dogeparty', 'dogecoin-regtest'],
    ])('recognizes the real bare native %s send result shape', async (_protocol, chainId) => {
        const getTransaction = vi.fn();
        const getTransactionStatus = vi.fn().mockResolvedValue({
            status: 'confirmed',
            confirmations: 1,
        });
        const onConfirmed = vi.fn();
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction, getTransactionStatus }),
            onConfirmed,
        });

        expect(watcher.watchBroadcast({
            chainId,
            result: {
                txid: TXID_A,
                actionString: null,
                action: 'SEND',
                version: null,
                indexed: null,
            },
        })).toBe(true);

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransactionStatus).toHaveBeenCalledOnce();
        expect(getTransaction).not.toHaveBeenCalled();
        expect(onConfirmed).toHaveBeenCalledWith({ chainId, txid: TXID_A, native: true });
    });

    it.each([
        ['Counterparty', 'bitcoin-regtest'],
        ['Dogeparty', 'dogecoin-regtest'],
    ])('keeps the real %s action result shape on the protocol lookup', async (_protocol, chainId) => {
        const getTransaction = vi.fn().mockResolvedValue({
            tx_hash: TXID_A,
            block_index: 901_234,
        });
        const getTransactionStatus = vi.fn();
        const onConfirmed = vi.fn();
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction, getTransactionStatus }),
            onConfirmed,
        });

        expect(watcher.watchBroadcast({
            chainId,
            result: {
                txid: TXID_A,
                actionString: 'ISSUANCE',
                action: 'ISSUE',
                version: 1,
                indexed: null,
            },
        })).toBe(true);

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledWith(TXID_A, 'tx_hash');
        expect(getTransactionStatus).not.toHaveBeenCalled();
        expect(onConfirmed).toHaveBeenCalledWith({ chainId, txid: TXID_A, native: false });
    });

    it('keeps a protocol send on the protocol transaction lookup until it is indexed', async () => {
        const getTransaction = vi.fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ tx_hash: TXID_A, block_index: 901_234 });
        const getTransactionStatus = vi.fn();
        const onConfirmed = vi.fn();
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction, getTransactionStatus }),
            onConfirmed,
        });

        watcher.watchBroadcast({
            chainId: 'bitcoin-regtest',
            result: { txid: TXID_A, action: 'SEND' },
        });

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(1);
        expect(getTransactionStatus).not.toHaveBeenCalled();
        expect(onConfirmed).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(2);
        expect(getTransactionStatus).not.toHaveBeenCalled();
        expect(onConfirmed).toHaveBeenCalledOnce();
        expect(onConfirmed).toHaveBeenCalledWith({
            chainId: 'bitcoin-regtest',
            txid: TXID_A,
            native: false,
        });
    });

    it('retries a confirmed send when its pending-ledger transition fails', async () => {
        const getTransactionStatus = vi.fn().mockResolvedValue({
            status: 'confirmed',
            confirmations: 1,
        });
        const onConfirmed = vi.fn()
            .mockRejectedValueOnce(new Error('pending store unavailable'))
            .mockResolvedValueOnce(true);
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({
                partyWallet: true,
                getTransaction: vi.fn(),
                getTransactionStatus,
            }),
            onConfirmed,
        });

        watcher.watchBroadcast({
            chainId: 'bitcoin-regtest',
            result: { txid: TXID_A, action: null },
        });
        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(watcher.pendingCount()).toBe(1);

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(onConfirmed).toHaveBeenCalledTimes(2);
        expect(watcher.pendingCount()).toBe(0);
    });

    it.each([
        [
            'Counterparty',
            'bitcoin-regtest',
            { tx_hash: TXID_A, block_index: 9_999_999, block_hash: 'mempool' },
            { tx_hash: TXID_A, block_index: 901_234, block_hash: '01'.repeat(32) },
        ],
        [
            'Dogeparty',
            'dogecoin-regtest',
            { tx_hash: TXID_A, status: 'mempool' },
            { tx_hash: TXID_A, block_index: 6_386_712, block_hash: '02'.repeat(32) },
        ],
    ])('marks wallet data stale once when a %s broadcast confirms', async (
        _protocol,
        chainId,
        unconfirmed,
        confirmed,
    ) => {
        const { getTransaction, markWalletDataStale, watcher } = setupWatcher(
            chainId,
            [unconfirmed, unconfirmed, confirmed],
        );

        expect(watcher.watchBroadcast({ chainId, result: { txid: TXID_A } })).toBe(true);
        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(1);
        expect(getTransaction).toHaveBeenLastCalledWith(TXID_A, 'tx_hash');
        expect(markWalletDataStale).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(2);
        expect(markWalletDataStale).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(3);
        expect(markWalletDataStale).toHaveBeenCalledTimes(1);
        expect(markWalletDataStale).toHaveBeenCalledWith({ chainId, txid: TXID_A, native: false });

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS * 3);
        expect(getTransaction).toHaveBeenCalledTimes(3);
        expect(markWalletDataStale).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['top-level false', { confirmed: false, block_index: 123 }],
        ['nested false', { status: { confirmed: false }, confirmations: 2 }],
    ])('keeps polling when %s overrides a positive confirmation signal', async (_label, row) => {
        const { getTransaction, markWalletDataStale, watcher } = setupWatcher(
            'bitcoin-regtest',
            [row, { confirmed: true }],
        );

        watcher.watch({ chainId: 'bitcoin-regtest', txid: TXID_A });
        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(1);
        expect(markWalletDataStale).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(2);
        expect(markWalletDataStale).toHaveBeenCalledTimes(1);
    });

    it('requests each pending txid exactly once per tick', async () => {
        const chainId = 'bitcoin-regtest';
        const getTransaction = vi.fn().mockResolvedValue({ block_index: null });
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction }),
            onConfirmed: vi.fn(),
        });

        watcher.watch({ chainId, txid: TXID_A });
        watcher.watch({ chainId, txid: TXID_B });
        watcher.watch({ chainId, txid: TXID_A });

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(2);
        expect(getTransaction.mock.calls.map(([txid]) => txid).sort()).toEqual([TXID_A, TXID_B]);

        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(4);
    });

    it('stops every pending poll when the wallet locks', async () => {
        const chainId = 'dogecoin-regtest';
        const { getTransaction, markWalletDataStale, watcher } = setupWatcher(
            chainId,
            [{ tx_hash: TXID_A }, { tx_hash: TXID_A, block_index: 1 }],
        );

        watcher.watch({ chainId, txid: TXID_A });
        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS);
        expect(getTransaction).toHaveBeenCalledTimes(1);

        watcher.stop();
        await vi.advanceTimersByTimeAsync(PARTY_CONFIRMATION_POLL_MS * 3);
        expect(getTransaction).toHaveBeenCalledTimes(1);
        expect(markWalletDataStale).not.toHaveBeenCalled();
        expect(watcher.pendingCount()).toBe(0);
    });

    it('gives up without another request after two hours', async () => {
        let currentTime = 0;
        let poll = null;
        const getTransaction = vi.fn();
        const watcher = createPartyPendingConfirmationWatcher({
            getSdk: () => ({ partyWallet: true, getTransaction }),
            onConfirmed: vi.fn(),
            now: () => currentTime,
            setInterval: (callback) => {
                poll = callback;
                return 1;
            },
            clearInterval: vi.fn(),
        });

        watcher.watch({ chainId: 'bitcoin-regtest', txid: TXID_A });
        currentTime = PARTY_CONFIRMATION_MAX_AGE_MS;
        await poll();

        expect(getTransaction).not.toHaveBeenCalled();
        expect(watcher.pendingCount()).toBe(0);
    });
});
