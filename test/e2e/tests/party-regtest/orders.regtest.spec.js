// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Orders on Counterparty and Dogeparty regtest. All successful writes go through
// PartyWallet's UI. The assertions then read the protocol APIs directly.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, ui, chain } from '../../party-regtest/fixture.js';
import { FUNDED_BTC, FUNDED_DOGE } from '../../party-regtest/venue.js';

test.describe.configure({ mode: 'serial' });

// Submit through the UI and log one line per broadcast (test title, chain, txid) for the report.
const TXID_LOG = path.join(process.env.PW_REGTEST_SCRATCH || path.join(os.tmpdir(), 'party-regtest'), 'txids.jsonl');
async function submitLogged(party, button, coin) {
    const sent = await party.submitAndApprove(button, coin);
    const chainName = coin === 'bitcoin' ? 'counterparty' : 'dogeparty';
    fs.appendFileSync(TXID_LOG, `${JSON.stringify({ test: test.info().title, button, chain: chainName, txid: sent.txid })}\n`);
    return sent;
}

const CASES = {
    counterparty: {
        coin: 'bitcoin', native: 'BTC', token: 'XCP', tokenAmount: '0.1', coinAmount: '0.001', payAmount: '0.001', matchToken: '0.1',
        marketPrice: '0.001', marketAmount: '0.1', alias: (value) => value,
    },
    dogeparty: {
        coin: 'dogecoin', native: 'DOGE', token: 'XDP', tokenAmount: '0.1', coinAmount: '1', payAmount: '1', matchToken: '0.1',
        marketPrice: '10', marketAmount: '0.1', alias: chain.dogepartyAlias,
    },
};

const state = {
    counterparty: { open: [], secondary: null, pending: [], asset: null },
    dogeparty: { open: [], secondary: null, pending: [], asset: null },
};

const units = (amount) => Math.round(Number(amount) * 1e8);

function rowsOf(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.data)) return value.data;
    return value && typeof value === 'object' ? [value] : [];
}

function matchId(row) {
    const direct = row?.order_match_id ?? row?.match_id ?? row?.id;
    if (typeof direct === 'string' && /^[0-9a-f]{64}_[0-9a-f]{64}$/i.test(direct)) return direct;
    return row?.tx0_hash && row?.tx1_hash ? `${row.tx0_hash}_${row.tx1_hash}` : null;
}

async function leaveResult(page) {
    const done = page.getByRole('main').getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
}

async function openCreateOrder(page, p, address) {
    await leaveResult(page);
    await ui.openMenuItem(page, 'Create order');
    await ui.chooseNetwork(page, p.coin);
    await ui.chooseFrom(page, address);
}

async function fillOrder(page, p, { giveAsset, giveAmount, getAsset, getAmount, autoPay = null }) {
    await ui.chooseAsset(page, { coin: p.coin, asset: giveAsset, label: /^Give asset: / });
    await ui.chooseAsset(page, { coin: p.coin, asset: getAsset, label: /^Get asset: / });
    await page.getByRole('textbox', { name: /^Give amount/ }).fill(giveAmount);
    await page.getByRole('textbox', { name: /^Get amount/ }).fill(getAmount);
    if (autoPay !== null) {
        const terms = page.getByRole('button', { name: /^Order Terms/ });
        if (await terms.getAttribute('aria-expanded') !== 'true') await terms.click();
        const toggle = page.getByRole('switch', { name: 'Auto pay', exact: true });
        await expect(toggle).toBeVisible();
        if (await toggle.isChecked() !== autoPay) await toggle.click();
    }
}

async function protocolBalance(key, address, asset) {
    return key === 'counterparty'
        ? chain.cpBalance(address, asset)
        : chain.xdpBalance(address, asset);
}

async function readOrder(key, txid) {
    if (key === 'counterparty') {
        return chain.poll(async () => rowsOf(await chain.cp(`/v2/orders/${txid}?verbose=true`))[0] ?? null);
    }
    return chain.poll(async () => {
        const found = await chain.xdp('get_orders', {
            filters: [{ field: 'tx_hash', op: '==', value: txid }],
        });
        return rowsOf(found)[0] ?? null;
    });
}

