import { describe, expect, it, vi } from 'vitest';

import { createXdpRetry } from '../../e2e/party-regtest/xdpRetry.js';

function httpError(status) {
    return Object.assign(new Error(`HTTP ${status}`), { status });
}

function harness(post, { recoveryTimeoutMs = 10, pollMs = 2 } = {}) {
    let clock = 0;
    const sleep = vi.fn(async (delay) => { clock += delay; });
    const log = vi.fn();
    return {
        retry: createXdpRetry({
            post,
            sleep,
            now: () => clock,
            log,
            recoveryTimeoutMs,
            pollMs,
        }),
        log,
    };
}

describe('Dogeparty regtest retry', () => {
    it('checks health once without logging when Dogeparty is ready', async () => {
        const post = vi.fn(async () => ({ ready: true }));
        const { retry, log } = harness(post);

        await expect(retry.waitHealthy()).resolves.toEqual({ ready: true });
        expect(post).toHaveBeenCalledWith('get_running_info', {});
        expect(log).not.toHaveBeenCalled();
    });

    it('polls health after two 502s and a reset, then retries the read', async () => {
        const calls = [];
        const reset = new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
        const replies = [httpError(502), httpError(502), reset, { ready: true }, ['right result']];
        const post = vi.fn(async (method) => {
            calls.push(method);
            const reply = replies.shift();
            if (reply instanceof Error) throw reply;
            return reply;
        });
        const { retry } = harness(post);

        await expect(retry.call('get_balances', { filters: {} })).resolves.toEqual(['right result']);
        expect(calls).toEqual([
            'get_balances',
            'get_running_info',
            'get_running_info',
            'get_running_info',
            'get_balances',
        ]);
    });

    it('attempts a create method only once on HTTP 502', async () => {
        const post = vi.fn(async () => { throw httpError(502); });
        const { retry } = harness(post);

        await expect(retry.call('create_send')).rejects.toMatchObject({ status: 502 });
        expect(post).toHaveBeenCalledTimes(1);
    });

    it('rejects with the read method when recovery exceeds its bound', async () => {
        const post = vi.fn(async () => { throw httpError(503); });
        const { retry } = harness(post, { recoveryTimeoutMs: 5, pollMs: 2 });

        await expect(retry.call('get_unspent_txouts')).rejects.toThrow(/get_unspent_txouts/);
        expect(post.mock.calls[0][0]).toBe('get_unspent_txouts');
        expect(post.mock.calls.slice(1).every(([method]) => method === 'get_running_info')).toBe(true);
    });
});
