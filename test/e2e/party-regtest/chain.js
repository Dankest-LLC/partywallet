// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Node-side chain access for the regtest form suite: RPC, mining, funding, keys and reads.
//
// Assertions read the nodes and protocol APIs directly, never the wallet's own screens.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { secp256k1 } from '@noble/curves/secp256k1';
import { bech32, createBase58check } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';
import { ripemd160 } from '@noble/hashes/ripemd160';
import {
    PORTS, RPC_USER, RPC_PASSWORD, BTC_WALLET, FUNDED_BTC, FUNDED_DOGE, DOGE_BURN,
} from './venue.js';
import { createXdpRetry } from './xdpRetry.js';

const b58 = createBase58check(sha256);
const AUTH = `Basic ${Buffer.from(`${RPC_USER}:${RPC_PASSWORD}`).toString('base64')}`;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Serialize every Dogeparty call in this process (its server has crashed on "database is locked").
let xdpQueue = Promise.resolve();

async function post(url, body) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: AUTH },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch {
        const error = new Error(`${body.method}: HTTP ${res.status} ${text.slice(0, 300)}`);
        error.status = res.status;
        throw error;
    }
    if (!res.ok) {
        const detail = json.error ? ` ${JSON.stringify(json.error).slice(0, 500)}` : '';
        const error = new Error(`${body.method}: HTTP ${res.status}${detail}`);
        error.status = res.status;
        throw error;
    }
    if (json.error) throw new Error(`${body.method}: ${JSON.stringify(json.error).slice(0, 500)}`);
    return json.result;
}

const xdpRetry = createXdpRetry({
    post: (method, params) => post(`http://127.0.0.1:${PORTS.xdpRpc}/rpc/`, {
        jsonrpc: '2.0', id: 0, method, params,
    }),
    sleep,
    now: Date.now,
    log: console.log,
});

function queueXdp(task) {
    const run = xdpQueue.then(task);
    xdpQueue = run.catch(() => {});
    return run;
}

/** Bitcoin Core RPC on the venue's funded wallet. */
export const btc = (method, params = []) => post(`http://127.0.0.1:${PORTS.btcRpc}/wallet/${BTC_WALLET}`, { jsonrpc: '1.0', id: 'pw', method, params });
/** Load the venue's funded Bitcoin wallet when the node restarted without it. */
export async function ensureBtcWallet() {
    const node = (method, params = []) => post(`http://127.0.0.1:${PORTS.btcRpc}/`, { jsonrpc: '1.0', id: 'pw', method, params });
    const loaded = await node('listwallets');
    if (loaded.includes(BTC_WALLET)) return 'loaded';
    await node('loadwallet', [BTC_WALLET]);
    return 'loaded now';
}
/** Dogecoin Core RPC. */
export const doge = (method, params = []) => post(`http://127.0.0.1:${PORTS.dogeRpc}/`, { jsonrpc: '1.0', id: 'pw', method, params });
/** Dogeparty JSON-RPC, one call at a time. */
export function xdp(method, params = {}) {
    return queueXdp(() => xdpRetry.call(method, params));
}
/** Wait for Dogeparty to answer one health read, one call at a time. */
export function waitDogepartyHealthy(timeoutMs = 180_000) {
    return queueXdp(() => xdpRetry.waitHealthy('get_running_info', timeoutMs));
}
/** Counterparty v2 REST GET; returns `result`. */
export async function cp(pathname) {
    const res = await fetch(`http://127.0.0.1:${PORTS.cpApi}${pathname}`, { signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`${pathname}: HTTP ${res.status} ${text.slice(0, 300)}`); }
    if (!res.ok || json.error) throw new Error(`${pathname}: ${res.status} ${JSON.stringify(json).slice(0, 400)}`);
    return json.result;
}

/** Dogeparty's alias form of a Dogecoin regtest address (version 0x6f becomes 0x71). */
export function dogepartyAlias(address) {
    const raw = b58.decode(address);
    return raw[0] === 0x6f ? b58.encode(Uint8Array.from([0x71, ...raw.slice(1)])) : address;
}
/** Dogecoin Core's form of an address (version 0x71 becomes 0x6f). */
export function dogeCoreForm(address) {
    const raw = b58.decode(address);
    return raw[0] === 0x71 ? b58.encode(Uint8Array.from([0x6f, ...raw.slice(1)])) : address;
}

