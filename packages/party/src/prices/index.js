// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
const KRAKEN_TICKER = 'https://api.kraken.com/0/public/Ticker';
const KRAKEN_OHLC = 'https://api.kraken.com/0/public/OHLC';

export const PARTY_SPOT_TTL_MS = 60_000;
export const PARTY_CHART_TTL_MS = 15 * 60_000;
export const PARTY_BACKOFF_MIN_MS = 60_000;
export const PARTY_BACKOFF_MAX_MS = 15 * 60_000;

const KRAKEN_PAIR_BY_ID = Object.freeze({
    bitcoin: 'XBTUSD',
    dogecoin: 'DOGEUSD',
});

const KRAKEN_RESULT_BY_ID = Object.freeze({
    bitcoin: 'BTC/USD',
    dogecoin: 'DOGE/USD',
});

const KRAKEN_PAIRS = Object.freeze(Object.values(KRAKEN_PAIR_BY_ID));

/** @type {WeakMap<typeof fetch, PartyPriceState>} */
let priceStates = new WeakMap();
/** @type {WeakMap<typeof fetch, typeof fetch>} */
let partyFetchOrigins = new WeakMap();

/**
 * @typedef {object} PartySpotRow
 * @property {number} price
 * @property {number | null} marketCap
 * @property {number | null} change24hPct
 * @property {'coingecko' | 'kraken'} source
 * @property {number} fetchedAt
 * @property {boolean} [stale]
 */

/**
 * @typedef {object} SpotBatch
 * @property {Set<string>} ids
 * @property {typeof fetch} fetchImpl
 * @property {() => number} now
 * @property {Promise<void>} promise
 * @property {boolean} started
 */

/**
 * @typedef {object} PartyChartResult
 * @property {Array<[number, number]>} points
 * @property {number} fetchedAt
 * @property {boolean} [stale]
 */

/**
 * @typedef {object} PartyPriceState
 * @property {Map<string, { row: PartySpotRow, fetchedAt: number }>} spotCache
 * @property {Map<string, { points: Array<[number, number]>, fetchedAt: number }>} chartCache
 * @property {Map<string, SpotBatch>} spotBatches
 * @property {Map<string, Promise<PartyChartResult>>} chartRefreshes
 * @property {Map<string, number>} chartFallbackBackoffs
 * @property {Set<string>} chartWarnings
 * @property {number} failureCount
 * @property {number} retryAt
 */

function stateFor(fetchImpl) {
    let state = priceStates.get(fetchImpl);
    if (!state) {
        state = {
            spotCache: new Map(),
            chartCache: new Map(),
            spotBatches: new Map(),
            chartRefreshes: new Map(),
            chartFallbackBackoffs: new Map(),
            chartWarnings: new Set(),
            failureCount: 0,
            retryAt: 0,
        };
        priceStates.set(fetchImpl, state);
    }
    return state;
}

function positiveNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
}

function finiteNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function spotKey(id, currency) {
    return `${id}|${currency}`;
}

function chartKey(id, currency, days) {
    return `${id}|${currency}|${days}`;
}

function inBackoff(state, nowMs) {
    return nowMs >= 0 && nowMs < state.retryAt;
}

function recordFailure(state, nowMs) {
    state.failureCount += 1;
    const delay = Math.min(PARTY_BACKOFF_MAX_MS, PARTY_BACKOFF_MIN_MS * (2 ** (state.failureCount - 1)));
    state.retryAt = nowMs + delay;
}

function recordSuccess(state) {
    state.failureCount = 0;
    state.retryAt = 0;
}

function abortError(signal) {
    if (signal?.reason) return signal.reason;
    if (typeof DOMException === 'function') return new DOMException('The request was cancelled.', 'AbortError');
    return Object.assign(new Error('The request was cancelled.'), { name: 'AbortError' });
}

function throwIfAborted(signal) {
    if (signal?.aborted) throw abortError(signal);
}

async function readJson(fetchImpl, url) {
    const response = await fetchImpl(url, { headers: { Accept: 'application/json' } });
    if (!response?.ok) {
        const error = new Error(`HTTP ${Number(response?.status) || 0}`);
        error.status = Number(response?.status) || 0;
        throw error;
    }
    return response.json();
}

