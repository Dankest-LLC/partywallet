// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Playwright fixture for the PartyWallet regtest form suite.
//
// Per test file it makes a fresh key, creates a wallet in the UI and points the Servers rows
// at the shim; each chain is funded and imported only when the file first uses its protocol.
// The wallet's page lives in its own context and is shared by the tests of that file.
// Fail-loud: a console error, a page error or banned visible text during a test fails it.
import { test as base, expect } from '@playwright/test';
import * as chain from './chain.js';
import * as ui from './ui.js';
import { PORTS, SERVER_ROWS, WALLET_DEFAULT_ORIGINS } from './venue.js';

export { expect, chain, ui };

// Visible text no PartyWallet screen may show.
export const BANNED_TEXT = /x\s?chain|litecoin/i;

const SHIM_FOR_DEFAULT = {
    'http://127.0.0.1:24000': `http://127.0.0.1:${PORTS.shimCp}`,
    'http://127.0.0.1:24005': `http://127.0.0.1:${PORTS.shimXdp}`,
    'http://127.0.0.1:28335': `http://127.0.0.1:${PORTS.shimDoge}`,
};
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Per-protocol facts the specs and assertions share. */
function protocols(key) {
    return {
        counterparty: {
            name: 'Counterparty', coin: 'bitcoin', native: 'BTC', token: 'XCP', address: key.btcAddress,
            mineAndSync: chain.mineBtcAndSync, recipient: () => chain.freshRecipient().btcAddress,
        },
        dogeparty: {
            name: 'Dogeparty', coin: 'dogecoin', native: 'DOGE', token: 'XDP', address: key.dogeAddress,
            mineAndSync: chain.mineDogeAndSync, recipient: () => chain.freshRecipient().dogeAddress,
        },
    };
}

// Page-side watcher: report any visible text matching the banned pattern to the test.
export function installBannedTextWatcher({ source, flags }) {
    const pattern = new RegExp(source, flags.includes('g') ? flags : `${flags}g`);
    const seen = new Set();
    let queued = false;
    const scan = () => {
        queued = false;
        const text = document.body?.innerText || '';
        for (const m of text.matchAll(pattern)) {
            const snippet = text.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ');
            if (seen.has(snippet)) continue;
            seen.add(snippet);
            window.__pwBannedText?.(location.href, snippet);
        }
    };
    const queue = () => { if (!queued) { queued = true; setTimeout(scan, 150); } };
    new MutationObserver(queue).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    document.addEventListener('DOMContentLoaded', queue);
}