/**
 * Make one fresh secp256k1 key with its regtest addresses.
 * The WIFs stay in memory and are never logged.
 */
export function freshKey() {
    let priv;
    do { priv = crypto.randomBytes(32); } while (!secp256k1.utils.isValidPrivateKey(priv));
    const h160 = ripemd160(sha256(secp256k1.getPublicKey(priv, true)));
    const wif = (version) => b58.encode(Uint8Array.from([version, ...priv, 1]));
    const key = {
        btcAddress: bech32.encode('bcrt', [0, ...bech32.toWords(h160)]),
        dogeAddress: b58.encode(Uint8Array.from([0x6f, ...h160])),
        dogeAlias: b58.encode(Uint8Array.from([0x71, ...h160])),
    };
    // Non-enumerable so a JSON dump or a reporter attachment of the key leaves the secrets out.
    Object.defineProperty(key, 'btcWif', { value: wif(0xef), enumerable: false });
    Object.defineProperty(key, 'dogeWif', { value: wif(0xf1), enumerable: false });
    return key;
}

/** A fresh address pair nobody holds, for recipients on a chain that is never clean. */
export function freshRecipient() {
    const { btcAddress, dogeAddress, dogeAlias } = freshKey();
    return { btcAddress, dogeAddress, dogeAlias };
}

/** A random 12-letter asset name, valid on both protocols (no X, so it never spells a banned brand). */
export function randomAssetName(prefix = 'PW') {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWYZ';
    let name = prefix.toUpperCase();
    while (name.length < 12) name += letters[crypto.randomInt(letters.length)];
    return name;
}

let btcMiner;
let dogeMiner;
/** Mine n Bitcoin regtest blocks to the venue wallet. */
export async function mineBtc(n = 1) {
    btcMiner ||= await btc('getnewaddress', ['pw-form-miner', 'bech32']);
    return btc('generatetoaddress', [n, btcMiner]);
}
/** Mine n Dogecoin regtest blocks to the venue wallet. */
export async function mineDoge(n = 1) {
    dogeMiner ||= await doge('getnewaddress', ['pw-form-miner']);
    return doge('generatetoaddress', [n, dogeMiner]);
}

/** Wait until Counterparty reports bitcoind's tip; returns that height. */
export async function waitCounterparty(timeoutMs = 240_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        const height = await btc('getblockcount');
        const info = await cp('/v2/');
        if (info.counterparty_height >= height) return height;
        if (Date.now() > deadline) throw new Error(`Counterparty at ${info.counterparty_height}, bitcoind at ${height}`);
        await sleep(2000);
    }
}
/** Wait until Dogeparty reports dogecoind's tip; returns that height. */
export async function waitDogeparty(timeoutMs = 240_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        const height = await doge('getblockcount');
        const info = await waitDogepartyHealthy(Math.max(0, deadline - Date.now()));
        const indexed = info?.last_block?.block_index ?? -1;
        if (indexed >= height) return height;
        if (Date.now() > deadline) throw new Error(`Dogeparty at ${indexed}, dogecoind at ${height}`);
        await sleep(2000);
    }
}
/** Mine one Bitcoin block and wait for Counterparty to index it. */
export async function mineBtcAndSync() { await mineBtc(1); return waitCounterparty(); }
/** Mine one Dogecoin block and wait for Dogeparty to index it. */
export async function mineDogeAndSync() { await mineDoge(1); return waitDogeparty(); }