async function expectOrderOnChain({
    key, txid, source, giveAsset, giveAmount, getAsset, getAmount, status = 'open', expiration = 8064,
}) {
    const expected = {
        source: CASES[key].alias(source),
        give_asset: giveAsset,
        give_quantity: units(giveAmount),
        get_asset: getAsset,
        get_quantity: units(getAmount),
    };
    const row = await readOrder(key, txid);
    expect(row, `${key} order ${txid}`).toBeTruthy();
    expect({
        source: row.source,
        give_asset: row.give_asset,
        give_quantity: Number(row.give_quantity),
        get_asset: row.get_asset,
        get_quantity: Number(row.get_quantity),
    }).toEqual(expected);
    expect(Number(row.expiration)).toBe(expiration);
    if (status !== null) expect(String(row.status ?? row.current_status)).toBe(status);
    if (key === 'counterparty') {
        const tx = await chain.cpTx(txid);
        const message = tx?.unpacked_data?.message_data ?? {};
        expect(tx?.transaction_type).toBe('order');
        expect({
            give_asset: message.give_asset,
            give_quantity: Number(message.give_quantity),
            get_asset: message.get_asset,
            get_quantity: Number(message.get_quantity),
            expiration: Number(message.expiration),
        }).toEqual({
            give_asset: expected.give_asset,
            give_quantity: expected.give_quantity,
            get_asset: expected.get_asset,
            get_quantity: expected.get_quantity,
            expiration,
        });
    }
    return row;
}

async function placeCreateOrder(party, key, values) {
    const p = await party.useChain(key);
    const cfg = CASES[key];
    const source = values.source ?? p.address;
    const before = values.giveAsset === cfg.token
        ? await protocolBalance(key, source, cfg.token)
        : null;
    await openCreateOrder(party.page, cfg, source);
    await fillOrder(party.page, cfg, values);
    const sent = await submitLogged(party, 'Place Order', cfg.coin);
    expect(sent.confirmText).toContain(values.giveAsset);
    expect(sent.confirmText).toContain(values.giveAmount);
    expect(sent.confirmText).toContain(source);
    await p.mineAndSync();
    const row = await expectOrderOnChain({ key, txid: sent.txid, source, ...values });
    if (before !== null) {
        expect(await protocolBalance(key, source, cfg.token)).toBe(before - units(values.giveAmount));
    }
    const placed = { ...sent, row, source, ...values };
    state[key].open.push(placed);
    return placed;
}

async function setZeroCustomFee(page) {
    const fees = page.getByRole('button', { name: /^Speed and Fees/ }).first();
    if (await fees.getAttribute('aria-expanded') !== 'true') await fees.click();
    // The form opens on a valid preset: no custom-fee alert shows until the test picks Custom and enters 0.
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'Custom fee rate' })).toHaveCount(0);
    // The speed preset buttons expose no accessible name, so the label text is the only handle.
    await page.getByRole('main').getByText('Custom', { exact: true }).click();
    const rate = page.getByRole('textbox', { name: /^Network fee amount/ });
    await rate.fill('0');
    return rate;
}

async function openOwnedOrder(page, placed) {
    await leaveResult(page);
    await ui.openMenuItem(page, 'My orders');
    const tokenGiven = placed.giveAsset === CASES.counterparty.token || placed.giveAsset === CASES.dogeparty.token;
    const tokenAmount = tokenGiven ? placed.giveAmount : placed.getAmount;
    const token = tokenGiven ? placed.giveAsset : placed.getAsset;
    const amountPattern = tokenAmount.includes('.')
        ? `${tokenAmount.replace('.', '\\.')}0*`
        : `${tokenAmount}(?:\\.0*)?`;
    const title = new RegExp(`^${tokenGiven ? 'Sell' : 'Buy'} ${amountPattern} ${token}`);
    await expect(page.getByRole('main').getByRole('button', { name: title }).first()).toBeVisible({ timeout: 60_000 });
    await page.getByRole('main').getByRole('button', { name: title }).first().click();
}

