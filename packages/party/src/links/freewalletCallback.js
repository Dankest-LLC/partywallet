// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const FREEWALLET_CALLBACK_BODY_MAX_BYTES = 16384;

const confirmedTokens = new WeakSet();
const RAW_CALLBACK_REFUSAL = /[\s\\\u0000-\u001f\u007f-\u009f]/;

export function parseFreewalletCallback(value) {
    if (typeof value !== 'string'
        || value.length === 0
        || value.length > 2048
        || !/^https:\/\/[^/]/i.test(value)
        || RAW_CALLBACK_REFUSAL.test(value)) return null;
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        return null;
    }
    if (parsed.protocol !== 'https:'
        || !parsed.hostname
        || parsed.username
        || parsed.password
        || parsed.hash) return null;
    return { href: parsed.href, host: parsed.host };
}

export function buildFreewalletCallbackBody(fields) {
    const values = [fields?.address, fields?.message, fields?.signature];
    if (values.some((value) => typeof value !== 'string' || value.length === 0)) return null;
    const body = new URLSearchParams([
        ['address', values[0]],
        ['message', values[1]],
        ['signature', values[2]],
    ]).toString();
    return new TextEncoder().encode(body).byteLength <= FREEWALLET_CALLBACK_BODY_MAX_BYTES
        ? body
        : null;
}

// Send a CORS-simple form POST that never follows a redirect (a 307 or 308 would resend the signed body to another host).
export const FREEWALLET_CALLBACK_REQUEST = Object.freeze({
    method: 'POST',
    mode: 'cors',
    credentials: 'omit',
    redirect: 'error',
});

export async function postFreewalletCallbackForm(fields, fetchImpl) {
    const target = parseFreewalletCallback(fields?.url);
    const body = buildFreewalletCallbackBody(fields);
    if (!target || body === null || typeof fetchImpl !== 'function') {
        return { sent: false, reason: 'BAD_REQUEST' };
    }
    try {
        await fetchImpl(target.href, {
            ...FREEWALLET_CALLBACK_REQUEST,
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body,
        });
        return { sent: true };
    } catch (error) {
        // Record a TypeError as unconfirmed and never retry (an unreadable reply and a refused redirect look the same).
        if (error instanceof TypeError || error?.name === 'TypeError') {
            return { sent: true, unconfirmed: true };
        }
        return { sent: false, reason: 'SEND_FAILED' };
    }
}

// Map main's site-request reply onto the shared outcome (the reply body is ignored, as in FreeWallet).
export function siteCallbackOutcome(reply) {
    if (reply?.sent === true) return { sent: true };
    if (reply?.reason === 'HTTP_STATUS' && Number.isInteger(reply.status)) {
        return reply.status >= 300 && reply.status < 400
            ? { sent: true, unconfirmed: true }
            : { sent: true };
    }
    return { sent: false, reason: typeof reply?.reason === 'string' ? reply.reason : 'SEND_FAILED' };
}

export function createPendingFreewalletCallback({ callback, address, message, signature, send } = {}) {
    const target = parseFreewalletCallback(callback);
    if (!target || buildFreewalletCallbackBody({ address, message, signature }) === null) return null;
    const token = Object.freeze({});
    confirmedTokens.add(token);
    return Object.freeze({
        host: target.host,
        address,
        message,
        signature,
        confirm: () => sendFreewalletCallback({
            url: target.href,
            address,
            message,
            signature,
        }, token, send),
        cancel() {
            confirmedTokens.delete(token);
            return { sent: false, reason: 'CANCELLED' };
        },
    });
}

export async function sendFreewalletCallback(fields, token, send) {
    if (!token || !confirmedTokens.has(token)) {
        return { sent: false, reason: 'NOT_CONFIRMED' };
    }
    confirmedTokens.delete(token);
    const target = parseFreewalletCallback(fields?.url);
    if (!target || buildFreewalletCallbackBody(fields) === null) {
        return { sent: false, reason: 'BAD_CALLBACK' };
    }
    if (typeof send !== 'function') return { sent: false, reason: 'NO_TRANSPORT' };
    try {
        const outcome = await send({
            url: target.href,
            address: fields.address,
            message: fields.message,
            signature: fields.signature,
        });
        return outcome && typeof outcome.sent === 'boolean' ? outcome : { sent: true };
    } catch {
        return { sent: false, reason: 'SEND_FAILED' };
    }
}