/** Counterparty balance (base units) of one asset at an address, UTXO-attached rows excluded. */
export async function cpBalance(address, asset) {
    const rows = await cp(`/v2/addresses/${address}/balances?limit=1000`);
    return rows.filter((r) => r.asset === asset && !r.utxo).reduce((sum, r) => sum + Number(r.quantity), 0);
}
/** Dogeparty balance (base units) of one asset at an address. */
export async function xdpBalance(address, asset) {
    const rows = await xdp('get_balances', {
        filters: [
            { field: 'address', op: '==', value: dogepartyAlias(address) },
            { field: 'asset', op: '==', value: asset },
        ],
        filterop: 'AND',
    });
    return rows.reduce((sum, r) => sum + Number(r.quantity), 0);
}
/** Confirmed satoshis at a Bitcoin address, from bitcoind's UTXO set. */
export async function btcSats(address) {
    // Retry while another run's scan holds the shared node (bitcoind allows one scantxoutset at a time).
    for (let attempt = 0; ; attempt += 1) {
        try {
            const r = await btc('scantxoutset', ['start', [`addr(${address})`]]);
            return Math.round(r.total_amount * 1e8);
        } catch (err) {
            if (attempt >= 40 || !/scan already in progress/i.test(String(err?.message))) throw err;
            await new Promise((resolve) => setTimeout(resolve, 3000));
        }
    }
}
/** Confirmed koinu at a Dogecoin address, from Dogeparty's UTXO index. */
export async function dogeKoinu(address) {
    const rows = await xdp('get_unspent_txouts', { address: dogepartyAlias(address), unconfirmed: false });
    return rows.reduce((sum, u) => sum + Number(u.value), 0);
}

/** A Bitcoin transaction as bitcoind sees it (needs txindex); null when unknown. */
export async function btcTx(txid) {
    return btc('getrawtransaction', [txid, true]).catch(() => null);
}
/** A Dogecoin transaction as dogecoind sees it (needs txindex); null when unknown. */
export async function dogeTx(txid) {
    return doge('getrawtransaction', [txid, 1]).catch(() => null);
}
/** Counterparty's decoded record of a transaction; null when not indexed. */
export async function cpTx(txid) {
    return cp(`/v2/transactions/${txid}?verbose=true`).catch(() => null);
}
/** Dogeparty's send rows for a transaction. */
export async function xdpSends(txid) {
    return xdp('get_sends', { filters: [{ field: 'tx_hash', op: '==', value: txid }] });
}

/** Sum the outputs of a decoded raw transaction paid to an address, in base units. */
export function outputsTo(tx, addresses) {
    const wanted = new Set([addresses].flat());
    return (tx?.vout ?? [])
        .filter((o) => {
            const spk = o.scriptPubKey ?? {};
            return wanted.has(spk.address) || (spk.addresses ?? []).some((a) => wanted.has(a));
        })
        .reduce((sum, o) => sum + Math.round(Number(o.value) * 1e8), 0);
}

/** Top up the Dogecoin funded address with XDP by burning DOGE (about 0.15 XDP per DOGE). */
async function refillXdp(minimum) {
    const have = await xdpBalance(FUNDED_DOGE, 'XDP');
    if (have >= minimum) return have;
    const burnDoge = Math.max(100, Math.ceil(((minimum - have) * 4) / 1e8 / 0.15));
    const utxos = await doge('listunspent', [1, 9999999, [FUNDED_DOGE]]);
    const u = utxos.find((x) => x.spendable && x.amount > burnDoge + 2);
    if (!u) throw new Error(`the Dogecoin funded address has no spendable UTXO above ${burnDoge + 2} DOGE to burn`);
    const raw = await doge('createrawtransaction', [[{ txid: u.txid, vout: u.vout }],
        { [DOGE_BURN]: burnDoge, [FUNDED_DOGE]: Number((u.amount - burnDoge - 1).toFixed(8)) }]);
    const signed = await doge('signrawtransaction', [raw]);
    if (!signed.complete) throw new Error('the XDP refill burn did not sign');
    const burnTxid = await doge('sendrawtransaction', [signed.hex]);
    await mineDogeAndSync();
    for (let i = 0; i < 60; i += 1) {
        const q = await xdpBalance(FUNDED_DOGE, 'XDP');
        if (q > have) return q;
        await sleep(1000);
    }
    throw new Error(`XDP refill burn ${burnTxid} did not credit the funded address`);
}

/** Sign a raw Bitcoin transaction with a key the node wallet does not hold. */
async function signWithKey(rawHex, wif) {
    const decoded = await btc('decoderawtransaction', [rawHex]);
    const prevtxs = [];
    for (const vin of decoded.vin) {
        const out = await btc('gettxout', [vin.txid, vin.vout, true]);
        if (!out) throw new Error(`input ${vin.txid}:${vin.vout} is spent or unknown`);
        prevtxs.push({ txid: vin.txid, vout: vin.vout, scriptPubKey: out.scriptPubKey.hex, amount: out.value });
    }
    const signed = await btc('signrawtransactionwithkey', [rawHex, [wif], prevtxs]);
    if (!signed.complete) throw new Error('a burner transaction did not sign');
    return btc('sendrawtransaction', [signed.hex]);
}