async function cancelRefusal(party, key) {
    const placed = state[key].open.at(-1);
    await openOwnedOrder(party.page, placed);
    await party.page.getByRole('button', { name: /^Cancel order/ }).click();
    const rate = await setZeroCustomFee(party.page);
    await expect(rate).toHaveValue('0');
    await party.page.getByRole('main').getByRole('button', { name: 'Cancel Order', exact: true }).last().click();
    await expect(party.page.getByRole('main').getByRole('alert').filter({ hasText: 'Custom fee rate must be greater than zero.' })).toBeVisible();
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
}

async function cancelSuccess(party, key) {
    const cfg = CASES[key];
    const placed = state[key].open.at(-1);
    const before = await protocolBalance(key, placed.source, cfg.token);
    await openOwnedOrder(party.page, placed);
    await party.page.getByRole('button', { name: /^Cancel order/ }).click();
    const sent = await submitLogged(party, 'Cancel Order', cfg.coin);
    expect(sent.confirmText).toContain(placed.giveAsset);
    await party.protocols[key].mineAndSync();
    const row = await readOrder(key, placed.txid);
    expect(String(row?.status ?? row?.current_status)).not.toBe('open');
    expect(await protocolBalance(key, placed.source, cfg.token)).toBe(before + units(placed.giveAmount));
}

async function openMarketFromOrder(party, key) {
    const cfg = CASES[key];
    const seed = await placeCreateOrder(party, key, {
        giveAsset: cfg.token, giveAmount: cfg.tokenAmount,
        getAsset: cfg.native, getAmount: cfg.coinAmount,
    });
    await openOwnedOrder(party.page, seed);
    await party.page.getByRole('button', { name: new RegExp(`^Open the ${cfg.token} / ${cfg.native} market`) }).click();
    await party.page.getByRole('button', { name: 'Sell', exact: true }).last().click();
    await expect(party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true })).toBeVisible();
    // The market entry point opens the trade form in Limit mode by design (fork commit 7d85a5b0c).
    await expect(party.page.getByRole('main').getByText('Limit', { exact: true }).first()).toBeVisible();
    await expect(party.page.getByRole('textbox', { name: /^Price/ })).toBeVisible();
    return seed;
}

async function marketRefusal(party, key) {
    await openMarketFromOrder(party, key);
    const page = party.page;
    await page.getByRole('textbox', { name: /^Price/ }).fill('');
    await page.getByRole('textbox', { name: /^Amount/ }).fill('');
    await page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Price and size are required.');
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
    await page.getByRole('textbox', { name: /^Price/ }).fill(CASES[key].marketPrice);
    await page.getByRole('textbox', { name: /^Amount/ }).fill('999999');
    await page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(new RegExp(`Give amount exceeds your available ${CASES[key].token} balance`));
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
}

async function marketSuccess(party, key) {
    const cfg = CASES[key];
    const p = party.protocols[key];
    await openMarketFromOrder(party, key);
    const before = await protocolBalance(key, p.address, cfg.token);
    await party.page.getByRole('textbox', { name: /^Price/ }).fill(cfg.marketPrice);
    await party.page.getByRole('textbox', { name: /^Amount/ }).fill(cfg.marketAmount);
    const sent = await submitLogged(party, 'Place Order', cfg.coin);
    expect(sent.confirmText).toContain(cfg.token);
    await p.mineAndSync();
    const giveAmount = cfg.marketAmount;
    const getAmount = String(Number(cfg.marketAmount) * Number(cfg.marketPrice));
    await expectOrderOnChain({
        key, txid: sent.txid, source: p.address,
        giveAsset: cfg.token, giveAmount, getAsset: cfg.native, getAmount,
        expiration: key === 'counterparty' ? 1008 : 10080,
    });
    expect(await protocolBalance(key, p.address, cfg.token)).toBe(before - units(giveAmount));
}

