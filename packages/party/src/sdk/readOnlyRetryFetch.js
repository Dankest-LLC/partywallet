// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const RETRY_DELAYS_MS = Object.freeze([500, 1500, 4000]);
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const READ_CACHE_TTL_MS = 5_000;

function isRetryableRpcMethod(method) {
    return /^get_[a-z0-9_]+$/i.test(method)
        || method === 'getrawtransaction'
        || method === 'getrawtransaction_batch';
}

function isCacheableRpcMethod(method) {
    return /^get_[a-z0-9_]+$/i.test(method)
        || method === 'getrawtransaction_batch';
}

function requestMethod(input, init) {
    if (typeof init?.method === 'string') return init.method.toUpperCase();
    if (typeof Request !== 'undefined' && input instanceof Request) return input.method.toUpperCase();
    return 'GET';
}

function requestUrl(input) {
    if (typeof input === 'string' || input instanceof URL) return String(input);
    if (typeof Request !== 'undefined' && input instanceof Request) return input.url;
    return String(input);
}

function readRequest(input, init) {
    const method = requestMethod(input, init);
    const url = requestUrl(input);
    if (method === 'GET') return { key: `${method} ${url}`, searchText: url, cacheable: true };
    if (method !== 'POST' || typeof init?.body !== 'string') return null;
    try {
        const body = JSON.parse(init.body);
        if (!body || typeof body !== 'object' || Array.isArray(body)
            || typeof body.method !== 'string' || !isRetryableRpcMethod(body.method)) {
            return null;
        }
        const semanticBody = { ...body };
        delete semanticBody.id;
        return {
            key: `${method} ${url}\n${JSON.stringify(semanticBody)}`,
            searchText: `${url}\n${init.body}`,
            cacheable: isCacheableRpcMethod(body.method),
        };
    } catch {
        return null;
    }
}

function copyResponse(response) {
    return typeof response?.clone === 'function' ? response.clone() : response;
}

function requestSignal(input, init) {
    return init?.signal
        ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
}

function retryAfterMs(response, now) {
    const value = response.headers?.get?.('retry-after')?.trim();
    if (!value) return 0;
    if (/^\d+$/.test(value)) return Number(value) * 1000;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? Math.max(0, timestamp - now()) : 0;
}

function abortReason(signal) {
    return signal?.reason instanceof Error
        ? signal.reason
        : new DOMException('The operation was aborted', 'AbortError');
}

function wait(delayMs, signal) {
    if (signal?.aborted) return Promise.reject(abortReason(signal));
    return new Promise((resolve, reject) => {
        const done = () => {
            signal?.removeEventListener('abort', abort);
            resolve();
        };
        const timer = setTimeout(done, delayMs);
        const abort = () => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            reject(abortReason(signal));
        };
        signal?.addEventListener('abort', abort, { once: true });
    });
}

export function createReadOnlyRetryFetch(fetchImpl, {
    sleep = wait,
    random = Math.random,
    now = Date.now,
    cacheTtlMs = READ_CACHE_TTL_MS,
} = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch is required');
    const cache = new Map();
    const inFlight = new Map();

    const fetchWithRetry = async (input, init, noRetry = false) => {
        const signal = requestSignal(input, init);
        let lastError;
        const maxRetries = noRetry ? 0 : RETRY_DELAYS_MS.length;
        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
            if (signal?.aborted) throw abortReason(signal);
            try {
                const response = await fetchImpl(input, init);
                if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxRetries) {
                    return response;
                }
                const backoff = RETRY_DELAYS_MS[attempt] + Math.floor(random() * 250);
                await sleep(Math.max(backoff, retryAfterMs(response, now)), signal);
            } catch (error) {
                if (!(error instanceof TypeError) || attempt === maxRetries) throw error;
                lastError = error;
                const backoff = RETRY_DELAYS_MS[attempt] + Math.floor(random() * 250);
                await sleep(backoff, signal);
            }
        }
        throw lastError;
    };

    const readOnlyRetryFetch = (input, init) => {
        const noRetry = init?.partyWalletNoRetry === true;
        let forwardedInit = init;
        if (init && Object.prototype.hasOwnProperty.call(init, 'partyWalletNoRetry')) {
            const cleanInit = { ...init };
            delete cleanInit.partyWalletNoRetry;
            forwardedInit = cleanInit;
        }
        const read = readRequest(input, init);
        if (!read) return fetchImpl(input, forwardedInit);
        const signal = requestSignal(input, init);
        if (signal?.aborted) return Promise.reject(abortReason(signal));
        if (!read.cacheable) return fetchWithRetry(input, forwardedInit, noRetry);

        const currentTime = now();
        for (const [key, entry] of cache) {
            if (entry.expiresAt <= currentTime) cache.delete(key);
        }
        const fresh = init?.cache === 'reload';
        if (fresh) {
            cache.delete(read.key);
            const stalePending = inFlight.get(read.key);
            if (stalePending) stalePending.invalidated = true;
            inFlight.delete(read.key);
        } else {
            const cached = cache.get(read.key);
            if (cached) return Promise.resolve(copyResponse(cached.response));

            const pending = inFlight.get(read.key);
            if (pending) return pending.promise.then(copyResponse);
        }

        const entry = { promise: null, searchText: read.searchText, invalidated: false };
        entry.promise = fetchWithRetry(input, forwardedInit, noRetry).then((response) => {
            if (!entry.invalidated && response?.ok === true && typeof response?.clone === 'function') {
                cache.set(read.key, {
                    response: response.clone(),
                    searchText: read.searchText,
                    expiresAt: now() + cacheTtlMs,
                });
            }
            return response;
        }).finally(() => {
            if (inFlight.get(read.key) === entry) inFlight.delete(read.key);
        });
        inFlight.set(read.key, entry);
        return entry.promise.then(copyResponse);
    };

    const invalidateMatching = (value) => {
        const text = String(value ?? '').trim();
        if (!text) return;
        const encoded = encodeURIComponent(text);
        const matches = (searchText) => searchText.includes(text) || searchText.includes(encoded);
        for (const [key, entry] of cache) {
            if (matches(entry.searchText)) cache.delete(key);
        }
        for (const [key, entry] of inFlight) {
            if (!matches(entry.searchText)) continue;
            entry.invalidated = true;
            inFlight.delete(key);
        }
    };
    readOnlyRetryFetch.invalidateAddress = invalidateMatching;
    readOnlyRetryFetch.invalidateAsset = invalidateMatching;

    return readOnlyRetryFetch;
}
