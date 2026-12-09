// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Sweep every visible PartyWallet screen on a served build against the public servers.
// Read-only and no-spend: a fresh empty wallet plus two watched mainnet addresses, never a broadcast.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { createWallet } from '../../fixtures/wallet.js';
import { PARTY_VISIBLE_VIEW_IDS } from '../../../../packages/party/src/visibility/index.js';

const OUT = path.resolve(process.env.PW_OUT || fileURLToPath(new URL('../../../../tmp/party-public-sweep/evidence', import.meta.url)));
const CP_API = 'https://api.counterparty.io:4000/v2';
const DP_RPC = 'https://api.dogeparty.net:4006/api/';
const DP_AUTH = 'Basic ' + Buffer.from('rpc:rpc').toString('base64');
// Watched mainnet addresses: each holds many tokens and has recent history.
const CP_ADDR = process.env.PW_CP_ADDRESS || '1AvRcwPxeg4t53APf3zuJ1erzVVhBXQd7t';
const DP_ADDR = process.env.PW_DOGE_ADDRESS || 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';

const CHAINS = {
    cp: { key: 'Counterparty', coin: 'Bitcoin', ticker: 'BTC', watch: CP_ADDR, token: 'BITCRYSTALS', own: /^(bc1|1|3)/ },
    dp: { key: 'Dogeparty', coin: 'Dogecoin', ticker: 'DOGE', watch: DP_ADDR, token: 'GANESHA', own: /^D/ },
};