async function ensureSecondary(party, key) {
    if (state[key].secondary) return state[key].secondary;
    const cfg = CASES[key];
    const other = chain.freshKey();
    if (key === 'counterparty') await chain.fundBitcoinSide(other.btcAddress, { xcp: 2 });
    else await chain.fundDogecoinSide(other.dogeAddress, { xdp: 2 });
    const address = key === 'counterparty' ? other.btcAddress : other.dogeAddress;
    await ui.importKey(party.page, {
        coin: cfg.coin,
        wif: other.btcWif,
        ...(key === 'counterparty' ? { addressType: 'P2WPKH' } : {}),
    });
    state[key].secondary = { key: other, address };
    return state[key].secondary;
}

async function readMatches(key, status) {
    if (key === 'counterparty') return rowsOf(await chain.cp(`/v2/order_matches?status=${status}&limit=1000&verbose=true`));
    return rowsOf(await chain.xdp('get_order_matches', {
        filters: [{ field: 'status', op: '==', value: status }],
    }));
}

// Issue a fresh asset for this run (setup, like funding) and hand units to each holder, so
// the pair test trades on a book no other order can rest on.
async function issueFreshAsset(key, holders) {
    const name = chain.randomAssetName('PW');
    const units100 = units(100);
    if (key === 'counterparty') {
        const sendComposed = async (composed) => {
            const signed = await chain.btc('signrawtransactionwithwallet', [composed.rawtransaction]);
            expect(signed.complete, 'composed transaction signs').toBe(true);
            await chain.btc('sendrawtransaction', [signed.hex]);
            await chain.mineBtcAndSync();
        };
        await sendComposed(await chain.cp(`/v2/addresses/${FUNDED_BTC}/compose/issuance?asset=${name}`
            + `&quantity=${units100}&divisible=true&sat_per_vbyte=2&validate=true`));
        for (const [address, qty] of holders) {
            await sendComposed(await chain.cp(`/v2/addresses/${FUNDED_BTC}/compose/send?destination=${address}`
                + `&asset=${name}&quantity=${units(qty)}&sat_per_vbyte=2&validate=true`));
            expect(await chain.cpBalance(address, name)).toBeGreaterThanOrEqual(units(qty));
        }
    } else {
        // Recompose when the shared funded wallet cannot sign yet (another run's UTXOs still unconfirmed).
        const sendRaw = async (compose) => {
            let signed;
            for (let i = 1; i <= 5; i += 1) {
                signed = await chain.doge('signrawtransaction', [await compose()]);
                if (signed.complete) break;
                await chain.mineDogeAndSync();
            }
            expect(signed.complete, 'composed transaction signs').toBe(true);
            await chain.doge('sendrawtransaction', [signed.hex]);
            await chain.mineDogeAndSync();
        };
        await sendRaw(() => chain.xdp('create_issuance', {
            source: chain.dogepartyAlias(FUNDED_DOGE), asset: name, quantity: units100, divisible: true,
            allow_unconfirmed_inputs: true,
        }));
        for (const [address, qty] of holders) {
            await sendRaw(() => chain.xdp('create_send', {
                source: chain.dogepartyAlias(FUNDED_DOGE), destination: chain.dogepartyAlias(address),
                asset: name, quantity: units(qty), allow_unconfirmed_inputs: true,
            }));
            expect(await chain.xdpBalance(address, name)).toBeGreaterThanOrEqual(units(qty));
        }
    }
    return name;
}