/**
 * Top the funded Bitcoin address up with XCP when it holds less than `need` units. It burns
 * 1 BTC from a fresh key (Counterparty allows one burn per address) and sends the XCP over.
 */
export async function refillXcp(need) {
    const first = await cpBalance(FUNDED_BTC, 'XCP');
    if (first >= need) return first;
    // One refill at a time across runs on this machine; a run that waited re-reads and usually skips.
    const file = process.env.PW_REGTEST_XCP_LOCK || path.join(os.tmpdir(), 'party-regtest-xcp-refill.lease');
    return withLease(file, `xcp-refill-${process.pid}`, () => burnXcpToFunded(need),
        { label: 'XCP refill', leaseMs: 10 * 60_000, waitMs: 15 * 60_000, pollMs: 2000 });
}

async function burnXcpToFunded(need) {
    const have = await cpBalance(FUNDED_BTC, 'XCP');
    if (have >= need) return have;
    const burner = freshKey();
    await btc('sendtoaddress', [burner.btcAddress, 1.01]);
    await mineBtcAndSync();
    const burn = await cp(`/v2/addresses/${burner.btcAddress}/compose/burn?quantity=100000000&sat_per_vbyte=2&validate=true`);
    const burnTxid = await signWithKey(burn.rawtransaction, burner.btcWif);
    await mineBtcAndSync();
    const earned = await poll(() => cpBalance(burner.btcAddress, 'XCP'), { timeoutMs: 60_000 });
    if (!earned) throw new Error(`XCP burn ${burnTxid} credited nothing to ${burner.btcAddress}`);
    const send = await cp(`/v2/addresses/${burner.btcAddress}/compose/send?destination=${FUNDED_BTC}`
        + `&asset=XCP&quantity=${earned}&sat_per_vbyte=2&validate=true`);
    const sendTxid = await signWithKey(send.rawtransaction, burner.btcWif);
    await mineBtcAndSync();
    const now = await poll(async () => { const q = await cpBalance(FUNDED_BTC, 'XCP'); return q > have ? q : 0; }, { timeoutMs: 60_000 });
    if (!now) throw new Error(`XCP refill send ${sendTxid} did not credit the funded address`);
    console.log(`[party-regtest] refilled XCP on the funded address: burn ${burnTxid}, send ${sendTxid}, now ${now} units`);
    return now;
}

/**
 * Fund an address on Bitcoin regtest with BTC UTXOs and XCP, mine, and verify on chain.
 * Amounts are in whole coins.
 */
export async function fundBitcoinSide(address, { btcEach = 1, btcCount = 3, xcp = 10 } = {}) {
    const xcpUnits = Math.round(xcp * 1e8);
    // Keep headroom for parallel files funding from the same address.
    await refillXcp(xcpUnits * 4);
    const composePath = `/v2/addresses/${FUNDED_BTC}/compose/send?destination=${address}`
        + `&asset=XCP&quantity=${xcpUnits}&sat_per_vbyte=2&validate=true`;
    // Parallel files fund from one address; Counterparty refuses a compose whose UTXOs another holds.
    let composed;
    for (let i = 1; ; i += 1) {
        try { composed = await cp(composePath); break; } catch (err) {
            if (i >= 8 || !/Selected UTXOs were reserved by another compose request/.test(err.message)) throw err;
            console.log(`[party-regtest] XCP funding compose: UTXOs reserved, retry ${i} of 7`);
            await sleep(1000 + Math.floor(Math.random() * 1000) * i);
        }
    }
    const signed = await btc('signrawtransactionwithwallet', [composed.rawtransaction]);
    if (!signed.complete) throw new Error('the XCP funding transaction did not sign');
    const xcpTxid = await btc('sendrawtransaction', [signed.hex]);
    const btcTxids = [];
    for (let i = 0; i < btcCount; i += 1) btcTxids.push(await btc('sendtoaddress', [address, btcEach]));
    await mineBtcAndSync();
    const sats = await btcSats(address);
    const xcpHeld = await cpBalance(address, 'XCP');
    if (sats < Math.round(btcEach * btcCount * 1e8) || xcpHeld < xcpUnits) {
        throw new Error(`Bitcoin-side funding did not land: ${sats} sats, ${xcpHeld} XCP units at ${address}`);
    }
    return { xcpTxid, btcTxids, sats, xcp: xcpHeld };
}