const BANNED_BRAND = /x\s?chain|litecoin|ltc\b/i;
const BANNED_TEXT = /\bundefined\b|\bNaN\b|\[object Object\]/;
const RAW_JSON = /^\s*[{[]\s*"[\w-]+"\s*:|"\w+"\s*:\s*[{["\d]/m;
const CRASH_TEXT = /something went wrong|unexpected error|an error occurred|application error|failed to render/i;
// A refusal a user can read: names the missing or wrong thing.
const REFUSAL_TEXT = /nothing was signed|to pay the network fee|has no balances|nothing is in|nothing to send yet|fix \d|no utxos|type a |pick an |holds 0|this address holds|refused|no signer|insufficient|not enough|no funds|nothing to send|required|enter (a|an|the|your)|select (a|an|the)|must be|invalid|choose (a|an)|at least|positive|no .*(available|selected|resettable)|can.?t|cannot|not found|too (short|long|low|high)|doesn.?t|does not|unknown|watch-only|no key|only the owner|issuer/i;
// Known app bugs: reported with a ledger-style id, never allowed to hide any other failure.
const KNOWN_BUGS = [
    {
        id: 'PW-SWEEP-1', chain: 'dp', screens: ['form-send', 'form-multi-send', 'form-broadcast', 'form-sweep', 'form-buy-from-dispenser'],
        pattern: /leaks internals|crash text|DogepartyRpcError|no readable refusal|no new refusal|generic error/,
        title: 'Dogeparty compose failure shows the generic "Something went wrong" error instead of the real reason',
    },
    {
        id: 'PW-SWEEP-2', chain: 'dp', screens: ['form-send', 'form-multi-send', 'form-buy-from-dispenser'],
        pattern: /available figure/,
        title: 'Send "available" figure counts the watched address balance, not the signing address',
    },
    {
        id: 'PW-SWEEP-3', chain: 'cp', screens: ['form-send', 'form-multi-send', 'form-broadcast', 'form-sweep', 'form-fair-mint'],
        pattern: /leaks internals|HTTP 400|ApproveRefusalError|No UTXOs/,
        title: 'Counterparty compose returns HTTP 400 "No UTXOs found" with no early warning on the form',
    },
    {
        id: 'PW-SWEEP-4', chain: 'dp', screens: ['form-fair-mint'],
        pattern: /form opened on Bitcoin|leaks internals|HTTP 400|ApproveRefusalError|No UTXOs|cp20-api|no readable refusal|no new refusal/,
        title: 'Fair mint on Dogeparty calls the Counterparty host',
    },
    {
        id: 'PW-SWEEP-5', chain: '*', screens: ['*'],
        pattern: /^tokenscan upstream (429|5\d\d)\b/,
        title: 'Upstream tokenscan replies with an error status (429 or 5xx) that carries no CORS header, so the browser reports a CORS block',
    },
    {
        id: 'PW-SWEEP-6', chain: 'cp', screens: ['form-dispenser-close'],
        pattern: /leaks internals|From\.source/,
        title: 'Close (and Refill) is offered on a dispenser owned by a watch-only address, and its refusal leaks "From.source" wording',
    },
];

/** Split reasons into those a known bug explains and those it does not. */
function classify(id, chain, reasons) {
    const bugs = KNOWN_BUGS.filter((k) => (k.chain === '*' || k.chain === chain) && (k.screens.includes('*') || k.screens.includes(id)));
    const hit = new Set();
    const rest = reasons.filter((r) => {
        const b = bugs.find((k) => k.pattern.test(r));
        if (b) hit.add(b.id);
        return !b;
    });
    return { bug: hit.size ? { id: [...hit].join('+') } : null, rest };
}

// Price-feed hosts the app falls back from visibly; a refusal there is not a screen fault.
const PRICE_HOST = /coingecko|kraken|coinbase|binance|cryptocompare|coincap|frankfurter|exchangerate/i;

const results = [];
const events = [];
// Every upstream request seen over CDP, with the real status from the network layer. Playwright's response event never
// fires for a CORS-blocked reply, so the CDP extra-info event is the only place its status (such as a 429) shows.
const tokenscan = [];
const tsById = new Map();
const perScreen = [];
// A blocked reply is the failing one: prefer the latest blocked or error entry for the URL over an earlier 200 on the same URL.
const tokenscanStatus = (url) => {
    const all = tokenscan.filter((t) => t.url === url);
    const bad = [...all].reverse().find((t) => t.blocked || t.status >= 400);
    return bad ? (bad.status ?? 'none') : all.length ? (all[all.length - 1].status ?? 'none') : 'none';
};
const ADDR = /^(bc1[a-z0-9]{20,70}|[13][1-9A-HJ-NP-Za-km-z]{24,34}|D[1-9A-HJ-NP-Za-km-z]{24,34}|[a-f0-9]{64})$/;
/** Normalize a URL to host + path pattern (addresses and asset names replaced), query keys kept. */
function tsPattern(url) {
    const u = new URL(url);
    const segs = u.pathname.split('/').filter(Boolean);
    const out = segs.map((seg, i) => (ADDR.test(seg) ? '<addr>' : /^(asset|assets)$/.test(segs[i - 1] || '') ? '<asset>' : seg));
    const keys = [...new Set([...u.searchParams.keys()])].sort().join(',');
    return `${u.host}/${out.join('/')}${keys ? '?' + keys : ''}`;
}
const tsRoute = (url) => new URL(url).pathname.split('/').filter(Boolean).slice(0, 2).join('/') || '/';
/** Count tokenscan requests in a time window by route, with duplicates (same URL again within 10 s). */
function tsStats(t0, t1) {
    const rows = tokenscan.filter((t) => /tokenscan/.test(t.url) && t.t >= t0 && t.t <= t1).sort((a, b) => a.t - b.t);
    const out = { total: rows.length, dup: 0, route: {}, status: {} };
    const last = new Map();
    for (const r of rows) {
        const k = tsRoute(r.url);
        out.route[k] = out.route[k] || { total: 0, dup: 0 };
        out.route[k].total += 1;
        const prev = last.get(r.url);
        if (prev !== undefined && r.t - prev <= 10_000) { out.dup += 1; out.route[k].dup += 1; }
        last.set(r.url, r.t);
        const st = r.blocked ? 'blocked-' + (r.status ?? 'none') : String(r.status ?? 'none');
        out.status[st] = (out.status[st] || 0) + 1;
    }
    return out;
}
const UPSTREAM = /tokenscan|dogeparty\.net/;
let page;
let ctx;
const seenOwn = {};
const problems = [];

/** Record a failed check without stopping the serial run, so later screens still get swept. */
function soft(ok, message) { if (!ok) problems.push(message); return ok; }

function slug(s) { return String(s).replace(/[^\w.-]+/g, '_'); }

function mark() { events.push({ kind: 'mark', t: Date.now() }); return events.length - 1; }

async function shot(name) {
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, `${slug(name)}.png`);
    await page.screenshot({ path: file, fullPage: true }).catch(() => {});
    const body = await page.locator('body').innerText().catch(() => '');
    fs.writeFileSync(path.join(OUT, `${slug(name)}.txt`), body);
    return { file, body };
}

/** Wait for the screen to finish loading: no busy region, then a short quiet period. */
async function settle(ms = 3500) {
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(ms);
    for (let i = 0; i < 20; i += 1) {
        const busy = await page.locator('[aria-busy="true"]:not(button):not([class*="stockTrack"]), [role="progressbar"]:not([class*="stockTrack"])').count().catch(() => 0);
        if (!busy) break;
        await page.waitForTimeout(1000);
    }
}

/** Name a tokenscan failure by the real status behind it: 429 or 5xx is the known upstream bug, anything else stays a failure. */
function tsReason(url) {
    const status = tokenscanStatus(url);
    if (status === 400) return `HTTP 400: ${url.slice(0, 120)}`;
    const where = url.replace(/^https:\/\//, '').slice(0, 90);
    if (status === 429 || (typeof status === 'number' && status >= 500)) return `tokenscan upstream ${status} without CORS header: ${where}`;
    return `tokenscan request blocked with real status ${status}: ${where}`;
}

/** Judge one screen: every rule from the sweep brief, over the events since `from`. */
async function judge(id, chain, from, extra = []) {
    const t0 = events[from]?.kind === 'mark' ? events[from].t : Date.now() - 60_000;
    const t1 = Date.now();
    perScreen.push({ screen: id, chain, t0, t1, ...tsStats(t0, t1) });
    const { file, body } = await shot(`${chain}-${id}`);
    const reasons = [...extra];
    for (const e of events.slice(from)) {
        if (e.kind === 'console' && e.type === 'error') {
            if (PRICE_HOST.test(e.text)) continue;
            // A form's log of the plain refusal it also shows on screen is the refusal, not an error.
            const plain = (e.text.match(/^[\w ]+ \((?:confirm|submit)\) failed: ApproveRefusalError: ([^\n]+)/) || [])[1];
            if (plain && REFUSAL_TEXT.test(plain) && !/HTTP \d|JSON-RPC|\bFrom\.|inputs_set|No UTXOs/i.test(plain) && body.includes(plain.trim())) continue;
            const tsUrl = (e.text.match(/Access to fetch at '([^']*(?:tokenscan|dogeparty\.net)[^']*)'/) || [])[1];
            if (tsUrl) { reasons.push(tsReason(tsUrl)); continue; }
            // The browser prints a bare "Failed to load resource" for a request already listed on its own.
            if (/^Failed to load resource/.test(e.text) && !/status of (4|5)\d\d/.test(e.text)) continue;
            if (/^Failed to load resource/.test(e.text)) continue;
            reasons.push(`console error: ${e.text.slice(0, 160)}`);
        } else if (e.kind === 'pageerror') {
            reasons.push(`page error: ${e.text.slice(0, 160)}`);
        } else if (e.kind === 'requestfailed') {
            if (PRICE_HOST.test(e.url) || /ERR_ABORTED/.test(e.text)) continue;
            if (UPSTREAM.test(e.url)) { reasons.push(tsReason(e.url)); continue; }
            reasons.push(`request failed: ${e.url.slice(0, 120)} ${e.text}`);
        } else if (e.kind === 'http') {
            if (PRICE_HOST.test(e.url)) continue;
            if (UPSTREAM.test(e.url) && e.status !== 400) { reasons.push(tsReason(e.url)); continue; }
            reasons.push(`HTTP ${e.status}: ${e.url.slice(0, 120)}`);
        }
    }
    if (RAW_JSON.test(body)) reasons.push('raw JSON on screen');
    const brand = body.match(BANNED_BRAND);
    if (brand) reasons.push(`banned text "${brand[0]}"`);
    const bad = body.match(BANNED_TEXT);
    if (bad) reasons.push(`bad text "${bad[0]}"`);
    const crash = body.match(CRASH_TEXT);
    if (crash) reasons.push(`crash text "${crash[0]}"`);
    const uniq = [...new Set(reasons)];
    const { bug, rest } = classify(id, chain, uniq);
    const status = !uniq.length ? 'PASS' : (bug && !rest.length ? 'KNOWN' : 'FAIL');
    results.push({
        screen: id, chain, status, bug: bug ? bug.id : '', reason: (status === 'KNOWN' ? uniq : rest.length ? rest : uniq).join('; '),
        shot: uniq.length ? file : '',
    });
    return { body, reasons: uniq };
}

/** Run one screen step; a step that cannot reach its screen is a FAIL naming the missing control. */
async function visit(id, chain, fn, { ms } = {}) {
    const from = mark();
    const extra = [];
    try {
        await fn();
        await settle(ms);
    } catch (e) {
        extra.push(`not reached: ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
    }
    return judge(id, chain, from, extra);
}

function skipped(id, chain, reason) {
    results.push({ screen: id, chain, status: 'N/A', bug: '', reason, shot: '' });
}

async function closeOverlays() {
    for (let i = 0; i < 3; i += 1) {
        const open = await page.locator('[data-picker-layer], [role="dialog"][aria-modal="true"]').count();
        if (!open) return;
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
    }
}

async function menu(name) {
    await closeOverlays();
    await page.getByRole('button', { name: /^Open menu$/ }).last().click();
    await page.getByRole('dialog').getByText(name, { exact: true }).first().click();
}

async function discardDraft() {
    await page.getByRole('button', { name: /^Discard draft/ }).click({ timeout: 1500 }).catch(() => {});
}

async function openAction(label) {
    await menu('All actions');
    await page.getByRole('main').getByRole('button', { name: new RegExp(`^${label}`) }).first().click({ timeout: 8000 });
    await page.waitForTimeout(1500);
    await discardDraft();
}

/** Choose the network inside a form (Send, Receive, Fair mint show it, the rest hide it behind From). */
async function useChain(coin) {
    let net = page.getByRole('button', { name: /^Network: /, includeHidden: false });
    for (let i = 0; i < 2 && !(await net.count()); i += 1) {
        const from = page.getByRole('main').getByRole('button', { name: /^From / }).first();
        if (await from.count()) await from.click();
        await page.waitForTimeout(600);
        net = page.getByRole('button', { name: /^Network: /, includeHidden: false });
    }
    if (!(await net.count())) throw new Error('form has no network control');
    const label = (await net.first().getAttribute('aria-label')) || '';
    if (!label.includes(coin)) {
        // A disabled control pins the form to the active chain; the caller re-selects the chain from Home.
        if (await net.first().isDisabled()) throw new Error('no network control: pinned to ' + label);
        await net.first().click();
        await page.getByRole('dialog').getByRole('button', { name: `Select ${coin}` }).click();
        await page.waitForTimeout(800);
    }
}

/** Make the wallet's own address on a chain the active one, as a user does: Addresses, the address, Set active. */
async function activateChain(coin, address) {
    // Name the own address when given: the watched address on a chain shares its prefix and is already active.
    const prefix = address || (coin === 'Bitcoin' ? 'bc1q' : 'D');
    await menu('Addresses');
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: new RegExp('^View address ' + prefix) }).first().click();
    await page.waitForTimeout(900);
    const setActive = page.getByRole('main').getByRole('button', { name: /^Set active/ });
    if (await setActive.count()) { await setActive.click(); await page.waitForTimeout(1200); }
}

async function openSend(coin) {
    await menu('Send');
    await page.waitForTimeout(1500);
    await discardDraft();
    if (await page.getByRole('main').getByText('Nothing to send yet').count()) throw new Error('EMPTY_SEND');
    await useChain(coin);
}

/** Collect the on-screen refusal: messages, flagged fields, busy regions, and whether Submit is disabled. */
async function refusalState(submitName) {
    return page.evaluate((name) => {
        const main = document.querySelector('main') || document.body;
        const text = main.innerText;
        const invalid = [...main.querySelectorAll('[aria-invalid="true"]')].map((e) => e.id || e.getAttribute('aria-label') || e.tagName);
        const alerts = [...main.querySelectorAll('[role="alert"], [data-field-error], [class*="error"], [class*="Error"]')]
            .map((e) => e.innerText.trim()).filter(Boolean).slice(0, 6);
        const busy = main.querySelectorAll('[aria-busy="true"]:not(button):not([class*="stockTrack"]), [role="progressbar"]:not([class*="stockTrack"])').length;
        const btn = [...main.querySelectorAll('button')].find((b) => new RegExp(name).test((b.getAttribute('aria-label') || b.innerText.trim() || b.textContent || '').trim()));
        return { text, invalid, alerts, busy, submitFound: Boolean(btn), submitBusy: btn ? btn.getAttribute('aria-busy') === 'true' : false, submitDisabled: btn ? btn.disabled || btn.getAttribute('aria-disabled') === 'true' : null };
    }, submitName.source);
}

/** Fill every empty text field of the open form with a plausible value for the chain. */
async function fillPlausible(chain) {
    const c = CHAINS[chain];
    const fields = await page.locator('main input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=password]):not([readonly]), main textarea').all();
    for (const f of fields) {
        const meta = await f.evaluate((e) => ({ id: e.id || '', label: (e.getAttribute('aria-label') || e.placeholder || '').toLowerCase(), value: e.value, vis: !!e.offsetParent }));
        if (!meta.vis || meta.value) continue;
        const k = `${meta.id} ${meta.label}`.toLowerCase();
        let v = '1';
        if (/destination|owner|transfer-to|address|recipient|to\b/.test(k)) v = c.watch;
        else if (/confirm/.test(k)) v = 'LOCK';
        else if (/ticker|name|asset/.test(k)) v = 'PARTYSWEEPTEST';
        else if (/description|memo|message|tag/.test(k)) v = 'sweep check';
        else if (/oracle/.test(k)) v = c.watch;
        else if (/exp|block/.test(k)) v = '1000';
        await f.fill(v).catch(() => {});
    }
}

/** Submit the open form from the empty wallet and require a clean, readable refusal. */
async function expectRefusal(id, chain, submit, { fill = true, preSubmit, extra: seed = [] } = {}) {
    const from = mark();
    const extra = [...seed];
    try {
        if (fill) await fillPlausible(chain);
        if (preSubmit) await preSubmit();
        const before = await refusalState(submit);
        if (!before.submitFound) throw new Error(`no "${submit.source}" button`);
        const btn = page.getByRole('main').getByRole('button', { name: submit }).last();
        if (!before.submitDisabled) await btn.click({ timeout: 5000 });
        await page.waitForTimeout(3500);
        // A Submit still composing shows a spinner; wait for it as for a busy region.
        for (let i = 0; i < 30; i += 1) {
            const s = await refusalState(submit);
            if (!s.busy && !s.submitBusy) break;
            await page.waitForTimeout(1000);
        }
        const after = await refusalState(submit);
        // A clean refusal is a message that appeared after Submit (a field flag, a "Fix N things to continue"
        // list naming the items, or an inline line), or a disabled Submit that states its reason.
        const was = new Set(before.text.split('\n').map((l) => l.trim()));
        const fresh = after.text.split('\n').map((l) => l.trim()).filter((l) => l && !was.has(l));
        const freshRefusal = fresh.filter((l) => REFUSAL_TEXT.test(l));
        // A warning already on screen before Submit (an early warning) that still stands after Submit is a clean refusal too.
        const early = /holds 0|insufficient|not enough|no funds|nothing to send yet/i.test(before.text) && /holds 0|insufficient|not enough|no funds|nothing to send yet/i.test(after.text);
        const reasonShown = (before.submitDisabled && REFUSAL_TEXT.test(after.text)) || early;
        const flagged = after.invalid.length > 0;
        if (!freshRefusal.length && !reasonShown && !flagged) extra.push('no new refusal message after Submit');
        if (after.busy) extra.push('busy region still showing 30 s after Submit');
        if (after.submitBusy) extra.push('Submit still composing 30 s after Submit');
        if (/\b(From|To)\.\w+\s*=|\binputs_set\b|JSON-RPC|ApproveRefusal/.test(after.text)) extra.push('refusal wording leaks internals: ' + (after.text.match(/.{0,30}(\b(From|To)\.\w+\s*=|inputs_set|JSON-RPC|ApproveRefusal).{0,60}/) || [''])[0].replace(/\s+/g, ' '));
        if (/fix \d/i.test(after.text) && !fresh.some((l) => /fix \d/i.test(l))) { /* list was already there before Submit */ }
        // Reaching a review or confirm step with no funds would be a missing refusal.
        if (/^\s*(review|confirm)\b/im.test(after.text) && /sign|broadcast/i.test(after.text)) extra.push('reached a review step with no funds');
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(path.join(OUT, `${slug(`${chain}-${id}`)}.refusal.json`), JSON.stringify({ invalid: after.invalid, alerts: after.alerts, submitDisabled: before.submitDisabled }, null, 1));
    } catch (e) {
        extra.push(`not reached: ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
    }
    return judge(id, chain, from, extra);
}

async function acceptLicense() {
    const agree = page.getByRole('checkbox', { name: /agree to these terms/i });
    if (await agree.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
        await agree.check();
        await page.getByRole('button', { name: 'Accept and Continue' }).click();
    }
}

async function watchAddress(coinPattern, address) {
    await page.getByTestId('address-add-menu').click();
    await page.getByTestId('address-watch-address').click();
    const coin = page.getByRole('button', { name: /^Coin: / });
    if (!coinPattern.test(await coin.innerText())) {
        await coin.click();
        await page.getByRole('dialog', { name: 'Coin' }).getByRole('button', { name: new RegExp(`^Select ${coinPattern.source}`, 'i') }).first().click();
    }
    await page.getByLabel('Address', { exact: true }).fill(address);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
}

// ---- public API readers -------------------------------------------------

async function cpGet(p) {
    for (let i = 0; i < 5; i += 1) {
        const r = await fetch(`${CP_API}${p}`);
        if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 2500)); continue; }
        return r.json();
    }
    throw new Error(`Counterparty API refused ${p}`);
}

async function dpRpc(method, params) {
    const r = await fetch(DP_RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: DP_AUTH },
        body: JSON.stringify({ jsonrpc: '2.0', id: 0, method, params }),
    });
    return (await r.json()).result;
}

/** Home rows as { asset, chain, amount } from each row's accessible name. */
async function homeRows() {
    const labels = await page.getByRole('button', { name: /^Open .+ details, / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    return labels.map((l) => {
        const m = l.match(/^Open (.+?) details, (?:on (\w+), )?([\d,.]+) ([^,]+), /);
        return m ? { asset: m[1], chain: m[2] || '', amount: m[3].replace(/,/g, ''), unit: m[4] } : null;
    }).filter(Boolean);
}

const spot = [];
function record(chain, what, ui, api) {
    const same = String(ui) === String(api);
    spot.push({ chain, what, ui, api, same });
    return same;
}

const num = (s) => String(Number(s));

// ---- the sweep ----------------------------------------------------------

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    page.on('console', (m) => events.push({ kind: 'console', type: m.type(), text: m.text() }));
    page.on('pageerror', (e) => events.push({ kind: 'pageerror', text: String(e.message || e) }));
    page.on('requestfailed', (r) => events.push({ kind: 'requestfailed', url: r.url(), text: r.failure()?.errorText || '' }));
    page.on('response', (r) => { if (r.status() >= 400) events.push({ kind: 'http', url: r.url(), status: r.status() }); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    cdp.on('Network.requestWillBeSent', (e) => {
        if (!UPSTREAM.test(e.request.url) || e.request.method === 'OPTIONS') return;
        const frames = (e.initiator?.stack?.callFrames || []).slice(0, 3).map((f) => `${f.functionName || '(anon)'} ${f.url.split('/').pop()}`);
        const rec = { url: e.request.url, method: e.request.method, t: Date.now(), status: undefined, blocked: false, cors: '', frames };
        tsById.set(e.requestId, rec);
        tokenscan.push(rec);
    });
    cdp.on('Network.responseReceivedExtraInfo', (e) => {
        const r = tsById.get(e.requestId);
        if (r) { r.status = e.statusCode; r.cors = e.headers['access-control-allow-origin'] || ''; }
    });
    cdp.on('Network.loadingFailed', (e) => { const r = tsById.get(e.requestId); if (r && e.corsErrorStatus) r.blocked = true; });
    fs.mkdirSync(OUT, { recursive: true });
});

test.afterAll(async () => {
    const lines = ['screen | chain | result | bug | reason | screenshot'];
    for (const r of results) lines.push(`${r.screen} | ${r.chain} | ${r.status} | ${r.bug || ''} | ${r.reason} | ${r.shot}`);
    const byStatus = {};
    for (const t of tokenscan) { const k = (t.blocked ? 'blocked-' : '') + String(t.status ?? 'none'); byStatus[k] = (byStatus[k] || 0) + 1; }
    lines.push('', `tokenscan responses by status: ${JSON.stringify(byStatus)}`);
    for (const t of tokenscan.filter((x) => x.blocked || x.status >= 400)) lines.push(`tokenscan ${t.blocked ? 'BLOCKED ' : ''}${t.status ?? 'none'} acao=${t.cors || 'none'} ${t.url.slice(0, 110)}`);
    lines.push('', 'tokenscan requests per screen (total | duplicates within 10 s | by route total/dup | by status):');
    for (const p of perScreen) {
        const routes = Object.keys(p.route).sort().map((k) => `${k} ${p.route[k].total}/${p.route[k].dup}`).join(', ');
        lines.push(`${p.screen} [${p.chain}] | ${p.total} | ${p.dup} | ${routes || '-'} | ${JSON.stringify(p.status)}`);
    }
    const tot = { total: 0, dup: 0 };
    for (const p of perScreen) { tot.total += p.total; tot.dup += p.dup; }
    lines.push(`all screens: ${tot.total} tokenscan requests, ${tot.dup} duplicates within 10 s`);
    // Whole-run table by first two path segments.
    const byRoute = {};
    for (const p of perScreen) for (const [k, v] of Object.entries(p.route)) { byRoute[k] = byRoute[k] || { total: 0, dup: 0 }; byRoute[k].total += v.total; byRoute[k].dup += v.dup; }
    lines.push('', 'tokenscan requests by first two path segments (total/duplicates):');
    for (const [k, v] of Object.entries(byRoute).sort((a, b) => b[1].total - a[1].total)) lines.push(`  ${k} ${v.total}/${v.dup}`);
    // Repeated URLs: same exact URL again within 10 s, grouped by path pattern.
    const screenAt = (t) => perScreen.find((p) => t >= p.t0 && t <= p.t1);
    const groups = new Map();
    const lastSeen = new Map();
    for (const r of tokenscan.filter((x) => /tokenscan/.test(x.url)).sort((a, b) => a.t - b.t)) {
        const prev = lastSeen.get(r.url);
        lastSeen.set(r.url, r.t);
        if (prev === undefined || r.t - prev > 10_000) continue;
        const key = tsPattern(r.url);
        const g = groups.get(key) || { key, dup: 0, screens: new Set(), chains: new Map(), urls: new Set() };
        g.dup += 1;
        const sc = screenAt(r.t);
        g.screens.add(sc ? `${sc.screen}[${sc.chain}]` : '?');
        const ch = (r.frames || []).join(' < ') || '(no stack)';
        g.chains.set(ch, (g.chains.get(ch) || 0) + 1);
        g.urls.add(r.url);
        groups.set(key, g);
    }
    const rl = ['# Repeated tokenscan URLs (same exact URL fetched again within 10 s)', '', `all screens: ${tot.total} tokenscan requests, ${tot.dup} duplicates`, '', '| rank | host and path pattern | repeats within 10 s | distinct URLs | screens | top initiator (count) |', '|---|---|---|---|---|---|'];
    [...groups.values()].sort((a, b) => b.dup - a.dup).slice(0, 20).forEach((g, i) => {
        const top = [...g.chains.entries()].sort((a, b) => b[1] - a[1])[0];
        rl.push(`| ${i + 1} | ${g.key} | ${g.dup} | ${g.urls.size} | ${[...g.screens].join(', ')} | ${top ? top[0] + ' (' + top[1] + ')' : ''} |`);
    });
    fs.writeFileSync(path.join(OUT, 'repeats.md'), rl.join('\n'));
    fs.writeFileSync(path.join(OUT, 'results.md'), lines.join('\n'));
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, spot, covered: [...new Set(results.map((r) => r.screen))] }, null, 1));
    await ctx?.close();
});