async function createPendingMatch(party, key) {
    const cfg = CASES[key];
    const primary = party.protocols[key].address;
    const secondary = await ensureSecondary(party, key);
    if (!state[key].asset) state[key].asset = await issueFreshAsset(key, [[secondary.address, 2], [primary, 1]]);
    const asset = state[key].asset;
    const sell = await placeCreateOrder(party, key, {
        source: secondary.address,
        giveAsset: asset, giveAmount: cfg.matchToken,
        getAsset: cfg.native, getAmount: cfg.payAmount,
        status: null,
    });
    const buy = await placeCreateOrder(party, key, {
        source: primary,
        giveAsset: cfg.native, giveAmount: cfg.coinAmount,
        getAsset: asset, getAmount: cfg.matchToken,
        autoPay: false,
        status: null,
    });
    const found = await chain.poll(async () => {
        const rows = await readMatches(key, 'pending');
        return rows.find((row) => [row.tx0_hash, row.tx1_hash].includes(sell.txid)
            && [row.tx0_hash, row.tx1_hash].includes(buy.txid)) ?? null;
    });
    expect(found, `${key} pending native payment match`).toBeTruthy();
    expect([found.forward_asset, found.backward_asset]).toEqual(expect.arrayContaining([cfg.native, asset]));
    expect([Number(found.forward_quantity), Number(found.backward_quantity)])
        .toEqual(expect.arrayContaining([units(cfg.payAmount), units(cfg.matchToken)]));
    const payer = found.forward_asset === cfg.native ? found.tx0_address : found.tx1_address;
    expect(payer).toBe(cfg.alias(primary));
    const result = { row: found, id: matchId(found), sell, buy };
    state[key].pending.push(result);
    return result;
}

async function openPendingCoinpay(party, key, viaObligations, reuse = false) {
    const cfg = CASES[key];
    const match = reuse && state[key].pending.length
        ? state[key].pending[0]
        : await createPendingMatch(party, key);
    await leaveResult(party.page);
    await ui.openMenuItem(party.page, viaObligations ? 'Payments due' : 'Pay an order');
    if (viaObligations) {
        const pay = party.page.getByRole('main').getByRole('button', { name: new RegExp(`Pay ${cfg.payAmount} ${cfg.native}`) });
        await expect(pay).toBeVisible({ timeout: 60_000 });
        await pay.click();
    }
    await expect(party.page.getByRole('main').getByRole('button', { name: 'Pay Order', exact: true })).toBeVisible({ timeout: 60_000 });
    return match;
}

