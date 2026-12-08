// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const READ_METHOD = /^(?:get_|getrawtransaction)/i;
const RESTART_STATUSES = new Set([502, 503, 504]);
const CONNECTION_ERROR = /fetch failed|ECONNRESET|ECONNREFUSED|socket hang up/i;

function errorCode(error) {
    return error?.code ?? error?.cause?.code;
}

function isRestartError(error) {
    return RESTART_STATUSES.has(error?.status)
        || CONNECTION_ERROR.test(`${error?.message ?? error} ${errorCode(error) ?? ''}`);
}

function isDatabaseLocked(error) {
    return /database is locked/.test(error?.message ?? '');
}

function recoveryError(method, error) {
    return new Error(`Dogeparty ${method} remained unavailable through the recovery deadline`, {
        cause: error,
    });
}

export function createXdpRetry({
    post,
    sleep,
    now,
    log,
    recoveryTimeoutMs = 180_000,
    pollMs = 2_000,
}) {
    const postWithLockedRetry = async (method, params = {}) => {
        for (let attempt = 1; ; attempt += 1) {
            try {
                return await post(method, params);
            } catch (error) {
                if (attempt >= 6 || !isDatabaseLocked(error)) throw error;
                log(`[party-regtest] Dogeparty ${method}: database is locked, retry ${attempt} of 5`);
                await sleep(2_000 * attempt);
            }
        }
    };

    const waitHealthyUntil = async (failedMethod, deadline) => {
        let lastError;
        for (;;) {
            try {
                return await postWithLockedRetry('get_running_info');
            } catch (error) {
                lastError = error;
                if (!isRestartError(error)) throw error;
            }
            if (now() >= deadline) throw recoveryError(failedMethod, lastError);
            log(`[party-regtest] Dogeparty ${failedMethod}: waiting for get_running_info before retry`);
            await sleep(Math.min(pollMs, Math.max(0, deadline - now())));
        }
    };

    return {
        async call(method, params = {}) {
            if (!READ_METHOD.test(method)) return postWithLockedRetry(method, params);
            const deadline = now() + recoveryTimeoutMs;
            for (;;) {
                try {
                    return await postWithLockedRetry(method, params);
                } catch (error) {
                    if (!isRestartError(error)) throw error;
                    if (now() >= deadline) throw recoveryError(method, error);
                    await waitHealthyUntil(method, deadline);
                }
            }
        },
        waitHealthy(method = 'get_running_info', timeoutMs = recoveryTimeoutMs) {
            return waitHealthyUntil(method, now() + timeoutMs);
        },
    };
}
