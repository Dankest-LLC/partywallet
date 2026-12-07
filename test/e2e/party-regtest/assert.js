// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Chain assertions for the regtest form suite. Each reads a node or a protocol API directly.
import { expect } from '@playwright/test';
import * as chain from './chain.js';

const toUnits = (amount) => Math.round(Number(amount) * 1e8);

/** Wait for a native transaction to be mined, then check its output and the recipient's balance. */
export async function expectNativeSendLanded({ coin, txid, to, amount }) {
    const units = toUnits(amount);
    const read = coin === 'bitcoin' ? chain.btcTx : chain.dogeTx;
    const tx = await chain.poll(async () => {
        const t = await read(txid);
        return t && t.confirmations >= 1 ? t : null;
    });
    expect(tx, `${coin} transaction ${txid} was not found mined`).toBeTruthy();
    expect(chain.outputsTo(tx, to), `${coin} transaction ${txid} output to ${to}`).toBe(units);
    const readBalance = coin === 'bitcoin' ? chain.btcSats : chain.dogeKoinu;
    // Dogeparty's UTXO view can trail the block by a few seconds; wait for it to settle on a value.
    const balance = (await chain.poll(async () => { const b = await readBalance(to); return b === units ? b : null; }, { timeoutMs: 60_000 }))
        ?? await readBalance(to);
    expect(balance, `on-chain ${coin} balance of ${to}`).toBe(units);
    return { txid, confirmations: tx.confirmations, balance };
}

/** Wait for a protocol send to be indexed valid, then check its decoded message and the recipient's balance. */
export async function expectTokenSendLanded({ protocol, txid, to, asset, amount }) {
    const units = toUnits(amount);
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const t = await chain.cpTx(txid);
            return t && t.confirmed && t.block_index > 0 ? t : null;
        });
        expect(tx, `Counterparty did not index ${txid} in a block`).toBeTruthy();
        expect(tx.valid, `Counterparty marks ${txid} invalid`).toBe(true);
        const msg = tx.unpacked_data?.message_data ?? {};
        expect({ type: tx.transaction_type, asset: msg.asset, quantity: Number(msg.quantity), address: msg.address },
            `decoded message of ${txid}`).toEqual({ type: 'enhanced_send', asset, quantity: units, address: to });
        const mined = await chain.btcTx(txid);
        expect(mined?.confirmations, `bitcoind confirmations of ${txid}`).toBeGreaterThanOrEqual(1);
        expect(await chain.cpBalance(to, asset), `Counterparty ${asset} balance of ${to}`).toBe(units);
        return { txid, block: tx.block_index };
    }
    const rows = await chain.poll(async () => {
        const r = await chain.xdpSends(txid);
        return r.length && r.every((x) => x.block_index > 0) ? r : null;
    });
    expect(rows, `Dogeparty did not index ${txid} in a block`).toBeTruthy();
    expect(rows.map((r) => ({ status: r.status, asset: r.asset, quantity: Number(r.quantity), destination: r.destination })),
        `decoded send of ${txid}`).toEqual([{ status: 'valid', asset, quantity: units, destination: chain.dogepartyAlias(to) }]);
    const mined = await chain.dogeTx(txid);
    expect(mined?.confirmations, `dogecoind confirmations of ${txid}`).toBeGreaterThanOrEqual(1);
    expect(await chain.xdpBalance(to, asset), `Dogeparty ${asset} balance of ${to}`).toBe(units);
    return { txid, block: rows[0].block_index };
}