function cachedSpotRows(state, ids, currency, nowMs) {
    const rows = {};
    for (const id of ids) {
        const hit = state.spotCache.get(spotKey(id, currency));
        if (!hit) continue;
        const stale = nowMs - hit.fetchedAt < 0 || nowMs - hit.fetchedAt > PARTY_SPOT_TTL_MS;
        rows[id] = { ...hit.row, ...(stale ? { stale: true } : {}) };
    }
    return rows;
}

function allFresh(ids, rows) {
    return ids.every((id) => rows[id] && rows[id].stale !== true);
}

async function fetchKrakenFallback(state, fetchImpl, ids, currency, nowMs) {
    const updated = new Set();
    if (currency !== 'usd') return updated;
    const supported = ids.filter((id) => KRAKEN_PAIR_BY_ID[id]);
    if (supported.length === 0) return updated;
    const url = new URL(KRAKEN_TICKER);
    url.searchParams.set('pair', supported.map((id) => KRAKEN_PAIR_BY_ID[id]).join(','));
    url.searchParams.set('assetVersion', '1');
    try {
        const json = await readJson(fetchImpl, url.href);
        if (Array.isArray(json?.error) && json.error.length > 0) return updated;
        for (const id of supported) {
            const price = positiveNumber(json?.result?.[KRAKEN_RESULT_BY_ID[id]]?.c?.[0]);
            if (price === null) continue;
            const row = {
                price,
                marketCap: null,
                change24hPct: null,
                source: 'kraken',
                fetchedAt: nowMs,
            };
            state.spotCache.set(spotKey(id, currency), { row, fetchedAt: nowMs });
            updated.add(id);
        }
    } catch {
        // Keep any last good observation when both public sources fail.
    }
    return updated;
}

async function runSpotBatch(state, currency, batch) {
    batch.started = true;
    const nowMs = batch.now();
    const ids = [...batch.ids].sort();
    if (inBackoff(state, nowMs)) return;
    const url = new URL(`${COINGECKO_BASE}/simple/price`);
    url.searchParams.set('ids', ids.join(','));
    url.searchParams.set('vs_currencies', currency);
    url.searchParams.set('include_market_cap', 'true');
    url.searchParams.set('include_24hr_change', 'true');
    try {
        const json = await readJson(batch.fetchImpl, url.href);
        const missing = [];
        const candidates = new Map();
        for (const id of ids) {
            const raw = json?.[id];
            const price = positiveNumber(raw?.[currency]);
            if (price === null) {
                missing.push(id);
                continue;
            }
            const row = {
                price,
                marketCap: finiteNumber(raw?.[`${currency}_market_cap`]),
                change24hPct: finiteNumber(raw?.[`${currency}_24h_change`]),
                source: 'coingecko',
                fetchedAt: nowMs,
            };
            candidates.set(id, row);
        }
        if (missing.length === 0) {
            for (const [id, row] of candidates) {
                state.spotCache.set(spotKey(id, currency), { row, fetchedAt: nowMs });
            }
            recordSuccess(state);
            return;
        }
        recordFailure(state, nowMs);
        const fallbackIds = await fetchKrakenFallback(state, batch.fetchImpl, missing, currency, nowMs);
        if (missing.every((id) => fallbackIds.has(id))) {
            for (const [id, row] of candidates) {
                state.spotCache.set(spotKey(id, currency), { row, fetchedAt: nowMs });
            }
        }
    } catch (error) {
        recordFailure(state, nowMs);
        if (!error?.status || error.status === 429 || error.status >= 500) {
            await fetchKrakenFallback(state, batch.fetchImpl, ids, currency, nowMs);
        }
        if (!ids.some((id) => state.spotCache.has(spotKey(id, currency)))) throw error;
    }
}

function makeSpotBatch(state, currency, fetchImpl, now) {
    /** @type {SpotBatch} */
    const batch = {
        ids: new Set(),
        fetchImpl,
        now,
        promise: Promise.resolve(),
        started: false,
    };
    batch.promise = Promise.resolve()
        .then(() => runSpotBatch(state, currency, batch))
        .finally(() => {
            if (state.spotBatches.get(currency) === batch) state.spotBatches.delete(currency);
        });
    state.spotBatches.set(currency, batch);
    return batch;
}