async function coinpayRefusal(party, key) {
    await openPendingCoinpay(party, key, false);
    const rate = await setZeroCustomFee(party.page);
    await expect(rate).toHaveValue('0');
    await party.page.getByRole('main').getByRole('button', { name: 'Pay Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('alert').filter({ hasText: 'Custom fee rate must be greater than zero.' })).toBeVisible();
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
}

async function payPending(party, key, viaObligations) {
    const cfg = CASES[key];
    const match = await openPendingCoinpay(party, key, viaObligations, true);
    // A Custom fee of 0 is not restored on reopen (PW-068); the form opens on Normal, and this click only makes that explicit.
    const normal = party.page.getByRole('main').getByText('Normal', { exact: true }).first();
    if (await normal.isVisible()) await normal.click();
    // Pay Order opens a Review Payment page; its Pay button opens the confirm screen.
    await party.page.getByRole('main').getByRole('button', { name: 'Pay Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('button', { name: 'Pay', exact: true })).toBeVisible();
    const sent = await submitLogged(party, 'Pay', cfg.coin);
    expect(sent.confirmText).toContain(cfg.payAmount);
    expect(sent.confirmText).toContain(cfg.native);
    await party.protocols[key].mineAndSync();
    const completed = await chain.poll(async () => {
        const rows = await readMatches(key, 'completed');
        return rows.find((row) => matchId(row) === match.id) ?? null;
    });
    expect(completed, `${key} completed match ${match.id}`).toBeTruthy();
    expect(String(completed.status)).toBe('completed');
    const nativeTx = key === 'counterparty' ? await chain.btcTx(sent.txid) : await chain.dogeTx(sent.txid);
    expect(nativeTx?.confirmations).toBeGreaterThanOrEqual(1);
    state[key].pending = state[key].pending.filter((candidate) => candidate.id !== match.id);
    return completed;
}

async function obligationsRefusal(party, key) {
    await createPendingMatch(party, key);
    await leaveResult(party.page);
    await ui.openMenuItem(party.page, 'Payments due');
    await expect(party.page.getByRole('list', { name: 'Payments due' })).toBeVisible({ timeout: 60_000 });
    await party.page.getByRole('button', { name: 'Filter payments due', exact: true }).click();
    const search = party.page.getByRole('searchbox', { name: 'Search payments due', exact: true })
        .or(party.page.getByRole('textbox', { name: 'Search payments due', exact: true }));
    await search.fill(chain.randomAssetName('PW'));
    await expect(party.page.getByText('No matching payments', { exact: true })).toBeVisible();
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
    await search.fill('');
    await expect(party.page.getByRole('list', { name: 'Payments due' })).toBeVisible();
}

test('create-order counterparty: refuses missing and over-balance order fields', async ({ party }) => {
    const cfg = CASES.counterparty;
    await openCreateOrder(party.page, cfg, (await party.useChain('counterparty')).address);
    await ui.chooseAsset(party.page, { coin: cfg.coin, asset: cfg.token, label: /^Give asset: / });
    await party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('alert')).toContainText('Enter a positive amount to give.');
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
    await party.page.getByRole('textbox', { name: /^Give amount/ }).fill(cfg.tokenAmount);
    await party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('alert')).toContainText('Enter a positive amount of BTC to get.');
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
    await fillOrder(party.page, cfg, { giveAsset: cfg.token, giveAmount: '999999', getAsset: cfg.native, getAmount: cfg.coinAmount });
    // PW-FIX-ORDER-STALE-ALERT: the earlier "positive amount to get" banner stays after the get amount is filled.
    await expect(party.page.getByRole('main').getByRole('alert').filter({ hasText: /positive amount of \w+ to get/ })).toHaveCount(0);
    // Over balance shows a field error and keeps Place Order disabled, with no compose request.
    await expect(party.page.getByRole('main').getByText('Give amount exceeds the available balance.', { exact: true }).first()).toBeVisible();
    await expect(party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true })).toBeDisabled();
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
});

test('create-order counterparty: places an order and the API shows every term', async ({ party }) => {
    const cfg = CASES.counterparty;
    await placeCreateOrder(party, 'counterparty', {
        giveAsset: cfg.token, giveAmount: cfg.tokenAmount, getAsset: cfg.native, getAmount: cfg.coinAmount,
    });
});

test('create-order dogeparty: refuses missing and over-balance order fields', async ({ party }) => {
    const cfg = CASES.dogeparty;
    await openCreateOrder(party.page, cfg, (await party.useChain('dogeparty')).address);
    await ui.chooseAsset(party.page, { coin: cfg.coin, asset: cfg.token, label: /^Give asset: / });
    await party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('alert')).toContainText('Enter a positive amount to give.');
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
    await party.page.getByRole('textbox', { name: /^Give amount/ }).fill(cfg.tokenAmount);
    await party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(party.page.getByRole('main').getByRole('alert')).toContainText('Enter a positive amount of DOGE to get.');
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
    await fillOrder(party.page, cfg, { giveAsset: cfg.token, giveAmount: '999999', getAsset: cfg.native, getAmount: cfg.coinAmount });
    // PW-FIX-ORDER-STALE-ALERT: the earlier "positive amount to get" banner stays after the get amount is filled.
    await expect(party.page.getByRole('main').getByRole('alert').filter({ hasText: /positive amount of \w+ to get/ })).toHaveCount(0);
    // Over balance shows a field error and keeps Place Order disabled, with no compose request.
    await expect(party.page.getByRole('main').getByText('Give amount exceeds the available balance.', { exact: true }).first()).toBeVisible();
    await expect(party.page.getByRole('main').getByRole('button', { name: 'Place Order', exact: true })).toBeDisabled();
    await expect(party.page.getByTestId('confirm-modal')).toHaveCount(0);
});