// Lease file shared by parallel runs on one venue: one line "<owner>|<expiry ms>", empty when free.
const LEASE_MS = 40 * 60_000;

function readLease(file) {
    try {
        const [who, until] = fs.readFileSync(file, 'utf8').trim().split('|');
        return who ? { who, until: Number(until) } : null;
    } catch { return null; }
}

function writeLease(file, text) {
    const tmp = `${file}.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
}

/** Run fn holding the lease in `file`, waiting for another owner up to waitMs. */
async function withLease(file, owner, fn, { label, leaseMs = LEASE_MS, waitMs = 90 * 60_000, pollMs = 5000 }) {
    const started = Date.now();
    for (;;) {
        const cur = readLease(file);
        if (!cur || cur.until <= Date.now() || cur.who === owner) {
            writeLease(file, `${owner}|${Date.now() + leaseMs}`);
            await sleep(500);
            if (readLease(file)?.who === owner) break;
        }
        if (Date.now() - started > waitMs) throw new Error(`${label} lease ${file} still held by ${cur?.who} after ${Math.round(waitMs / 60_000)} min`);
        await sleep(pollMs);
    }
    const waited = Math.round((Date.now() - started) / 1000);
    console.log(`[party-regtest] ${label} lease taken by ${owner}${waited > 1 ? ` after ${waited} s` : ''}`);
    try {
        return await fn();
    } finally {
        if (readLease(file)?.who === owner) writeLease(file, '');
        console.log(`[party-regtest] ${label} lease released by ${owner}`);
    }
}

/**
 * Run fn holding the venue's Dogeparty write lease (path in PW_REGTEST_XDP_LOCK); without
 * that variable fn runs unlocked. Waits up to 90 min for another owner to release.
 */
export async function withXdpLease(owner, fn) {
    const file = process.env.PW_REGTEST_XDP_LOCK;
    if (!file) return fn();
    return withLease(file, owner, fn, { label: 'Dogeparty' });
}

/**
 * Fund an address on Dogecoin regtest with DOGE UTXOs and XDP, mine, and verify on chain.
 * Amounts are in whole coins.
 */
export async function fundDogecoinSide(address, { dogeEach = 1000, dogeCount = 3, xdp: xdpWanted = 10 } = {}) {
    const xdpUnits = Math.round(xdpWanted * 1e8);
    // Keep headroom for the next files; callers already hold the Dogeparty lease, so this is serial.
    await refillXdp(xdpUnits * 4);
    const raw = await xdp('create_send', {
        source: dogepartyAlias(FUNDED_DOGE), destination: dogepartyAlias(address), asset: 'XDP',
        quantity: xdpUnits, allow_unconfirmed_inputs: true,
    });
    const signed = await doge('signrawtransaction', [raw]);
    if (!signed.complete) throw new Error('the XDP funding transaction did not sign');
    const xdpTxid = await doge('sendrawtransaction', [signed.hex]);
    const dogeTxids = [];
    for (let i = 0; i < dogeCount; i += 1) dogeTxids.push(await doge('sendtoaddress', [dogeCoreForm(address), dogeEach]));
    await mineDogeAndSync();
    // Dogeparty's UTXO view can trail its block index by a few seconds; the wallet spends from it.
    const wantKoinu = Math.round(dogeEach * dogeCount * 1e8);
    const koinu = await poll(async () => { const k = await dogeKoinu(address); return k >= wantKoinu ? k : 0; }, { timeoutMs: 90_000 });
    const xdpHeld = await xdpBalance(address, 'XDP');
    if (koinu < Math.round(dogeEach * dogeCount * 1e8) || xdpHeld < xdpUnits) {
        throw new Error(`Dogecoin-side funding did not land: ${koinu} koinu, ${xdpHeld} XDP units at ${address}`);
    }
    return { xdpTxid, dogeTxids, koinu, xdp: xdpHeld };
}

/** Poll fn until it returns a truthy value or the time runs out; returns the last value. */
export async function poll(fn, { timeoutMs = 120_000, intervalMs = 2000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    let last;
    for (;;) {
        last = await fn();
        if (last || Date.now() > deadline) return last;
        await sleep(intervalMs);
    }
}
