// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const RETRY_DELAYS_MS = Object.freeze([500, 1500, 4000]);
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function requestMethod(input, init) {
    if (typeof init?.method === 'string') return init.method.toUpperCase();
    if (typeof Request !== 'undefined' && input instanceof Request) return input.method.toUpperCase();
    return 'GET';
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
} = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch is required');
    return async function readOnlyRetryFetch(input, init) {
        if (requestMethod(input, init) !== 'GET') return fetchImpl(input, init);
        const signal = init?.signal
            ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
        let lastError;
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
            if (signal?.aborted) throw abortReason(signal);
            try {
                const response = await fetchImpl(input, init);
                if (!RETRYABLE_STATUSES.has(response.status) || attempt === RETRY_DELAYS_MS.length) {
                    return response;
                }
                const backoff = RETRY_DELAYS_MS[attempt] + Math.floor(random() * 250);
                await sleep(Math.max(backoff, retryAfterMs(response, now)), signal);
            } catch (error) {
                if (!(error instanceof TypeError) || attempt === RETRY_DELAYS_MS.length) throw error;
                lastError = error;
                const backoff = RETRY_DELAYS_MS[attempt] + Math.floor(random() * 250);
                await sleep(backoff, signal);
            }
        }
        throw lastError;
    };
}
