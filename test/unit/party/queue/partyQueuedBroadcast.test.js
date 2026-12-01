// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';
import { signedTxFor } from '../../../helpers/signedTx.js';

const CHAIN_ID = 'dogecoin-regtest';
const WALLET_ID = 'wallet-party';
const PENDING_ID = 'pending-party';
const SOURCE = 'nmPartyWalletSource';
const TX_HEX = signedTxFor({ inputs: [{ type: 'p2wpkh' }] }).txHex;
const OTHER_TX_HEX = signedTxFor({
    inputs: [{ type: 'p2wpkh' }],
    outputs: [{ script: `0014${'dd'.repeat(20)}`, value: 88_000 }],
}).txHex;

function memoryPendingTxs(record) {
    let current = structuredClone(record);
    return {
        async get(id) {
            return id === current?.id ? structuredClone(current) : null;
        },
        async update(id, decide) {
            if (id !== current?.id) return false;
            const next = decide(structuredClone(current));
            if (next == null) return false;
            current = structuredClone(next);
            return true;
        },
        async findBy(key, value) {
            return current?.[key] === value ? [structuredClone(current)] : [];
        },
        read() {
            return structuredClone(current);
        },
    };
}

function memoryStorage(entries) {
    let snapshot = { [WALLET_ID]: structuredClone(entries) };
    return {
        async load() {
            return structuredClone(snapshot);
        },
        async save(next) {
            snapshot = structuredClone(next);
        },
        async clear() {
            snapshot = {};
        },
    };
}

function queuedRecord() {
    return {
        id: PENDING_ID,
        status: 'queued',
        chain: 'DOGE',
        network: 'regtest',
        fromAddress: SOURCE,
        txHex: TX_HEX,
        action: 'ISSUE',
        actionSummary: 'Issue PARTYQUEUE',
        createdAt: '2026-12-01T00:00:00.000Z',
        error: 'Dogeparty broadcast failed',
    };
}

function queueEntry() {
    return {
        id: 'queue-party',
        chainId: CHAIN_ID,
        signedTxHex: TX_HEX,
        summary: 'Issue PARTYQUEUE',
        signedAt: 1,
        pendingTxId: PENDING_ID,
    };
}

function makeHost({ storage, pendingTxs, broadcastTx }) {
    const sdk = {
        partyWallet: true,
        encoder: { broadcastTx },
    };
    const vault = {
        pendingTxs,
        wallets: {
            get: async () => ({ id: WALLET_ID, name: 'Party' }),
            list: async () => [{ id: WALLET_ID, name: 'Party' }],
        },
    };
    const host = createBackgroundHost({
        vault,
        chainRegistry: {
            get: () => ({ id: CHAIN_ID, coin: 'DOGE', networkKind: 'regtest' }),
            list: () => [],
            chainIdFor: (coin, network) => (coin === 'DOGE' && network === 'regtest' ? CHAIN_ID : null),
        },
        sdkRegistry: { get: () => sdk, for: () => sdk },
        signerPool: { get: () => null, has: () => false },
        approvals: { request: async () => ({ approved: true }) },
        bridgeEvents: { emit() {} },
        getDiagnosticContext: () => ({}),
        broadcastQueueStorage: storage,
        signThrottleStorage: null,
        logConsoleStorage: null,
    });
    return {
        call: (type, request) => host.handle({ type, request }),
        list: async () => (await host.handle({
            type: 'broadcast.queue.list', request: { walletId: WALLET_ID },
        })).result,
    };
}

describe('PartyWallet queued broadcasts', () => {
    it('sends a reloaded wallet-signed transaction through the protocol broadcaster once', async () => {
        const pendingTxs = memoryPendingTxs(queuedRecord());
        const storage = memoryStorage([queueEntry()]);
        const broadcastTx = vi.fn(async () => ({ txid: 'party-txid' }));
        const host = makeHost({ storage, pendingTxs, broadcastTx });

        expect(await host.list()).toEqual([queueEntry()]);
        const response = await host.call('broadcast.queue.broadcast', {
            walletId: WALLET_ID,
            id: queueEntry().id,
        });

        expect(response.ok, JSON.stringify(response.error ?? {})).toBe(true);
        expect(broadcastTx).toHaveBeenCalledTimes(1);
        expect(broadcastTx).toHaveBeenCalledWith(TX_HEX, { source: SOURCE });
        expect(await host.list()).toEqual([]);
        expect(pendingTxs.read()).toMatchObject({
            status: 'broadcast',
            txid: 'party-txid',
            error: null,
        });
    });

    it('keeps a failed protocol retry queued with the broadcaster error across reload', async () => {
        const pendingTxs = memoryPendingTxs(queuedRecord());
        const storage = memoryStorage([queueEntry()]);
        const error = new Error('Dogeparty node refused the queued transaction');
        const broadcastTx = vi.fn(async () => { throw error; });
        const first = makeHost({ storage, pendingTxs, broadcastTx });

        const response = await first.call('broadcast.queue.broadcast', {
            walletId: WALLET_ID,
            id: queueEntry().id,
        });

        expect(response.ok).toBe(false);
        expect(response.error.message).toBe(error.message);
        expect(broadcastTx).toHaveBeenCalledTimes(1);
        expect(pendingTxs.read()).toMatchObject({ status: 'queued', error: error.message });

        const afterReload = makeHost({ storage, pendingTxs, broadcastTx: vi.fn() });
        expect(await afterReload.list()).toEqual([
            expect.objectContaining({
                id: queueEntry().id,
                pendingTxId: PENDING_ID,
                signedTxHex: TX_HEX,
                retryAttempt: 1,
            }),
        ]);
    });

    it('does not trust protocol queue bytes that differ from the durable signed record', async () => {
        const pendingTxs = memoryPendingTxs(queuedRecord());
        const changedEntry = { ...queueEntry(), signedTxHex: OTHER_TX_HEX };
        const broadcastTx = vi.fn();
        const host = makeHost({
            storage: memoryStorage([changedEntry]),
            pendingTxs,
            broadcastTx,
        });

        const response = await host.call('broadcast.queue.broadcast', {
            walletId: WALLET_ID,
            id: changedEntry.id,
        });

        expect(response.ok).toBe(false);
        expect(response.error.name).toBe('SignatureMismatchError');
        expect(broadcastTx).not.toHaveBeenCalled();
        expect(pendingTxs.read()).toMatchObject({ status: 'queued' });
    });
});
