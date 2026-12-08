// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_CONFIRMATION_POLL_MS = 10_000;
export const PARTY_CONFIRMATION_MAX_AGE_MS = 2 * 60 * 60_000;
// Exclude Counterparty's mempool sentinel from confirmed block indexes.
const COUNTERPARTY_MEMPOOL_BLOCK_INDEX = 9_999_999;

function confirmedTransaction(row) {
    if (!row || typeof row !== 'object') return false;
    if (row.confirmed === false || row.status?.confirmed === false) return false;
    if (row.status === 'mempool') return false;
    if (row.status === 'confirmed') return true;
    const blockHash = row.block_hash ?? row.blockHash;
    if (typeof blockHash === 'string' && blockHash.toLowerCase() === 'mempool') return false;
    const blockIndex = row.block_index ?? row.blockIndex;
    if (blockIndex === COUNTERPARTY_MEMPOOL_BLOCK_INDEX) return false;
    if (Number.isFinite(blockIndex) && blockIndex > 0) return true;
    if (row.confirmed === true || row.status?.confirmed === true) return true;
    return Number.isFinite(row.confirmations) && row.confirmations > 0;
}

/**
 * Poll coin status for plain payments and protocol rows for action broadcasts.
 * One shared timer prevents list size from multiplying polling intervals.
 */
export function createPartyPendingConfirmationWatcher({
    getSdk,
    onConfirmed,
    now = () => Date.now(),
    setInterval: schedule = globalThis.setInterval?.bind(globalThis),
    clearInterval: cancel = globalThis.clearInterval?.bind(globalThis),
    pollMs = PARTY_CONFIRMATION_POLL_MS,
    maxAgeMs = PARTY_CONFIRMATION_MAX_AGE_MS,
} = {}) {
    if (typeof getSdk !== 'function') throw new TypeError('Party pending confirmations require getSdk');
    if (typeof onConfirmed !== 'function') throw new TypeError('Party pending confirmations require onConfirmed');
    if (typeof schedule !== 'function' || typeof cancel !== 'function') {
        throw new TypeError('Party pending confirmations require interval timers');
    }

    const pending = new Map();
    let timer = null;

    const stopTimerIfIdle = () => {
        if (pending.size !== 0 || timer === null) return;
        cancel(timer);
        timer = null;
    };

    const pollOne = async (key, entry) => {
        if (entry.inFlight || !pending.has(key)) return;
        if (now() - entry.addedAt >= maxAgeMs) {
            pending.delete(key);
            stopTimerIfIdle();
            return;
        }
        entry.inFlight = true;
        try {
            const row = entry.native
                ? await entry.sdk.getTransactionStatus(entry.txid)
                : await entry.sdk.getTransaction(entry.txid, 'tx_hash');
            if (!pending.has(key) || !confirmedTransaction(row)) return;
            await onConfirmed({
                chainId: entry.chainId,
                txid: entry.txid,
                native: entry.native,
            });
            if (!pending.has(key)) return;
            pending.delete(key);
        } catch {
            // Keep transient transaction read failures pending for the next tick.
        } finally {
            entry.inFlight = false;
            stopTimerIfIdle();
        }
    };

    const poll = () => Promise.all([...pending.entries()].map(([key, entry]) => pollOne(key, entry)));

    const watch = ({ chainId, txid, native = false } = {}) => {
        if (typeof chainId !== 'string' || !chainId) return false;
        if (typeof txid !== 'string' || !txid) return false;
        let sdk;
        try { sdk = getSdk(chainId); } catch { return false; }
        if (sdk?.partyWallet !== true) return false;
        if (native ? typeof sdk.getTransactionStatus !== 'function' : typeof sdk.getTransaction !== 'function') {
            return false;
        }
        const normalizedTxid = txid.toLowerCase();
        const key = `${chainId}:${normalizedTxid}`;
        if (!pending.has(key)) {
            pending.set(key, {
                chainId,
                txid: normalizedTxid,
                sdk,
                native,
                addedAt: now(),
                inFlight: false,
            });
        }
        if (timer === null) timer = schedule(() => poll(), pollMs);
        return true;
    };

    return {
        watch,
        watchBroadcast({ chainId, result } = {}) {
            const txid = result?.txid ?? result?.broadcast?.txid;
            return watch({
                chainId: chainId ?? result?.chainId,
                txid,
                native: result?.action === null || result?.actionString === null,
            });
        },
        stop() {
            pending.clear();
            if (timer !== null) cancel(timer);
            timer = null;
        },
        pendingCount() {
            return pending.size;
        },
    };
}