async function openSession(browser, file) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const log = { console: [], pageErrors: [], banned: [], blocked: [], defaultHits: [], broadcasts: [], requests: [] };
    const session = { file, context, page, log, setupDone: false };

    // Keep every request on this machine; answer the regtest defaults (used before the
    // Servers rows are saved) through the shim so they do not log refused connections.
    await context.route('**/*', async (route) => {
        const url = route.request().url();
        let parsed;
        try { parsed = new URL(url); } catch { await route.fallback(); return; }
        if (!/^https?:$/.test(parsed.protocol)) { await route.fallback(); return; }
        const shim = SHIM_FOR_DEFAULT[parsed.origin];
        if (shim) {
            log.defaultHits.push({ url, afterSetup: session.setupDone });
            log.requests.push({ at: Date.now(), ms: 0, status: 'default-endpoint', size: -1, url });
            const response = await route.fetch({ url: shim + parsed.pathname + parsed.search }).catch(() => null);
            if (response) await route.fulfill({ response });
            else await route.abort('connectionrefused');
            return;
        }
        if (LOCAL_HOSTS.has(parsed.hostname)) { await route.fallback(); return; }
        log.blocked.push(url);
        log.requests.push({ at: Date.now(), ms: 0, status: 'blocked', size: -1, url });
        await route.abort('blockedbyclient');
    });

    await context.exposeFunction('__pwBannedText', (href, snippet) => { log.banned.push({ href, snippet, at: Date.now() }); });
    await context.addInitScript(installBannedTextWatcher, { source: BANNED_TEXT.source, flags: BANNED_TEXT.flags });
    // The chain moves under these specs; every load marks the saved wallet reads stale.
    await context.addInitScript(() => { try { localStorage.setItem('xc:balanceCache:staleAt', String(Date.now())); } catch { /* none */ } });

    page.on('console', (m) => {
        if (m.type() !== 'error') return;
        log.console.push({ text: m.text(), url: m.location()?.url || '', at: Date.now() });
    });
    page.on('pageerror', (e) => { log.pageErrors.push({ text: String(e?.stack || e), at: Date.now() }); });
    // Protocol and node traffic through the shim, kept as evidence for failures.
    const shimOrigins = [SERVER_ROWS.counterparty, SERVER_ROWS.dogeparty, SERVER_ROWS.dogecoinNode].map((u) => new URL(u).origin);
    const started = new Map();
    page.on('request', (req) => { started.set(req, Date.now()); });
    page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) log.requests.push({ at: Date.now(), ms: 0, status: 'navigated', size: -1, url: frame.url() });
    });
    const recordRequest = (req, status, size) => {
        let origin;
        try { origin = new URL(req.url()).origin; } catch { return; }
        if (!shimOrigins.includes(origin) || req.method() === 'OPTIONS') return;
        const at = started.get(req) ?? Date.now();
        started.delete(req);
        const method = (/"method":\s*"([a-z_]+)"/.exec(req.postData() || '') || [])[1];
        log.requests.push({ at, ms: Date.now() - at, status, size, url: req.url(), method });
    };
    page.on('requestfinished', async (req) => {
        const res = await req.response().catch(() => null);
        const body = res ? await res.body().catch(() => null) : null;
        recordRequest(req, res?.status() ?? 0, body?.length ?? -1);
    });
    page.on('requestfailed', (req) => recordRequest(req, `failed ${req.failure()?.errorText ?? ''}`, -1));
    page.on('response', async (res) => {
        const req = res.request();
        if (req.method() !== 'POST') return;
        const url = res.url();
        const body = req.postData() || '';
        let coin = null;
        if (url.startsWith(SERVER_ROWS.counterparty) && /\/v2\/bitcoin\/transactions/.test(url)) coin = 'bitcoin';
        else if (url.startsWith(SERVER_ROWS.dogecoinNode) && /"sendrawtransaction"/.test(body)) coin = 'dogecoin';
        else if (/"sendrawtransaction"|\/v2\/bitcoin\/transactions/.test(url + body)) coin = 'unexpected-endpoint';
        if (!coin) return;
        let txid = null;
        let text = '';
        try { text = await res.text(); txid = JSON.parse(text).result ?? null; } catch { /* recorded raw */ }
        log.broadcasts.push({ coin, url, status: res.status(), txid: typeof txid === 'string' ? txid : null, body: text.slice(0, 300), at: Date.now() });
    });

    const key = chain.freshKey();
    session.key = key;
    session.protocols = protocols(key);
    session.funding = {};
    session.chainsReady = new Map();

    await ui.onboardToRegtest(page, { walletName: `PW ${chain.randomAssetName('').slice(0, 6)}` });
    await ui.pointServersAtShim(page, SERVER_ROWS);
    session.setupDone = true;
    return session;
}

/** Funding per file and chain, in whole coins; a file overrides any of it with partyFunding. */
export const DEFAULT_FUNDING = Object.freeze({ btcEach: 1, btcCount: 3, xcp: 3, dogeEach: 1000, dogeCount: 3, xdp: 1 });

/**
 * Fund this file's key on one protocol's chain and import it into the wallet, once per file.
 * Dogeparty funding runs under the venue lease (PW_REGTEST_XDP_LOCK) so parallel runs stay serial.
 */