/**
 * Batch all spot callers in the current turn and share the resulting request.
 *
 * @param {{ fetch: typeof fetch, ids: string[], fiatCurrency?: string,
 *           now?: () => number, signal?: AbortSignal }} options
 * @returns {Promise<Record<string, PartySpotRow>>}
 */
export async function fetchPartySpotPrices({
    fetch: fetchImpl,
    ids,
    fiatCurrency = 'usd',
    now = () => Date.now(),
    signal,
}) {
    if (typeof fetchImpl !== 'function') throw new Error('fetchPartySpotPrices: fetch is required');
    const state = stateFor(fetchImpl);
    const currency = String(fiatCurrency).trim().toLowerCase();
    const wanted = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id))];
    if (wanted.length === 0) return {};
    throwIfAborted(signal);
    const nowMs = now();
    let rows = cachedSpotRows(state, wanted, currency, nowMs);
    if (allFresh(wanted, rows) || inBackoff(state, nowMs)) return rows;

    let batch = state.spotBatches.get(currency);
    if (batch?.started) {
        await batch.promise;
        throwIfAborted(signal);
        rows = cachedSpotRows(state, wanted, currency, now());
        if (allFresh(wanted, rows) || inBackoff(state, now())) return rows;
        batch = null;
    }
    if (!batch) batch = makeSpotBatch(state, currency, fetchImpl, now);
    for (const id of wanted) batch.ids.add(id);
    await batch.promise;
    throwIfAborted(signal);
    return cachedSpotRows(state, wanted, currency, now());
}

export async function fetchPartyFiatRates({
    fetch: fetchImpl,
    chainCoins,
    idByCoin,
    fiatCurrency,
    now,
    signal,
}) {
    const currency = String(fiatCurrency).toLowerCase();
    const ids = chainCoins.map((coin) => idByCoin[coin]).filter(Boolean);
    const rows = await fetchPartySpotPrices({
        fetch: fetchImpl,
        ids,
        fiatCurrency: currency,
        now,
        signal,
    });
    const rates = {};
    for (const coin of chainCoins) {
        const row = rows[idByCoin[coin]];
        if (row?.stale !== true && Number.isFinite(row?.price) && row.price > 0) {
            rates[coin] = { rate: row.price, source: row.source };
        }
    }
    return rates;
}

export async function fetchPartyTokenPrice({
    fetch: fetchImpl,
    chainCoin,
    tick,
    fiatCurrency,
    now,
    signal,
}) {
    if (chainCoin !== 'bitcoin' || tick !== 'XCP') return null;
    try {
        const rows = await fetchPartySpotPrices({
            fetch: fetchImpl,
            ids: ['counterparty'],
            fiatCurrency: String(fiatCurrency).toLowerCase(),
            now,
            signal,
        });
        const row = rows.counterparty;
        return row?.stale !== true && Number.isFinite(row?.price) && row.price > 0 ? row : null;
    } catch (error) {
        if (signal?.aborted) throw error;
        return null;
    }
}

function normalizePoints(value) {
    if (!Array.isArray(value)) return [];
    const points = value
        .filter((point) => Array.isArray(point) && point.length >= 2)
        .map((point) => [point[0], point[1]])
        .filter(([timestamp, price]) => Number.isFinite(timestamp) && Number.isFinite(price) && price > 0)
        .sort((a, b) => a[0] - b[0]);
    return points.filter(([timestamp], index) => index === 0 || timestamp > points[index - 1][0]);
}

function krakenChartInterval(days) {
    return Number(days) <= 30 ? 60 : 1440;
}

function krakenChartPoints(json, days) {
    if (Array.isArray(json?.error) && json.error.length > 0) return [];
    const candles = Object.entries(json?.result || {})
        .find(([name, value]) => name !== 'last' && Array.isArray(value))?.[1];
    if (!Array.isArray(candles)) return [];
    const points = normalizePoints(candles.map((candle) => [
        Number(candle?.[0]) * 1000,
        Number(candle?.[4]),
    ]));
    if (points.length === 0) return points;
    const windowMs = Number(days) * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(windowMs) || windowMs <= 0) return points;
    const firstTimestamp = points[points.length - 1][0] - windowMs;
    return points.filter(([timestamp]) => timestamp >= firstTimestamp);
}

