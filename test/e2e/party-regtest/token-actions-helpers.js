// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { expect } from '@playwright/test';
import * as chain from './chain.js';
import * as ui from './ui.js';

const units = (amount) => Math.round(Number(amount) * 1e8);

export async function openActionAs(page, label, { coin, address }) {
    const done = page.getByRole('main').getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
    await ui.openMenuItem(page, 'All actions');
    await page.getByRole('main').getByRole('button', { name: new RegExp(`^${label}\\b`) }).click();
    await ui.chooseNetwork(page, coin);
    await ui.chooseFrom(page, address);
}

export async function expectNoConfirm(page) {
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
}

export async function discardForm(page) {
    const back = page.getByRole('button', { name: 'Back to previous screen', exact: true });
    if (!(await back.isVisible().catch(() => false))) return;
    await back.click();
    const discard = page.getByRole('dialog').getByRole('button', { name: 'Discard and leave', exact: true });
    if (await discard.isVisible().catch(() => false)) await discard.click();
}

export async function submitTypedAction(party, buttonName, word, coin) {
    const { page } = party;
    const mark = party.log.broadcasts.length;
    await page.getByRole('main').getByRole('button', { name: buttonName, exact: true }).last().click();
    const modal = page.getByTestId('confirm-modal');
    await expect(modal).toBeVisible({ timeout: 120_000 });
    await modal.getByRole('textbox', { name: new RegExp(`Type "${word}" to confirm`) }).fill(word);
    const confirmText = await ui.approveConfirm(page);
    await expect.poll(() => party.log.broadcasts.slice(mark)
        .find((entry) => entry.coin === coin && entry.txid)?.txid ?? null,
    { timeout: 120_000 }).not.toBeNull();
    const hit = party.log.broadcasts.slice(mark).find((entry) => entry.coin === coin && entry.txid);
    return { txid: hit.txid, confirmText };
}

export async function protocolRows(protocol, method, txid) {
    if (protocol === 'counterparty') return chain.cpTx(txid);
    return chain.xdp(method, {
        filters: [{ field: 'tx_hash', op: '==', value: txid }],
        filterop: 'AND',
    });
}

async function counterpartyEvents(txid) {
    return chain.cp(`/v2/transactions/${txid}/events?limit=100`).catch(() => []);
}

function plainMemo(value) {
    const text = String(value ?? '');
    if (!text || text.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(text)) return text;
    const decoded = Buffer.from(text, 'hex').toString('utf8');
    return Buffer.from(decoded, 'utf8').toString('hex').toLowerCase() === text.toLowerCase()
        ? decoded : text;
}

export async function expectIssuance({ protocol, txid, asset, quantity, divisible }) {
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const row = await chain.cpTx(txid);
            return row?.confirmed ? row : null;
        });
        expect(tx?.valid).toBe(true);
        expect(tx?.transaction_type).toBe('issuance');
        const message = tx?.unpacked_data?.message_data ?? {};
        expect(message.asset).toBe(asset);
        expect(Number(message.quantity)).toBe(units(quantity));
        expect(Boolean(message.divisible)).toBe(divisible);
        return;
    }
    const rows = await chain.poll(async () => {
        const found = await protocolRows(protocol, 'get_issuances', txid);
        return found.length ? found : null;
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('valid');
    expect(rows[0].asset).toBe(asset);
    expect(Number(rows[0].quantity)).toBe(units(quantity));
    expect(Boolean(rows[0].divisible)).toBe(divisible);
}

export async function expectBroadcast({ protocol, txid, source, text, value, feeFraction, timestamp }) {
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const row = await chain.cpTx(txid);
            return row?.confirmed ? row : null;
        });
        expect(tx?.valid).toBe(true);
        expect(tx?.transaction_type).toBe('broadcast');
        const message = tx?.unpacked_data?.message_data ?? {};
        expect(message.text).toBe(text);
        expect(Number(message.value)).toBe(value);
        expect(Number(message.fee_fraction_int)).toBe(Math.round(feeFraction * 1e8));
        expect(Number(message.timestamp)).toBe(timestamp);
        expect(tx.source).toBe(source);
        return;
    }
    const rows = await chain.poll(async () => {
        const found = await protocolRows(protocol, 'get_broadcasts', txid);
        return found.length ? found : null;
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'valid', source: chain.dogepartyAlias(source), text });
    expect(Number(rows[0].value)).toBe(value);
    expect(Number(rows[0].fee_fraction_int)).toBe(Math.round(feeFraction * 1e8));
    expect(Number(rows[0].timestamp)).toBe(timestamp);
}