test('create-order dogeparty: places an order and the API shows every term', async ({ party }) => {
    const cfg = CASES.dogeparty;
    await placeCreateOrder(party, 'dogeparty', {
        giveAsset: cfg.token, giveAmount: cfg.tokenAmount, getAsset: cfg.native, getAmount: cfg.coinAmount,
    });
});

test('cancel-order counterparty: refuses an invalid required fee', async ({ party }) => cancelRefusal(party, 'counterparty'));
test('cancel-order counterparty: cancels the owned order and the API closes it', async ({ party }) => cancelSuccess(party, 'counterparty'));
test('cancel-order dogeparty: refuses an invalid required fee', async ({ party }) => cancelRefusal(party, 'dogeparty'));
test('cancel-order dogeparty: cancels the owned order and the API closes it', async ({ party }) => cancelSuccess(party, 'dogeparty'));

test('market-trade counterparty: refuses missing and over-balance trade fields', async ({ party }) => marketRefusal(party, 'counterparty'));
test('market-trade counterparty: places a limit sell and the API shows its price and size', async ({ party }) => marketSuccess(party, 'counterparty'));
test('market-trade dogeparty: refuses missing and over-balance trade fields', async ({ party }) => marketRefusal(party, 'dogeparty'));
test('market-trade dogeparty: places a limit sell and the API shows its price and size', async ({ party }) => marketSuccess(party, 'dogeparty'));

test('coinpay counterparty: refuses an invalid required fee without opening confirm', async ({ party }) => coinpayRefusal(party, 'counterparty'));
test('coinpay counterparty: pays a matched order and the API reports it completed', async ({ party }) => payPending(party, 'counterparty', false));
test('coinpay dogeparty: refuses an invalid required fee without opening confirm', async ({ party }) => coinpayRefusal(party, 'dogeparty'));
test('coinpay dogeparty: pays a matched order and the API reports it completed', async ({ party }) => payPending(party, 'dogeparty', false));

test('obligations counterparty: refuses a nonmatching payment search without opening confirm', async ({ party }) => obligationsRefusal(party, 'counterparty'));
test('obligations counterparty: shows the match and pays it from Payments due', async ({ party }) => payPending(party, 'counterparty', true));
test('obligations dogeparty: refuses a nonmatching payment search without opening confirm', async ({ party }) => obligationsRefusal(party, 'dogeparty'));
test('obligations dogeparty: shows the match and pays it from Payments due', async ({ party }) => payPending(party, 'dogeparty', true));

test('create-order counterparty: drops the positive-amount banner once the get amount is filled', async ({ party }) => {
    const cfg = CASES.counterparty;
    const main = party.page.getByRole('main');
    await openCreateOrder(party.page, cfg, (await party.useChain('counterparty')).address);
    await ui.chooseAsset(party.page, { coin: cfg.coin, asset: cfg.token, label: /^Give asset: / });
    await main.getByRole('button', { name: 'Place Order', exact: true }).click();
    await expect(main.getByRole('alert')).toContainText('Enter a positive amount to give.');
    await party.page.getByRole('textbox', { name: /^Give amount/ }).fill(cfg.tokenAmount);
    await main.getByRole('button', { name: 'Place Order', exact: true }).click();
    const banner = main.getByRole('alert').filter({ hasText: 'Enter a positive amount of BTC to get.' });
    await expect(banner).toBeVisible();
    await ui.chooseAsset(party.page, { coin: cfg.coin, asset: cfg.native, label: /^Get asset: / });
    await party.page.getByRole('textbox', { name: /^Get amount/ }).fill(cfg.coinAmount);
    await party.page.getByRole('textbox', { name: /^Give amount/ }).fill('999999');
    await expect(party.page.getByRole('textbox', { name: /^Get amount/ })).toHaveValue(/^0\.0010*$/);
    await expect(banner).toHaveCount(0);
});
