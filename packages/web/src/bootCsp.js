// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { connectSourcesWith } from './csp.js';

export const BOOT_CSP_SETTINGS_KEY = 'xchain-wallet:boot-csp-settings';

const ENDPOINT_FIELDS = ['explorerUrl', 'encoderUrl', 'hubUrl'];
const NETWORK_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:']);

function localStorageIfAvailable() {
    try {
        return globalThis.localStorage;
    } catch {
        return null;
    }
}

/** @param {unknown} settings */
export function customOriginsFromSettings(settings) {
    const endpoints = settings && typeof settings === 'object'
        ? settings.sdkEndpoints
        : null;
    if (!endpoints || typeof endpoints !== 'object' || Array.isArray(endpoints)) return [];

    const origins = [];
    for (const endpoint of Object.values(endpoints)) {
        if (!endpoint || typeof endpoint !== 'object' || endpoint.custom !== true) continue;
        for (const field of ENDPOINT_FIELDS) {
            try {
                const url = new URL(endpoint[field]);
                if (NETWORK_PROTOCOLS.has(url.protocol)) origins.push(url.origin);
            } catch {
                // Invalid saved values cannot widen the policy.
            }
        }
    }
    return [...new Set(origins)];
}

/**
 * Persist only the settings field needed before the encrypted vault unlocks.
 * @param {unknown} settings
 * @param {{ setItem: (key: string, value: string) => void }} storage
 */
export function saveBootCspSettings(settings, storage = localStorageIfAvailable()) {
    try {
        storage.setItem(BOOT_CSP_SETTINGS_KEY, JSON.stringify({
            sdkEndpoints: settings && typeof settings === 'object'
                ? settings.sdkEndpoints
                : {},
        }));
        return true;
    } catch {
        return false;
    }
}

/**
 * Append the restrictive connection policy before the rest of the app loads.
 * @param {{
 *   documentRef?: Document,
 *   storage?: { getItem: (key: string) => string | null },
 * }} [options]
 */
export function appendBootCsp({
    documentRef = globalThis.document,
    storage = localStorageIfAvailable(),
} = {}) {
    if (!documentRef?.head || typeof documentRef.createElement !== 'function') return null;

    let settings = null;
    try {
        const saved = storage?.getItem(BOOT_CSP_SETTINGS_KEY);
        if (saved) settings = JSON.parse(saved);
    } catch {
        settings = null;
    }

    const meta = documentRef.createElement('meta');
    meta.httpEquiv = 'Content-Security-Policy';
    meta.content = `connect-src ${connectSourcesWith(customOriginsFromSettings(settings)).join(' ')}`;
    meta.dataset.xchainBootCsp = '';
    documentRef.head.append(meta);
    return meta;
}

appendBootCsp();