export async function expectDividend({
    protocol, txid, source, asset, dividendAsset, amount, recipient, recipientUnits, before,
}) {
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const row = await chain.cpTx(txid);
            return row?.confirmed ? row : null;
        });
        expect(tx?.valid).toBe(true);
        expect(tx?.transaction_type).toBe('dividend');
        const message = tx?.unpacked_data?.message_data ?? {};
        expect(message.asset).toBe(asset);
        expect(message.dividend_asset).toBe(dividendAsset);
        expect(Number(message.quantity_per_unit)).toBe(units(amount));
        expect(tx.source).toBe(source);
        expect(await chain.cpBalance(recipient, dividendAsset)).toBe(before + units(Number(amount) * recipientUnits));
        return;
    }
    const rows = await chain.poll(async () => {
        const found = await protocolRows(protocol, 'get_dividends', txid);
        return found.length ? found : null;
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
        status: 'valid',
        source: chain.dogepartyAlias(source),
        asset,
        dividend_asset: dividendAsset,
    });
    expect(Number(rows[0].quantity_per_unit)).toBe(units(amount));
    expect(await chain.xdpBalance(recipient, dividendAsset)).toBe(before + units(Number(amount) * recipientUnits));
}

function mpmaLegs(message) {
    if (Array.isArray(message)) return message;
    const assets = message.assets ?? message.asset;
    const destinations = message.destinations ?? message.destination;
    const quantities = message.quantities ?? message.quantity;
    const memos = message.memos ?? message.memo ?? [];
    if (!Array.isArray(assets)) return [];
    return assets.map((asset, index) => ({
        asset,
        destination: destinations[index],
        quantity: quantities[index],
        memo: Array.isArray(memos) ? memos[index] : memos,
    }));
}

export async function expectMultiSend({ protocol, txid, source, asset, legs, before }) {
    let rows;
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const row = await chain.cpTx(txid);
            return row?.confirmed ? row : null;
        });
        expect(tx?.valid).toBe(true);
        expect(tx?.transaction_type).toBe('mpma');
        expect(tx?.source).toBe(source);
        const events = await counterpartyEvents(txid);
        const eventLegs = events.map((event) => event?.params ?? event)
            .filter((row) => row?.asset && row?.destination && row?.quantity != null);
        rows = eventLegs.length === legs.length
            ? eventLegs
            : mpmaLegs(tx?.unpacked_data?.message_data ?? {});
    } else {
        rows = await chain.poll(async () => {
            const found = await protocolRows(protocol, 'get_sends', txid);
            return found.length === legs.length ? found : null;
        });
        expect(rows.every((row) => row.source === chain.dogepartyAlias(source))).toBe(true);
    }
    const normalized = rows.map((row) => ({
        asset: row.asset,
        destination: row.destination ?? row.address,
        quantity: Number(row.quantity),
        memo: plainMemo(row.memo),
        ...(row.status ? { status: row.status } : {}),
    }));
    const expected = legs.map((leg) => ({
        asset,
        destination: protocol === 'dogeparty' ? chain.dogepartyAlias(leg.to) : leg.to,
        quantity: units(leg.amount),
        memo: leg.memo,
        // Dogeparty rows and Counterparty send events both carry a status, which must be valid.
        ...(protocol === 'dogeparty' || rows.every((row) => row.status) ? { status: 'valid' } : {}),
    }));
    // Protocol APIs list the legs of one transaction in no fixed order, so compare by destination.
    const byDestination = (x, y) => String(x.destination).localeCompare(String(y.destination));
    expect([...normalized].sort(byDestination)).toEqual([...expected].sort(byDestination));
    for (let index = 0; index < legs.length; index += 1) {
        const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
        expect(await read(legs[index].to, asset)).toBe(before[index] + units(legs[index].amount));
    }
    const mined = protocol === 'counterparty' ? await chain.btcTx(txid) : await chain.dogeTx(txid);
    expect(mined?.confirmations).toBeGreaterThanOrEqual(1);
}

export async function expectSweep({ protocol, txid, source, destination, flags, memo, asset, sourceBefore, destinationBefore }) {
    if (protocol === 'counterparty') {
        const tx = await chain.poll(async () => {
            const row = await chain.cpTx(txid);
            return row?.confirmed ? row : null;
        });
        expect(tx?.valid).toBe(true);
        expect(tx?.transaction_type).toBe('sweep');
        const message = tx?.unpacked_data?.message_data ?? {};
        expect(message.destination).toBe(destination);
        expect(Number(message.flags)).toBe(flags);
        expect(plainMemo(message.memo)).toBe(memo);
        expect(tx.source).toBe(source);
        expect(await chain.cpBalance(source, asset)).toBe(0);
        expect(await chain.cpBalance(destination, asset)).toBe(destinationBefore + sourceBefore);
        return;
    }
    const rows = await chain.poll(async () => {
        const found = await protocolRows(protocol, 'get_sweeps', txid);
        return found.length ? found : null;
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
        status: 'valid',
        source: chain.dogepartyAlias(source),
        destination: chain.dogepartyAlias(destination),
    });
    expect(plainMemo(rows[0].memo)).toBe(memo);
    expect(Number(rows[0].flags)).toBe(flags);
    expect(await chain.xdpBalance(source, asset)).toBe(0);
    expect(await chain.xdpBalance(destination, asset)).toBe(destinationBefore + sourceBefore);
}