function ensureChain(session, protocol) {
    if (!session.protocols[protocol]) throw new Error(`unknown protocol "${protocol}"; use one of ${Object.keys(session.protocols).join(', ')}`);
    if (!session.chainsReady.has(protocol)) {
        const { key, page } = session;
        const f = { ...DEFAULT_FUNDING, ...session.fundingOptions };
        const ready = (async () => {
            if (protocol === 'counterparty') {
                session.funding.bitcoin = await chain.fundBitcoinSide(key.btcAddress, { btcEach: f.btcEach, btcCount: f.btcCount, xcp: f.xcp });
                await ui.importKey(page, { coin: 'bitcoin', wif: key.btcWif, addressType: 'P2WPKH' });
                await ui.makeAddressActive(page, key.btcAddress);
            } else {
                // Every Dogecoin mine of the harness runs here, under the lease: one block first,
                // because an idle regtest chain leaves Dogeparty stalled.
                session.funding.dogecoin = await chain.withXdpLease(`fixture-${PORTS.web}`, async () => {
                    await chain.mineDogeAndSync();
                    return chain.fundDogecoinSide(key.dogeAddress, { dogeEach: f.dogeEach, dogeCount: f.dogeCount, xdp: f.xdp });
                });
                await ui.importKey(page, { coin: 'dogecoin', wif: key.btcWif });
                await ui.makeAddressActive(page, key.dogeAddress);
            }
        })();
        session.chainsReady.set(protocol, ready);
        ready.catch(() => session.chainsReady.delete(protocol));
    }
    return session.chainsReady.get(protocol);
}

/**
 * Named PartyWallet behaviours the suite tolerates instead of failing on, each matched to
 * exact URLs. Every tolerated hit is counted on the test as a "tolerated" annotation.
 */
export const TOLERATED = Object.freeze([{
    id: 'PW-PENDING-404',
    description: 'after a Counterparty broadcast the wallet polls /v2/transactions/<txid>, which 404s until the block is mined, and each 404 logs a console error',
    match(c, log) {
        if (!/^Failed to load resource: the server responded with a status of 404\b/.test(c.text)) return false;
        let u;
        try { u = new URL(c.url); } catch { return false; }
        const m = /^\/v2\/transactions\/([0-9a-f]{64})$/.exec(u.pathname);
        return u.origin === new URL(SERVER_ROWS.counterparty).origin && !!m && log.broadcasts.some((b) => b.txid === m[1]);
    },
}]);

function failures(session, since, extra = [], tolerated = {}) {
    const { log } = session;
    const out = [];
    const blocked = new Set(log.blocked);
    for (const c of log.console.filter((x) => x.at >= since)) {
        // The one console error the harness itself causes: a load it blocked to keep the run off the network.
        if (/^Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/.test(c.text) && blocked.has(c.url)) continue;
        const named = [...TOLERATED, ...extra].find((t) => t.match(c, log));
        if (named) { tolerated[named.id] = (tolerated[named.id] ?? 0) + 1; continue; }
        out.push(`console error: ${c.text}${c.url ? ` (${c.url})` : ''}`);
    }
    for (const e of log.pageErrors.filter((x) => x.at >= since)) out.push(`page error: ${e.text.slice(0, 400)}`);
    for (const b of log.banned.filter((x) => x.at >= since)) out.push(`banned text on screen at ${b.href}: "${b.snippet}"`);
    for (const d of log.defaultHits.filter((x) => x.afterSetup)) out.push(`request to a default endpoint after the Servers rows were saved: ${d.url}`);
    for (const b of log.broadcasts.filter((x) => x.at >= since && (x.coin === 'unexpected-endpoint' || x.status !== 200))) {
        out.push(`broadcast ${b.status} at ${b.url}: ${b.body}`);
    }
    return out;
}

