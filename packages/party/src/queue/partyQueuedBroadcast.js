// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

/**
 * Recover the trusted signing context for a protocol transaction queued by a wallet action.
 * Raw imported queue entries return null and keep the shared signature verification path.
 *
 * @param {{ sdk: any, vault: any, entry: any }} options
 * @returns {Promise<{ broadcastMetadata: { source: string } } | null>}
 */
export async function partyQueuedBroadcastContext({ sdk, vault, entry }) {
    if (sdk?.partyWallet !== true) return null;
    const pendingTxId = entry?.pendingTxId;
    if (typeof pendingTxId !== 'string' || !pendingTxId) return null;
    if (typeof vault?.pendingTxs?.get !== 'function') return null;

    let record;
    try {
        record = await vault.pendingTxs.get(pendingTxId);
    } catch {
        return null;
    }
    if (record?.status !== 'queued' && record?.status !== 'broadcasting') return null;
    if (record.txHex !== entry.signedTxHex) return null;
    if (typeof record.fromAddress !== 'string' || !record.fromAddress) return null;
    return { broadcastMetadata: { source: record.fromAddress } };
}