async function fetchKrakenChartFallback(state, fetchImpl, id, currency, days, nowMs) {
    if (currency !== 'usd' || !KRAKEN_PAIR_BY_ID[id]) return null;
    const url = new URL(KRAKEN_OHLC);
    url.searchParams.set('pair', KRAKEN_PAIR_BY_ID[id]);
    url.searchParams.set('interval', String(krakenChartInterval(days)));
    try {
        const json = await readJson(fetchImpl, url.href);
        const points = krakenChartPoints(json, days);
        if (points.length === 0) return null;
        const result = { points, fetchedAt: nowMs };
        state.chartCache.set(chartKey(id, currency, days), result);
        return result;
    } catch {
        return null;
    }
}

function warnChartFailure(state, key, id) {
    if (state.chartWarnings.has(key)) return;
    state.chartWarnings.add(key);
    console.warn(`[PartyWallet prices] chart unavailable for ${id}`); // eslint-disable-line no-console
}

/**
 * Cache and share a CoinGecko market chart request.
 *
 * @param {{ fetch: typeof fetch, id: string, fiatCurrency?: string,
 *           days?: number, now?: () => number, signal?: AbortSignal }} options
 * @returns {Promise<PartyChartResult>}
 */
export async function fetchPartyMarketChart({
    fetch: fetchImpl,
    id,
    fiatCurrency = 'usd',
    days = 7,
    now = () => Date.now(),
    signal,
}) {
    if (typeof fetchImpl !== 'function') throw new Error('fetchPartyMarketChart: fetch is required');
    const state = stateFor(fetchImpl);
    throwIfAborted(signal);
    const currency = String(fiatCurrency).trim().toLowerCase();
    const key = chartKey(id, currency, days);
    const nowMs = now();
    const cached = state.chartCache.get(key);
    if (cached && nowMs - cached.fetchedAt >= 0 && nowMs - cached.fetchedAt <= PARTY_CHART_TTL_MS) {
        return { points: cached.points, fetchedAt: cached.fetchedAt };
    }
    if (inBackoff(state, nowMs)) {
        if (cached) return { points: cached.points, fetchedAt: cached.fetchedAt, stale: true };
        if (state.chartFallbackBackoffs.get(key) !== state.retryAt) {
            state.chartFallbackBackoffs.set(key, state.retryAt);
            const fallback = await fetchKrakenChartFallback(
                state, fetchImpl, id, currency, days, nowMs,
            );
            if (fallback) return fallback;
            if (!signal?.aborted) warnChartFailure(state, key, id);
        }
        throw new Error('CoinGecko price requests are backing off');
    }
    let refresh = state.chartRefreshes.get(key);
    if (!refresh) {
        state.chartFallbackBackoffs.delete(key);
        state.chartWarnings.delete(key);
        refresh = (async () => {
            const url = new URL(`${COINGECKO_BASE}/coins/${encodeURIComponent(id)}/market_chart`);
            url.searchParams.set('vs_currency', currency);
            url.searchParams.set('days', String(days));
            try {
                const json = await readJson(fetchImpl, url.href);
                const points = normalizePoints(json?.prices);
                const fetchedAt = now();
                if (points.length === 0) {
                    recordFailure(state, fetchedAt);
                    state.chartFallbackBackoffs.set(key, state.retryAt);
                    const fallback = await fetchKrakenChartFallback(
                        state, fetchImpl, id, currency, days, fetchedAt,
                    );
                    if (fallback) return fallback;
                    warnChartFailure(state, key, id);
                    return { points, fetchedAt };
                }
                state.chartCache.set(key, { points, fetchedAt });
                recordSuccess(state);
                return { points, fetchedAt };
            } catch (error) {
                const failedAt = now();
                recordFailure(state, failedAt);
                state.chartFallbackBackoffs.set(key, state.retryAt);
                const fallback = !error?.status || error.status === 429 || error.status >= 500
                    ? await fetchKrakenChartFallback(
                        state, fetchImpl, id, currency, days, failedAt,
                    )
                    : null;
                if (fallback) return fallback;
                if (!signal?.aborted) warnChartFailure(state, key, id);
                throw error;
            }
        })().finally(() => {
            if (state.chartRefreshes.get(key) === refresh) state.chartRefreshes.delete(key);
        });
        state.chartRefreshes.set(key, refresh);
    }
    const result = await refresh;
    throwIfAborted(signal);
    return result;
}