test('setup: fresh wallet, two watched addresses', async () => {
    test.setTimeout(300_000);
    await page.goto('/');
    await acceptLicense();
    await createWallet(page, { waitForBalances: false, navigate: false });
    await menu('Addresses');
    await watchAddress(/bitcoin/i, CP_ADDR);
    await menu('Addresses');
    await watchAddress(/doge/i, DP_ADDR);
    await menu('Addresses');
    await settle();
    const labels = await page.getByRole('button', { name: /^View address / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').replace('View address ', '')));
    for (const [k, c] of Object.entries(CHAINS)) seenOwn[k] = labels.find((a) => c.own.test(a) && a !== c.watch);
    expect(seenOwn.cp, 'own Bitcoin address').toBeTruthy();
    expect(seenOwn.dp, 'own Dogecoin address').toBeTruthy();
    await menu('Home');
    await settle(15_000);
});

test('API spot-check: Counterparty values match Home, token, dispensers, orders', async () => {
    test.setTimeout(300_000);
    await menu('Home');
    await settle(8000);
    const rows = await homeRows();
    const api = (await cpGet(`/addresses/${CP_ADDR}/balances?limit=1000&verbose=true`)).result.filter((r) => !r.utxo);
    const ui = new Map(rows.filter((r) => r.chain === 'Bitcoin').map((r) => [r.asset, r.amount]));
    let checked = 0;
    for (const row of api.filter((r) => ui.has(r.asset_longname || r.asset)).slice(0, 8)) {
        record('Counterparty', `Home balance ${row.asset_longname || row.asset}`, num(ui.get(row.asset_longname || row.asset)), num(row.quantity_normalized));
        checked += 1;
    }
    soft(checked >= 5, `only ${checked} Counterparty balance rows could be compared`);
    // Token detail supply and creator.
    await page.getByRole('button', { name: new RegExp(`^Open ${CHAINS.cp.token} details`) }).click();
    await page.getByRole('tab', { name: /^Details/ }).click();
    await expect(page.getByRole('main')).toContainText(/Total supply/, { timeout: 60_000 });
    await settle(2000);
    const detail = await page.locator('main').innerText();
    const info = (await cpGet(`/assets/${CHAINS.cp.token}?verbose=true`)).result;
    const supply = (info.supply_normalized || '').replace(/\.0+$/, '');
    record('Counterparty', `${CHAINS.cp.token} supply on token detail`, detail.includes(Number(supply).toLocaleString('en-US', { maximumFractionDigits: 8 })) ? supply : `absent (${supply})`, supply);
    record('Counterparty', `${CHAINS.cp.token} creator on token detail`, detail.includes(info.issuer) ? info.issuer : 'absent', info.issuer);
    // Dispensers and orders of the watched address.
    const disp = (await cpGet(`/addresses/${CP_ADDR}/dispensers?limit=100`)).result;
    await menu('Dispensers');
    await settle(3000);
    await page.getByText('My Dispensers', { exact: true }).first().click();
    await settle(4000);
    const dtext = await page.locator('main').innerText();
    // The split pane also opens one dispenser, so count only the list above its heading.
    record('Counterparty', 'My dispensers row count', (dtext.split('Dispenser Detail')[0].match(/ of \d[\d,]* left/g) || []).length, disp.length);
    const open = disp.find((d) => d.status === 0);
    if (open) record('Counterparty', `open dispenser ${open.asset} left`, dtext.includes(`${open.give_remaining.toLocaleString('en-US')} of ${open.escrow_quantity.toLocaleString('en-US')} left`) ? 'shown' : 'absent', 'shown');
    const orders = (await cpGet(`/addresses/${CP_ADDR}/orders?status=open&limit=100`)).result;
    await menu('My orders');
    await settle(4000);
    const otext = await page.locator('main').innerText();
    record('Counterparty', 'My orders OPEN count', (otext.match(/\nOPEN/g) || []).length, orders.length);
    if (orders[0]) {
        const o = orders[0];
        record('Counterparty', `order ${o.tx_index} give asset on My orders`, otext.includes(o.give_asset) ? 'shown' : 'absent', 'shown');
    }
    // History: newest transaction block.
    const hist = (await cpGet(`/addresses/${CP_ADDR}/transactions?limit=1`)).result;
    await menu('History');
    await settle(4000);
    const htext = await page.locator('main').innerText();
    record('Counterparty', 'History newest block listed', htext.includes(`Block ${hist[0].block_index}`) ? 'shown' : 'absent', 'shown');
    fs.writeFileSync(path.join(OUT, 'spot.json'), JSON.stringify(spot, null, 1));
    for (const b of spot.filter((x) => x.chain === 'Counterparty' && !x.same)) soft(false, `Counterparty ${b.what}: app ${b.ui}, API ${b.api}`);
});

test('API spot-check: Dogeparty values match Home, token, history', async () => {
    test.setTimeout(300_000);
    await menu('Home');
    await settle(6000);
    const rows = await homeRows();
    const api = await dpRpc('get_balances', { filters: [{ field: 'address', op: '==', value: DP_ADDR }], limit: 100 });
    const info = await dpRpc('get_asset_info', { assets: api.map((r) => r.asset).filter((a) => a !== 'XDP') });
    const divisible = new Map(info.map((i) => [i.asset, i.divisible]));
    const ui = new Map(rows.filter((r) => r.chain === 'Dogecoin').map((r) => [r.asset, r.amount]));
    let checked = 0;
    for (const row of api.filter((r) => ui.has(r.asset))) {
        const norm = divisible.get(row.asset) === false ? row.quantity : row.quantity / 1e8;
        record('Dogeparty', `Home balance ${row.asset}`, num(ui.get(row.asset)), num(norm));
        checked += 1;
    }
    soft(checked >= 5, `only ${checked} Dogeparty balance rows could be compared`);
    const asset = (await dpRpc('get_asset_info', { assets: [CHAINS.dp.token] }))[0];
    await page.getByRole('button', { name: new RegExp(`^Open ${CHAINS.dp.token} details`) }).click();
    await page.getByRole('tab', { name: /^Details/ }).click();
    await expect(page.getByRole('main')).toContainText(/Total supply/, { timeout: 60_000 });
    await settle(2000);
    const detail = await page.locator('main').innerText();
    const supply = asset.divisible ? asset.supply / 1e8 : asset.supply;
    record('Dogeparty', `${CHAINS.dp.token} supply on token detail`, detail.includes(supply.toLocaleString('en-US', { maximumFractionDigits: 8 })) ? String(supply) : 'absent', String(supply));
    record('Dogeparty', `${CHAINS.dp.token} issuer on token detail`, detail.includes(asset.issuer) ? asset.issuer : 'absent', asset.issuer);
    fs.writeFileSync(path.join(OUT, 'spot.json'), JSON.stringify(spot, null, 1));
    for (const b of spot.filter((x) => x.chain === 'Dogeparty' && !x.same)) soft(false, `Dogeparty ${b.what}: app ${b.ui}, API ${b.api}`);
});

/** Open the Home row for a coin, so the split pane shows that coin's actions. */
async function openCoin(coin) {
    await menu('Home');
    await page.getByRole('button', { name: new RegExp('^Open ' + coin + ' details') }).first().click();
    await page.waitForTimeout(1500);
}

/** Open the Dispensers page on its All tab, optionally on a given market asset. */
async function openDispensersAll(selectName) {
    await menu('Dispensers');
    await page.waitForTimeout(2500);
    await page.getByText('All', { exact: true }).first().click();
    if (selectName) {
        await page.getByRole('button', { name: /^Market asset:/ }).click();
        await page.getByRole('button', { name: selectName }).click();
    }
    await page.waitForTimeout(3000);
}

// Dogeparty open orders from the public API decide whether a Dogeparty order screen can exist at all.
let dpOpenOrders = [];

for (const [ck, c] of Object.entries(CHAINS)) {
    test(`screens: read-only views on ${c.key}`, async () => {
        test.setTimeout(600_000);
        if (ck === 'dp') dpOpenOrders = (await dpRpc('get_orders', { filters: [{ field: 'status', op: '==', value: 'open' }], limit: 5 })) || [];
        await visit('home', ck, async () => { await menu('Home'); }, { ms: 12_000 });
        await visit('token-detail', ck, async () => {
            await menu('Home');
            await page.getByRole('button', { name: new RegExp(`^Open ${c.token} details`) }).click();
            await page.getByRole('tab', { name: /^Details/ }).click();
            await page.waitForTimeout(2000);
            await page.getByRole('tab', { name: /^History/ }).click();
        });
        await visit('history', ck, async () => {
            await menu('History');
            await page.waitForTimeout(2500);
            await page.getByRole('button', { name: 'History filters' }).click();
            await page.getByRole('dialog').getByRole('button', { name: 'Filter by network' }).click();
            await page.getByRole('button', { name: `Select ${c.coin}` }).click();
            await closeOverlays();
        });
        const histRows = await page.locator('[data-history-row]').count();
        if (histRows > 0) {
            await visit('action-detail', ck, async () => {
                await page.locator('[data-history-row]').first().click();
                await expect(page.getByText(/Transaction confirmed|Made from|Actions/).first()).toBeVisible();
            });
        } else {
            // A chain with no history shows its empty state; that is the screen to assert.
            await visit('action-detail', ck, async () => {
                await expect(page.getByRole('main')).toContainText(/no .*(history|activity|transactions)|nothing/i);
            });
        }
        await visit('receive', ck, async () => {
            await openCoin(c.coin);
            await page.getByRole('main').getByRole('button', { name: /^Receive Show an address/ }).click();
            await expect(page.getByRole('main')).toContainText(/Copy QR code/);
        });
        let sendEmpty = false;
        try { await openSend(c.coin); } catch (e) { if (String(e.message) === 'EMPTY_SEND') sendEmpty = true; }
        if (sendEmpty) {
            skipped('send-picker', ck, 'Send shows its empty state ("Nothing to send yet", Receive offered) for an address with no spendable assets, so no asset picker exists');
        } else {
            await visit('send-picker', ck, async () => {
                await openSend(c.coin);
                await page.getByRole('button', { name: /^Asset: / }).click();
            });
        }
        await closeOverlays();
        await visit('markets', ck, async () => {
            await menu('DEX');
            await page.waitForTimeout(2500);
            await page.getByRole('button', { name: /^Change asset/ }).click();
            await page.getByRole('button', { name: new RegExp(`^Select ${c.token} on ${c.coin}`) }).click();
        }, { ms: 6000 });
        await visit('markets-picker', ck, async () => {
            await page.getByRole('button', { name: /^Change asset/ }).click();
        });
        await closeOverlays();
        let marketRows = 0;
        await visit('market', ck, async () => {
            await menu('DEX');
            await page.waitForTimeout(2500);
            if (ck === 'dp') {
                // Pick the chain's native token, then wait out "Loading markets".
                await page.getByRole('button', { name: /^Change asset/ }).click();
                await page.getByRole('button', { name: /^Select XDP on Dogecoin/ }).click();
                await expect(page.getByText(/Loading markets/)).toBeHidden({ timeout: 90_000 });
            }
            marketRows = await page.getByRole('button', { name: /^Open .+ market$/ }).count();
            if (marketRows > 0) await page.getByRole('button', { name: /^Open .+ market$/ }).first().click();
            else await expect(page.getByRole('main')).toContainText(/No markets for/);
            soft((marketRows > 0) === (ck === 'cp' || dpOpenOrders.length > 0), `${c.key} markets screen disagrees with the public API (UI rows ${marketRows}, API open orders ${ck === 'dp' ? dpOpenOrders.length : 'n/a'})`);
        }, { ms: 6000 });
        if (marketRows > 0) {
            await visit('market-trade', ck, async () => {
                await page.getByRole('button', { name: /^Buy$/ }).first().click();
                await expect(page.getByRole('main')).toContainText(/Place Order|Trade /);
            });
        } else {
            skipped('market-trade', ck, 'no ' + c.key + ' market exists (public API open orders: 0); the market page rendered its empty state');
        }
        await visit('dispensers-list', ck, async () => {
            await menu('Dispensers');
            await page.waitForTimeout(2500);
            await page.getByText('My Dispensers', { exact: true }).first().click();
        }, { ms: 5000 });
        await visit('dispensers-picker', ck, async () => {
            await page.getByText('All', { exact: true }).first().click();
            await page.getByRole('button', { name: /^Market asset:/ }).click();
            await page.getByRole('button', { name: new RegExp(`^Select ${ck === 'dp' ? 'XDP' : c.token} on ${c.coin}`) }).click();
        }, { ms: 8000 });
        await visit('dispenser-detail', ck, async () => {
            await page.getByRole('button', { name: /^Open .+ dispenser #\d+/ }).first().click({ timeout: 8000 });
        }, { ms: 4000 });
        await visit('dispenser-explorer', ck, async () => {
            await menu('Browse dispensers');
            await page.waitForTimeout(2500);
            await page.getByRole('tab', { name: /Newest/ }).click();
            await page.getByRole('tab', { name: /Best deals/ }).click();
        }, { ms: 5000 });
        await visit('my-orders', ck, async () => { await menu('My orders'); }, { ms: 5000 });
        if (ck === 'cp') {
            await visit('order-detail', ck, async () => {
                await menu('My orders');
                await page.waitForTimeout(3000);
                const open = page.getByRole('main').getByRole('button').filter({ hasText: /open/i }).first();
                await open.waitFor({ state: 'visible', timeout: 45_000 });
                await open.click();
                await expect(page.getByRole('main')).toContainText(/Cancel order/);
            }, { ms: 4000 });
            await visit('cancel-order', ck, async () => {
                await page.getByRole('button', { name: /^Cancel order/ }).click({ timeout: 15_000 });
                await expect(page.getByRole('main')).toContainText(/Cancel Order/);
            });
        } else if (dpOpenOrders.length === 0) {
            skipped('order-detail', ck, 'no open Dogeparty order exists on the public API, so none can be listed or opened');
            skipped('cancel-order', ck, 'no open Dogeparty order exists on the public API, so none can be cancelled');
        } else {
            soft(false, 'Dogeparty has open orders on the API but the sweep does not know how to open one');
        }
        await visit('obligations', ck, async () => { await menu('Payments due'); });
        await visit('coinpay', ck, async () => { await menu('Pay an order'); });
    });
}

test('screens: chain-independent views', async () => {
    test.setTimeout(600_000);
    const g = 'both';
    await visit('alerts', g, async () => { await menu('Notifications'); });
    await visit('addresses', g, async () => { await menu('Addresses'); });
    await visit('watch-address', g, async () => {
        await menu('Addresses');
        await page.getByTestId('address-add-menu').click();
        await page.getByTestId('address-watch-address').click();
    });
    await closeOverlays();
    // Leaving through Home resets the Addresses stack, so the next open shows the list, not the last detail.
    // Back from a detail walks the screens the user came through; the list is reached without the menu.
    const openAddressList = async () => {
        if (await page.getByRole('button', { name: /^View address / }).count()) return;
        await menu('Addresses');
        await page.waitForTimeout(1200);
    };
    const backToAddressList = async () => {
        for (let i = 0; i < 4 && !(await page.getByRole('button', { name: /^View address / }).count()); i += 1) {
            await page.getByRole('button', { name: /^Back/ }).first().click().catch(() => {});
            await page.waitForTimeout(900);
        }
    };
    for (const [ck, c] of Object.entries(CHAINS)) {
        const own = seenOwn[ck];
        await visit(`address-detail (own ${c.coin})`, ck, async () => {
            await openAddressList();
            await page.getByRole('button', { name: new RegExp(`^View address ${own}`) }).click();
        });
        await visit('address-preferences', ck, async () => {
            await page.getByRole('main').getByRole('button', { name: /^On-chain prefs/ }).click();
        });
        await page.getByRole('button', { name: /^Back/ }).first().click().catch(() => {});
        await visit('view-private-key', ck, async () => {
            await page.getByRole('main').getByRole('button', { name: /^Secret key/ }).click();
            // Gate only: the wallet password is asked and nothing is revealed.
            await expect(page.locator('#view-key-password')).toBeVisible();
        });
        await backToAddressList();
    }
    await visit('settings', g, async () => { await menu('Settings'); });
    await visit('wallet-picker', g, async () => { await menu('My wallets'); });
    await visit('wallet-details', g, async () => {
        await page.getByRole('main').getByRole('button', { name: /Main Wallet/ }).first().click();
    });
    for (const [id, label] of [['wallet-rename', 'Edit wallet'], ['wallet-phrase', 'Show recovery phrase'], ['wallet-backup', 'Export Backup'], ['wallet-remove', 'Remove wallet']]) {
        await visit(id, g, async () => {
            await page.getByRole('main').getByRole('button', { name: new RegExp(`^${label}`) }).first().click();
        });
        await page.getByRole('button', { name: /^Back/ }).first().click().catch(() => {});
        await page.waitForTimeout(800);
    }
    {
        // A fresh BIP39 wallet must offer no way into the legacy upgrade page.
        await menu('My wallets');
        await page.getByRole('main').getByRole('button', { name: /Main Wallet/ }).first().click();
        await page.waitForTimeout(1500);
        const walletPage = await page.locator('main').innerText();
        await page.getByRole('button', { name: /^Open menu$/ }).last().click();
        const menuText = await page.getByRole('dialog').innerText();
        await closeOverlays();
        const offered = /upgrade wallet|migrate|legacy/i.test(walletPage + '\n' + menuText);
        soft(!offered, 'migrate-bip39 is reachable from a fresh BIP39 wallet (wallet details or menu offer an upgrade)');
        skipped('migrate-bip39', g, offered ? 'REACHABLE: unexpected' : 'N/A, asserted unreachable: wallet details and the wallet menu offer no upgrade for a fresh BIP39 wallet');
        await page.getByRole('button', { name: /^Back/ }).first().click().catch(() => {});
    }
    await visit('account-picker', g, async () => { await menu('My accounts'); });
    await visit('account-details', g, async () => {
        await page.getByRole('main').getByRole('button', { name: /Account 1|Main/ }).first().click();
    });
    await visit('account-rename', g, async () => {
        await page.getByRole('main').getByRole('button', { name: /^Edit account|^Rename|^Edit/ }).first().click();
    });
    await visit('add-account', g, async () => { await menu('Add account'); });
    await visit('add-wallet', g, async () => { await menu('Add wallet'); });
    await visit('actions', g, async () => { await menu('All actions'); });
    for (const [ck, c] of Object.entries(CHAINS)) {
        await visit('sign-message-page', ck, async () => { await menu('Sign message'); await useChain(c.coin).catch(() => {}); });
    }
});

// Forms: every action, from the empty wallet, on each chain.
const FORMS = [
    { id: 'send', open: async (coin) => { await openSend(coin); }, submit: /^Send$/ },
    { id: 'multi-send', open: async (coin) => { await openSend(coin); await page.getByRole('radio', { name: /^Multi/ }).or(page.getByRole('tab', { name: /^Multi/ })).first().click(); }, submit: /^Send$/ },
    { id: 'wizard', open: async (coin) => { await menu('Create a token'); await discardDraft(); await useChain(coin); }, submit: /^Issue Token$/ },
    { id: 'sub-token', open: async (coin) => { await menu('Create a token'); await discardDraft(); await useChain(coin); await page.getByRole('button', { name: /^Token type|Named/ }).first().click(); await page.getByRole('option', { name: /sub/i }).first().click(); }, submit: /^Issue Token$/ },
    { id: 'mint', open: async (coin) => { await openAction('Mint'); await useChain(coin); }, submit: /^Mint$/ },
    // Fair mint lives only in All actions and only on Counterparty; on Dogeparty the entry is hidden by ruling.
    { id: 'fair-mint', open: async (coin) => { await activateChain(coin); await openAction('Fair mint'); }, submit: /^Fair Mint$/, fill: false, hiddenOn: 'dp' },
    { id: 'lock', open: async (coin) => { await openAction('Lock'); await useChain(coin); }, submit: /^Lock Token$/ },
    { id: 'reset-supply', open: async (coin) => { await openAction('Reset supply'); await useChain(coin); }, submit: /^Reset Supply$/ },
    { id: 'description', open: async (coin) => { await openAction('Update description'); await useChain(coin); }, submit: /^Update Description$/ },
    { id: 'transfer', open: async (coin) => { await openAction('Transfer ownership'); await useChain(coin); }, submit: /^Transfer Ownership$/ },
    { id: 'destroy', open: async (coin) => { await openAction('Destroy'); await useChain(coin); }, submit: /^Destroy$/ },
    { id: 'broadcast', open: async (coin) => { await menu('Broadcast'); await discardDraft(); await useChain(coin); }, submit: /^Announce$/ },
    { id: 'dividend', open: async (coin) => { await openAction('Pay dividend'); await useChain(coin); }, submit: /^Pay Dividend$/ },
    { id: 'sweep', open: async (coin) => { await openAction('Sweep address'); await useChain(coin); }, submit: /^Sweep$/ },
    { id: 'dispenser', open: async (coin) => { await menu('Create dispenser'); await discardDraft(); await useChain(coin); }, submit: /^Create Dispenser$/ },
    { id: 'create-order', open: async (coin) => { await menu('Create order'); await discardDraft(); await useChain(coin); }, submit: /^Place Order$/ },
    { id: 'advanced', open: async (coin) => { await menu('Advanced action'); await discardDraft(); await useChain(coin); }, submit: /^Sign Action$/, fill: false },
    { id: 'sign-psbt', open: async (coin) => { await menu('Sign transaction'); await useChain(coin).catch(() => {}); }, submit: /^Sign Transaction$/ },
    { id: 'verify-signature', open: async (coin) => { await menu('Verify signature'); await useChain(coin).catch(() => {}); }, submit: /^Verify Signature$/ },
    { id: 'sign-message', open: async (coin) => { await menu('Sign message'); await useChain(coin).catch(() => {}); }, submit: /^Sign Message$/, fill: false },
];

/** The Send form's "N available" figure must be the signing address's balance, which is 0 here. */
async function sendAvailableProblem(formId, c) {
    if (formId !== 'send' && formId !== 'multi-send' && formId !== 'buy-from-dispenser') return '';
    const text = await page.getByRole('main').innerText().catch(() => '');
    const m = text.match(/([\d,]*\.?\d+)\s+[A-Z]{2,6}\s+available/);
    if (m && Number(m[1].replace(/,/g, '')) > 0) return `available figure ${m[0]} on the ${c.key} Send form, but the signing address holds 0 (the watched address holds funds)`;
    return '';
}

for (const [ck, c] of Object.entries(CHAINS)) {
    test(`forms: every action refuses cleanly on ${c.key}`, async () => {
        test.setTimeout(900_000);
        const only = process.env.PW_ONLY_FORM;
        const reps = Number(process.env.PW_REPEAT || 1);
        const plan = FORMS.filter((x) => !only || x.id === only).flatMap((x) => Array.from({ length: reps }, (_, i) => ({ f: x, sfx: reps > 1 ? `-r${i + 1}` : '' })));
        for (const { f, sfx } of plan) {
            if (f.hiddenOn === ck) {
                // Assert the hidden entry stays out of All actions on this chain, on a catalogue that did load.
                await activateChain(c.coin, seenOwn[ck]);
                await menu('All actions');
                await page.waitForTimeout(1500);
                const main = page.getByRole('main');
                const loaded = await main.getByRole('button', { name: /^Mint/ }).count();
                const shown = await main.getByRole('button', { name: /^Fair mint/i }).count();
                const ok = loaded > 0 && shown === 0;
                const { file } = await shot(`${ck}-${f.id}-actions`);
                results.push({ screen: `form-${f.id}${sfx}`, chain: ck, status: ok ? 'PASS' : 'FAIL', bug: '', reason: ok ? `hidden on ${c.key} by ruling: All actions offers no Fair mint (asserted)` : (loaded ? `Fair mint is offered in All actions on ${c.key}` : 'All actions did not load'), shot: ok ? '' : file });
                continue;
            }
            let openFailure = '';
            let emptySend = false;
            try {
                // A form follows the wallet's active chain unless it has its own network control.
                const tryOpen = async () => {
                    await f.open(c.coin).catch((e) => { if (!/pinned to/.test(String(e.message))) throw e; });
                    await page.waitForTimeout(1500);
                    const text = await page.getByRole('main').innerText();
                    return /Nothing to send yet/.test(text) ? '' : (text.match(/Bitcoin|Dogecoin/) || [''])[0];
                };
                let shown = await tryOpen();
                if (shown && shown !== c.coin) { await activateChain(c.coin); shown = await tryOpen(); }
                if (shown && shown !== c.coin) openFailure = `form opened on ${shown}, not ${c.coin}`;
            } catch (e) { if (String(e.message) === 'EMPTY_SEND') { emptySend = true; } else if (/no network control/.test(String(e.message))) { /* network fixed by the form */ } else openFailure = `not reached: ${String(e.message || e).split('\n')[0].slice(0, 160)}`; }
            if (emptySend) {
                const receive = await page.getByRole('main').getByRole('button', { name: /^Receive$/ }).count();
                results.push({ screen: `form-${f.id}${sfx}`, chain: ck, status: receive ? 'PASS' : 'FAIL', bug: '', reason: receive ? 'clean refusal: Send page says "Nothing to send yet" and offers Receive' : 'empty Send page has no Receive control', shot: '' });
                continue;
            }
            const availability = await sendAvailableProblem(f.id, c);
            await expectRefusal(`form-${f.id}${sfx}`, ck, f.submit, { fill: f.fill !== false, extra: [openFailure, availability].filter(Boolean) });
        }
    });
}

test('dispenser close and buy forms on a watched address', async () => {
    test.setTimeout(600_000);
    // Code: DispenserDetail treats any held address, watch-only included, as an owner, so an owned dispenser offers
    // Refill and Close and never Buy. Close is therefore expected here and must refuse cleanly (no signer).
    await closeOverlays();
    await menu('Dispensers');
    await settle(3000);
    await page.getByText('My Dispensers', { exact: true }).first().click();
    await settle(3500);
    const owned = page.getByRole('main').getByRole('button').filter({ hasText: /FWSDLTHEMONC/ }).first();
    await owned.click({ timeout: 8000 });
    await settle(3500);
    await shot('cp-dispenser-owned');
    const buyOnOwned = await page.getByRole('main').getByRole('button', { name: /^Buy$/ }).count();
    soft(buyOnOwned === 0, 'an owned dispenser offers Buy');
    const closeRow = page.getByRole('button', { name: /^Close Stop sales/ });
    if (await closeRow.count()) {
        await closeRow.click();
        await page.waitForTimeout(2000);
        await expectRefusal('form-dispenser-close', 'cp', /^Close Dispenser$/, { fill: false });
    } else {
        results.push({ screen: 'form-dispenser-close', chain: 'cp', status: 'PASS', bug: '', reason: 'Close is absent on a watch-only owned dispenser (asserted)', shot: '' });
    }
    for (const [ck, c] of Object.entries(CHAINS)) {
        await closeOverlays();
        await openDispensersAll(ck === 'dp' ? /^Select XDP on Dogecoin/ : null);
        const stocked = page.getByRole('button', { name: /^Open .+ dispenser #\d+/ }).filter({ hasText: /\b[1-9][\d,]* of [\d,]+ left/ }).first();
        await stocked.click({ timeout: 10_000 });
        await settle(3500);
        const buy = page.getByRole('main').getByRole('button', { name: /^Buy$/ });
        if (!(await buy.count())) {
            results.push({ screen: 'form-buy-from-dispenser', chain: ck, status: 'FAIL', bug: '', reason: 'no Buy control on a third-party dispenser', shot: path.join(OUT, slug(ck + '-dispenser-buy.png')) });
            await shot(ck + '-dispenser-buy');
            continue;
        }
        await expectRefusal('form-buy-from-dispenser', ck, /^Buy$/, { fill: false, extra: [await sendAvailableProblem('buy-from-dispenser', c)].filter(Boolean) });
    }
});

test('sign message then verify: valid, then invalid after one character changes', async () => {
    test.setTimeout(300_000);
    const message = 'PartyWallet sweep proof';
    await menu('Sign message');
    await page.waitForTimeout(2000);
    const own = seenOwn.dp;
    await page.locator('textarea').first().fill(message);
    await page.getByRole('main').getByRole('button', { name: /^Sign Message$/ }).click();
    await page.waitForTimeout(2500);
    const pw = page.locator('input[type="password"]').first();
    if (await pw.count()) {
        await pw.fill('e2epassword1234');
        await page.getByRole('button', { name: /^(Sign|Confirm|Unlock|Continue)/ }).last().click();
        await page.waitForTimeout(2500);
    }
    const sigText = await page.locator('main').innerText();
    const sig = (sigText.match(/[A-Za-z0-9+/=]{80,}/) || [])[0] || await page.locator('main textarea').last().inputValue().catch(() => '');
    fs.writeFileSync(path.join(OUT, 'sign-message-result.txt'), `own=${own} sigLength=${sig.length}`);
    await shot('sign-message-signed');
    if (!soft(sig.length > 40, 'sign message: no signature appeared after signing')) return;
    const verify = async (text, network) => {
        await menu('Verify signature');
        await page.waitForTimeout(1500);
        await page.getByRole('button', { name: /^Network: / }).click().catch(() => {});
        await page.getByRole('dialog').getByRole('button', { name: `Select ${network}` }).click().catch(() => {});
        await page.locator('#verify-address').fill(own);
        await page.locator('textarea').nth(0).fill(text);
        await page.locator('textarea').nth(1).fill(sig);
        await page.getByRole('main').getByRole('button', { name: /^Verify Signature$/ }).click();
        await page.waitForTimeout(3000);
        return (await page.locator('main').innerText());
    };
    const good = await verify(message, 'Dogecoin');
    await shot('verify-valid');
    soft(/valid/i.test(good) && !/\binvalid\b|not valid|does not match/i.test(good), 'verify signature: did not say valid for the signed message');
    const bad = await verify(message.replace('Party', 'Parta'), 'Dogecoin');
    await shot('verify-invalid');
    soft(/invalid|not valid|does not match|failed/i.test(bad), 'verify signature: did not say invalid after one character changed');
});

test('final: every visible view was reached and only known app bugs fail', async () => {
    const reached = new Set(results.map((r) => r.screen.replace(/-open$/, '').replace(/^form-/, '').replace(/ \(.*\)$/, '')));
    reached.add('sign-message');
    const missing = PARTY_VISIBLE_VIEW_IDS.filter((v) => !reached.has(v));
    fs.writeFileSync(path.join(OUT, 'missing-views.txt'), missing.join('\n'));
    const failed = results.filter((r) => r.status === 'FAIL').map((r) => `${r.screen} [${r.chain}]: ${r.reason}`);
    const count = (st) => results.filter((r) => r.status === st).length;
    const stillBroken = new Set(results.filter((r) => r.status === 'KNOWN').flatMap((r) => r.bug.split('+')));
    const lines = [
        `screens: ${results.length}  PASS ${count('PASS')}  KNOWN ${count('KNOWN')}  N/A ${count('N/A')}  FAIL ${count('FAIL')}`,
        ...KNOWN_BUGS.map((k) => `${k.id} ${stillBroken.has(k.id) ? 'REPRODUCES' : 'no longer reproduces'}: ${k.title}`),
        ...results.filter((r) => r.status === 'KNOWN').map((r) => `  ${r.bug} ${r.screen} [${r.chain}]`),
        ...results.filter((r) => r.status === 'N/A').map((r) => `  N/A ${r.screen} [${r.chain}]: ${r.reason}`),
    ];
    fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n'));
    console.log(lines.join('\n'));
    expect(problems, 'API spot-check or proof steps that failed').toEqual([]);
    expect(failed, 'screens or forms that failed (not a known app bug)').toEqual([]);
    expect(missing, 'visible views never opened by the sweep').toEqual([]);
});