export const test = base.extend({
    // Chains a file sets up before its first test, e.g. test.use({ partyChains: ['counterparty'] }).
    // Any other chain is set up on first party.openForm(..., protocol) or party.useChain(protocol).
    partyChains: [[], { option: true }],
    // Per-file funding in whole coins, merged over DEFAULT_FUNDING, e.g. test.use({ partyFunding: { xcp: 20 } }).
    partyFunding: [{}, { option: true }],

    partyHolder: [async ({}, use) => {
        const holder = { session: null };
        await use(holder);
        await holder.session?.context.close().catch(() => {});
    }, { scope: 'worker' }],

    party: async ({ browser, partyHolder, partyChains, partyFunding }, use, testInfo) => {
        const since = Date.now();
        if (partyHolder.session?.file !== testInfo.file) {
            await partyHolder.session?.context.close().catch(() => {});
            partyHolder.session = null;
            partyHolder.session = await openSession(browser, testInfo.file);
        }
        const session = partyHolder.session;
        session.fundingOptions = partyFunding;
        for (const protocol of partyChains) await ensureChain(session, protocol);
        const broadcastMark = () => session.log.broadcasts.length;
        const api = {
            page: session.page,
            key: session.key,
            funding: session.funding,
            protocols: session.protocols,
            log: session.log,
            /** Click a form's submit button, approve the confirm screen, return the broadcast txid. */
            async submitAndApprove(buttonName, coin) {
                const mark = broadcastMark();
                await session.page.getByRole('main').getByRole('button', { name: buttonName, exact: true }).last().click();
                const confirmText = await ui.approveConfirm(session.page);
                await expect.poll(() => session.log.broadcasts.slice(mark).find((b) => b.coin === coin && b.txid)?.txid ?? null,
                    { message: `no ${coin} broadcast was captured after approval`, timeout: 120_000 }).not.toBeNull();
                const hit = session.log.broadcasts.slice(mark).find((b) => b.coin === coin && b.txid);
                return { txid: hit.txid, confirmText };
            },
            /**
             * Open a primary-navigation form (Send, ...) signing from this file's key on one protocol.
             * A form that opens on its empty state despite a funded key is recorded on the test.
             */
            async openForm(section, protocol) {
                await ensureChain(session, protocol);
                const p = session.protocols[protocol];
                await ui.openFormAs(session.page, section, {
                    coin: p.coin,
                    address: p.address,
                    onEmptyState: (attempt) => {
                        testInfo.annotations.push({ type: 'PW-EMPTY-STATE', description: `${section} opened on "Nothing to send yet" for funded ${p.address} (attempt ${attempt})` });
                        console.log(`[party-regtest] PW-EMPTY-STATE: ${section} showed "Nothing to send yet" for funded ${p.address} (attempt ${attempt})`);
                    },
                });
                return p;
            },
            /** Fund and import this file's key on a protocol's chain now (openForm does it on first use). */
            async useChain(protocol) {
                await ensureChain(session, protocol);
                return session.protocols[protocol];
            },
            /** Protocol traffic and console errors since a time, one line each, for failure evidence. */
            requestsSince(t0) {
                const rows = [
                    ...session.log.requests.filter((r) => r.at >= t0).map((r) => ({ at: r.at, line: `REQ ${r.status} ${r.ms}ms ${r.size}B ${r.method ? `${r.method} ` : ''}${r.url}` })),
                    ...session.log.console.filter((c) => c.at >= t0).map((c) => ({ at: c.at, line: `CONSOLE ${c.text} ${c.url}` })),
                ].sort((a, b) => a.at - b.at);
                return rows.map((r) => `${new Date(r.at).toISOString().slice(11, 23)} ${r.line}`);
            },
            /** Fail now if anything fail-loud has happened since the test began. */
            expectClean() {
                const found = failures(session, since, extra);
                expect(found, 'fail-loud checks').toEqual([]);
            },
            /**
             * Tolerate, for this test only, console errors from a named PartyWallet bug that
             * match `match(entry)` (entry: { text, url }). Hits are counted on the test.
             */
            tolerate(id, description, match) {
                extra.push({ id, description, match: (c) => match(c) });
            },
        };
        const extra = [];
        await use(api);
        // Give the page watcher one more scan of the final screen before judging.
        await session.page.waitForTimeout(400);
        const tolerated = {};
        const found = failures(session, since, extra, tolerated);
        for (const [id, count] of Object.entries(tolerated)) {
            const named = [...TOLERATED, ...extra].find((t) => t.id === id);
            testInfo.annotations.push({ type: 'tolerated', description: `${id} x${count}: ${named.description}` });
            console.log(`[party-regtest] tolerated ${id} x${count} in "${testInfo.title}"`);
        }
        if (found.length) {
            await testInfo.attach('fail-loud.txt', { body: found.join('\n'), contentType: 'text/plain' });
            throw new Error(`fail-loud checks found ${found.length} problem(s):\n${found.join('\n')}`);
        }
    },
});