export function isPartyPriceSourceUrl(value) {
    let url;
    try {
        url = new URL(String(value));
    } catch {
        return false;
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return false;
    const endpoint = url.origin + url.pathname;
    const params = [...url.searchParams];
    if (endpoint === KRAKEN_TICKER) {
        if (params.length !== 2 || url.searchParams.get('assetVersion') !== '1') return false;
        const pairs = String(url.searchParams.get('pair') || '').split(',');
        const builtPairs = KRAKEN_PAIRS.filter((pair) => pairs.includes(pair));
        return pairs.length === builtPairs.length && pairs.every((pair, index) => pair === builtPairs[index]);
    }
    if (endpoint === KRAKEN_OHLC) {
        return params.length === 2
            && KRAKEN_PAIRS.includes(url.searchParams.get('pair'))
            && ['60', '1440'].includes(url.searchParams.get('interval'));
    }
    return false;
}

export function sharedPartyPriceFetch(fetchImpl) {
    const globalFetch = globalThis.fetch;
    return typeof globalFetch === 'function' && fetchImpl?.name === 'bound fetch'
        ? globalFetch
        : fetchImpl;
}

function partyResponse(body, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    };
}

export function createPartyPriceFetch(fetchImpl, now = () => Date.now()) {
    const sourceFetch = sharedPartyPriceFetch(fetchImpl);
    const wrapped = async (value, init) => {
        let url;
        try {
            url = new URL(String(value));
        } catch {
            return sourceFetch(value, init);
        }
        const signal = init?.signal;
        if (url.origin + url.pathname === `${COINGECKO_BASE}/simple/price`) {
            const ids = String(url.searchParams.get('ids') || '').split(',').filter(Boolean);
            const currency = String(url.searchParams.get('vs_currencies') || 'usd').toLowerCase();
            try {
                const rows = await fetchPartySpotPrices({
                    fetch: sourceFetch,
                    ids,
                    fiatCurrency: currency,
                    now,
                    signal,
                });
                if (ids.some((id) => !rows[id] || rows[id].stale === true)) {
                    return partyResponse({}, 503);
                }
                const body = {};
                for (const [id, row] of Object.entries(rows)) {
                    body[id] = {
                        [currency]: row.price,
                        [`${currency}_market_cap`]: row.marketCap,
                        [`${currency}_24h_change`]: row.change24hPct,
                    };
                }
                return partyResponse(body);
            } catch (error) {
                return partyResponse({}, Number(error?.status) || 0);
            }
        }
        const chart = /^\/api\/v3\/coins\/([^/]+)\/market_chart$/.exec(url.pathname);
        if (url.origin === 'https://api.coingecko.com' && chart) {
            try {
                const result = await fetchPartyMarketChart({
                    fetch: sourceFetch,
                    id: decodeURIComponent(chart[1]),
                    fiatCurrency: url.searchParams.get('vs_currency') || 'usd',
                    days: Number(url.searchParams.get('days')) || 7,
                    now,
                    signal,
                });
                return partyResponse({ prices: result.points });
            } catch (error) {
                return partyResponse({}, Number(error?.status) || 0);
            }
        }
        return sourceFetch(value, init);
    };
    partyFetchOrigins.set(wrapped, sourceFetch);
    return wrapped;
}

export function clearPartyPriceCache(fetchImpl) {
    const sourceFetch = partyFetchOrigins.get(fetchImpl) || fetchImpl;
    if (typeof sourceFetch === 'function') priceStates.delete(sourceFetch);
}

/** Test-only: clear shared observations, requests, and backoff state. */
export function _resetPartyPricesForTests() {
    priceStates = new WeakMap();
    partyFetchOrigins = new WeakMap();
}
