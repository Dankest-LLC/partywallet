import { describe, expect, it, vi } from 'vitest';

import { createReadOnlyRetryFetch } from '../../../../packages/party/src/sdk/readOnlyRetryFetch.js';

function response(status, headers) {
    return new Response(status === 200 ? '{}' : '', { status, headers });
}

function harness(fetchImpl, options = {}) {
    const sleep = vi.fn(async () => {});
    return {
        fetch: createReadOnlyRetryFetch(fetchImpl, {
            sleep,
            random: () => 0,
            now: () => Date.parse('2026-12-06T00:00:00Z'),
            ...options,
        }),
        sleep,
    };
}

describe('createReadOnlyRetryFetch', () => {
    it('resolves when two 503 responses are followed by a 200', async () => {
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(503))
            .mockResolvedValueOnce(response(503))
            .mockResolvedValueOnce(response(200));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://dogeparty.tokenscan.io/api/balances/DParty'))
            .resolves.toMatchObject({ status: 200 });

        expect(fetchImpl).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenNthCalledWith(1, 500, undefined);
        expect(sleep).toHaveBeenNthCalledWith(2, 1500, undefined);
    });

    it('never retries a POST', async () => {
        const fetchImpl = vi.fn(async () => response(503));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://public.tokenscan.io:4006', { method: 'POST' }))
            .resolves.toMatchObject({ status: 503 });

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('does not retry a 404', async () => {
        const fetchImpl = vi.fn(async () => response(404));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://cp20.tokenscan.io/api/asset/MISSING'))
            .resolves.toMatchObject({ status: 404 });

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('stops after three retries', async () => {
        const fetchImpl = vi.fn(async () => response(503));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://dogeparty.tokenscan.io/api/history/DParty'))
            .resolves.toMatchObject({ status: 503 });

        expect(fetchImpl).toHaveBeenCalledTimes(4);
        expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([500, 1500, 4000]);
    });

    it('retries a fetch TypeError', async () => {
        const fetchImpl = vi.fn()
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockResolvedValueOnce(response(200));
        const { fetch } = harness(fetchImpl);

        await expect(fetch('https://dogeparty.tokenscan.io/api/network'))
            .resolves.toMatchObject({ status: 200 });
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('honours a readable Retry-After delay', async () => {
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(429, { 'retry-after': '7' }))
            .mockResolvedValueOnce(response(200));
        const { fetch, sleep } = harness(fetchImpl);

        await fetch('https://cp20.tokenscan.io/api/asset/XCP');

        expect(sleep).toHaveBeenCalledWith(7000, undefined);
    });
});
