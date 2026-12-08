import { describe, expect, it, vi } from 'vitest';

import { createReadOnlyRetryFetch } from '../../../../packages/party/src/sdk/readOnlyRetryFetch.js';
import { DogepartyQueryClient } from '../../../../packages/protocol-dogeparty/src/query.ts';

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
    it('shares one network call for concurrent identical GETs', async () => {
        let resolveFetch;
        const fetchImpl = vi.fn(() => new Promise((resolve) => { resolveFetch = resolve; }));
        const { fetch } = harness(fetchImpl);

        const first = fetch('https://cp20-api.tokenscan.io:4001/v2/addresses/party/balances');
        const second = fetch('https://cp20-api.tokenscan.io:4001/v2/addresses/party/balances');

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        resolveFetch(response(200));
        await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    });

    it('caches a GET for five seconds and refreshes it after the TTL', async () => {
        let currentTime = 1_000;
        const fetchImpl = vi.fn(async () => response(200));
        const { fetch } = harness(fetchImpl, { now: () => currentTime });
        const url = 'https://cp20-api.tokenscan.io:4001/v2/bitcoin/addresses/party/utxos';

        await fetch(url);
        currentTime += 4_999;
        await fetch(url);
        expect(fetchImpl).toHaveBeenCalledTimes(1);

        currentTime += 2;
        await fetch(url);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('never deduplicates or caches a compose POST', async () => {
        const fetchImpl = vi.fn(async () => response(200));
        const { fetch } = harness(fetchImpl);
        const init = {
            method: 'POST',
            body: JSON.stringify({ jsonrpc: '2.0', method: 'create_send', params: { source: 'party' } }),
        };

        await Promise.all([
            fetch('https://public.tokenscan.io:4006/', init),
            fetch('https://public.tokenscan.io:4006/', init),
        ]);
        await fetch('https://public.tokenscan.io:4006/', init);

        expect(fetchImpl).toHaveBeenCalledTimes(3);
    });

    it('keeps different JSON-RPC read bodies separate', async () => {
        const fetchImpl = vi.fn(async () => response(200));
        const { fetch } = harness(fetchImpl);
        const rpc = (id, address) => ({
            method: 'POST',
            body: JSON.stringify({ jsonrpc: '2.0', id, method: 'get_balances', params: { address } }),
        });

        await Promise.all([
            fetch('https://public.tokenscan.io:4006/', rpc(1, 'party-a')),
            fetch('https://public.tokenscan.io:4006/', rpc(2, 'party-b')),
        ]);

        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('deduplicates equivalent JSON-RPC reads with different transport ids', async () => {
        let resolveFetch;
        const fetchImpl = vi.fn(() => new Promise((resolve) => { resolveFetch = resolve; }));
        const { fetch } = harness(fetchImpl);
        const rpc = (id) => ({
            method: 'POST',
            body: JSON.stringify({
                jsonrpc: '2.0', id, method: 'get_balances', params: { address: 'party' },
            }),
        });

        const first = fetch('https://public.tokenscan.io:4006/', rpc(1));
        const second = fetch('https://public.tokenscan.io:4006/', rpc(2));

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        resolveFetch(response(200));
        await Promise.all([first, second]);
    });

    it('bypasses cached and in-flight reads on reload, then caches the fresh response', async () => {
        let resolveFirst;
        const fetchImpl = vi.fn()
            .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
            .mockResolvedValueOnce(new Response('{"result":"fresh"}', { status: 200 }));
        const { fetch } = harness(fetchImpl);
        const rpc = (id, cache) => ({
            method: 'POST',
            cache,
            body: JSON.stringify({
                jsonrpc: '2.0', id, method: 'get_balances', params: { address: 'party' },
            }),
        });

        const stale = fetch('https://public.tokenscan.io:4006/', rpc(1, 'no-store'));
        const fresh = await fetch('https://public.tokenscan.io:4006/', rpc(2, 'reload'));
        resolveFirst(new Response('{"result":"stale"}', { status: 200 }));
        await stale;
        const cached = await fetch('https://public.tokenscan.io:4006/', rpc(3, 'no-store'));

        await expect(fresh.json()).resolves.toEqual({ result: 'fresh' });
        await expect(cached.json()).resolves.toEqual({ result: 'fresh' });
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('invalidates cached reads containing an address', async () => {
        const fetchImpl = vi.fn(async () => response(200));
        const { fetch } = harness(fetchImpl);
        const url = 'https://cp20-api.tokenscan.io:4001/v2/addresses/party-source/balances';

        await fetch(url);
        await fetch(url);
        fetch.invalidateAddress('party-source');
        await fetch(url);

        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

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

    it('retries a JSON-RPC read POST through an HTTP failure and connection reset', async () => {
        const reset = new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(502))
            .mockRejectedValueOnce(reset)
            .mockResolvedValueOnce(new Response('{"result":["ready"]}', { status: 200 }));
        const { fetch, sleep } = harness(fetchImpl);
        const init = {
            method: 'POST',
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'get_balances', params: {} }),
        };

        const result = await fetch('https://public.tokenscan.io:4006', init);

        await expect(result.json()).resolves.toEqual({ result: ['ready'] });
        expect(fetchImpl).toHaveBeenCalledTimes(3);
        expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([500, 1500]);
    });

    it('retries getrawtransaction_batch', async () => {
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(503))
            .mockResolvedValueOnce(response(200));
        const { fetch } = harness(fetchImpl);

        await expect(fetch('https://public.tokenscan.io:4006', {
            method: 'POST',
            body: JSON.stringify({
                jsonrpc: '2.0', id: 1, method: 'getrawtransaction_batch', params: { txhash_list: [] },
            }),
        })).resolves.toMatchObject({ status: 200 });

        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('does not cache getrawtransaction reads', async () => {
        const fetchImpl = vi.fn(async () => response(200));
        const { fetch } = harness(fetchImpl);
        const init = {
            method: 'POST',
            body: JSON.stringify({
                jsonrpc: '2.0', id: 1, method: 'getrawtransaction', params: { tx_hash: 'ab'.repeat(32) },
            }),
        };

        await fetch('https://public.tokenscan.io:4006', init);
        await fetch('https://public.tokenscan.io:4006', init);

        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('retries getrawtransaction without caching it', async () => {
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(503))
            .mockResolvedValueOnce(response(200));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://public.tokenscan.io:4006', {
            method: 'POST',
            body: JSON.stringify({
                jsonrpc: '2.0', id: 1, method: 'getrawtransaction', params: { tx_hash: 'ab'.repeat(32) },
            }),
        })).resolves.toMatchObject({ status: 200 });

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(sleep).toHaveBeenCalledTimes(1);
    });

    it('fails over without retrying a non-final Dogeparty server', async () => {
        const fetchImpl = vi.fn(async (input) => {
            if (new URL(String(input)).hostname === 'node-a.example') return response(503);
            return new Response(JSON.stringify({
                jsonrpc: '2.0', id: 'reply', result: [{ asset: 'XDP' }],
            }), { status: 200 });
        });
        const { fetch, sleep } = harness(fetchImpl);
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://node-a.example', 'https://node-b.example'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        await expect(client.getAssetsInfo({ assets: ['XDP'] }))
            .resolves.toEqual([{ asset: 'XDP' }]);

        expect(fetchImpl.mock.calls.map(([input]) => new URL(String(input)).hostname))
            .toEqual(['node-a.example', 'node-b.example']);
        expect(fetchImpl.mock.calls.every(([, init]) => !Object.prototype.hasOwnProperty.call(
            init, 'partyWalletNoRetry',
        ))).toBe(true);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('retries the final Dogeparty server', async () => {
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce(response(502))
            .mockResolvedValueOnce(new Response(JSON.stringify({
                jsonrpc: '2.0', id: 'reply', result: [{ asset: 'XDP' }],
            }), { status: 200 }));
        const { fetch, sleep } = harness(fetchImpl);
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://node-a.example'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        await expect(client.getAssetsInfo({ assets: ['XDP'] }))
            .resolves.toEqual([{ asset: 'XDP' }]);

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(sleep).toHaveBeenCalledTimes(1);
    });

    it.each(['sendrawtransaction', 'create_send'])(
        'never retries the non-read JSON-RPC method %s',
        async (method) => {
            const fetchImpl = vi.fn(async () => response(502));
            const { fetch, sleep } = harness(fetchImpl);

            await expect(fetch('https://public.tokenscan.io:4006', {
                method: 'POST',
                body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: {} }),
            })).resolves.toMatchObject({ status: 502 });

            expect(fetchImpl).toHaveBeenCalledTimes(1);
            expect(sleep).not.toHaveBeenCalled();
        },
    );

    it('never retries a non-JSON POST', async () => {
        const fetchImpl = vi.fn(async () => response(503));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://public.tokenscan.io:4006', { method: 'POST', body: 'not json' }))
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

    it('stops a JSON-RPC read POST after three retries', async () => {
        const fetchImpl = vi.fn(async () => response(503));
        const { fetch, sleep } = harness(fetchImpl);

        await expect(fetch('https://public.tokenscan.io:4006', {
            method: 'POST',
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'get_balances', params: {} }),
        })).resolves.toMatchObject({ status: 503 });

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
