// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Web SPA entry. Vite serves this from `/src/main.jsx`, referenced by
// the root `index.html`. Imports tokens.css once at the entry so the
// design-token custom properties install on `:root` for every route.

import './bootCsp.js';
import { createRoot } from 'react-dom/client';
import { defaultRegistry } from '../../core/src/registry/index.js';
import { logConsole } from '@xchain-wallet/core/shared/utils/logConsole.js';
import '@xchain-wallet/core/ui/tokens.css';
import { App } from './App.jsx';
import {
    checkWebViewFloor,
    floorFailureMessage,
    floorStaleMessage,
} from './platform/webviewFloor.js';
import { BROKEN_SHELL_MESSAGE, nativeShellIsBroken } from './storage/nativeVault.js';
import { installNativeKdfProvider } from './storage/nativeKdfProvider.js';
import { installKeyboardViewport } from './platform/keyboardViewport.js';
import { installShellErrorCapture } from './errorCapture.js';
import { deferNonCriticalWork } from './deferNonCriticalWork.js';
import { hideNativeSplash, NativeShellReady } from './platform/nativeShellReady.jsx';
import { installNativeFontScale } from './platform/nativeFontScale.js';
import { installNativeFold } from './platform/nativeFold.js';
import { CHUNK_RETRY_DELAYS_MS } from './retryablePromise.js';

logConsole.attach();

// Register the crash hook before anything else can throw.
installShellErrorCapture();
installNativeFontScale();
installNativeFold();

// Install before React mounts so every mobile KDF entry uses the native
// provider, including callers that do not request session status first.
try { installNativeKdfProvider(); } catch { /* core retains its JS fallback */ }

// §9.7 / G007: refresh chain descriptors from the hub's signed public
// registry snapshot after the first screen paints. The signature must verify
// against the pinned federation key or nothing changes, and any failure
// leaves the bundled descriptors serving. The sync module and its Ed25519
// verifier load here rather than with the first screen; a failed chunk load
// is one more failure that leaves the bundled descriptors serving.
function syncChainRegistry() {
    import('../../core/src/registry/remote.js')
        .then(({ syncChainRegistryFromHub }) => syncChainRegistryFromHub({ registry: defaultRegistry() }))
        .then((r) => {
            if (!r.ok) console.info('web: chain-registry sync skipped:', r.reason);
        })
        .catch(() => { /* soft enhancement; bundled descriptors keep serving */ });
}

// §47.1 / G143: register this origin as a handler for `xchain:` URIs so
// the OS / browser can open the web wallet when the user clicks an
// `xchain:` link. Browsers expose this via `navigator.registerProtocolHandler`.
// The user is prompted once on first call. Only effective on https:
// origins (and localhost during dev); browsers silently ignore the call
// otherwise. We swallow exceptions so a stricter browser policy doesn't
// crash the SPA at boot.
try {
    if (typeof navigator?.registerProtocolHandler === 'function') {
        const target = `${location.origin}/?uri=%s`;
        // `web+xchain` is always safelisted by browsers per the
        // registerProtocolHandler spec.
        navigator.registerProtocolHandler('web+xchain', target);
        // Some browsers also accept the bare `xchain` scheme; others reject
        // it as not in the safelist. Try and ignore the resulting throw.
        try {
            navigator.registerProtocolHandler('xchain', target);
        } catch { /* not safelisted in this browser; web+xchain still works */ }
    }
} catch { /* registration is a soft enhancement; never block app boot */ }

try { installKeyboardViewport(); } catch { /* layout aid only; never block app boot */ }

const container = document.getElementById('xchain-web-root');
if (!container) {
    throw new Error('web: #xchain-web-root missing. Check index.html.');
}

// The capability floor, checked BEFORE React mounts.
//
// Before, not after, and not inside a component: everything the app does
// from its first render - reading the vault, deriving a key, drawing an
// unlock screen - assumes a secure context, crypto.getRandomValues and
// IndexedDB are there. An engine missing one of them does not fail cleanly at
// the point of use; it gets far enough to ask for a password and then breaks
// somewhere the user reads as "my wallet is gone". This is the only screen
// such a device should see, and it is deliberately plain HTML: the failure
// might be in the very primitives
// the app needs to render anything richer.
/** The one screen a device that must not open the wallet ever sees. */
function renderBlockingPanel(heading, message) {
    container.textContent = '';
    const panel = document.createElement('div');
    panel.setAttribute('role', 'alert');
    panel.style.cssText = 'max-width:42rem;margin:3rem auto;padding:1.5rem;'
        + 'font:16px/1.6 system-ui,sans-serif';
    const title = document.createElement('h1');
    title.textContent = heading;
    title.style.cssText = 'font-size:1.25rem;margin:0 0 1rem';
    const body = document.createElement('p');
    body.textContent = message;
    panel.append(title, body);
    container.append(panel);
}

function failedChunkUrl(error) {
    const candidates = [error?.url, error?.message, error?.stack, String(error || '')];
    for (const candidate of candidates) {
        if (typeof candidate !== 'string') continue;
        const match = candidate.match(/(?:https?:\/\/|\/)[^\s"'`]+?\.(?:m?js|css)(?:\?[^\s"'`]*)?/i);
        if (match) return match[0].replace(/[),.;]+$/, '');
    }
    return null;
}

const waitForChunkRetry = (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs));
const CHUNK_RELOAD_KEY = 'xc:chunk-reload';
const CHUNK_RELOAD_WINDOW_MS = 60_000;
let preloadRecoveryRunning = false;

/** Return the page's integrity pin for a chunk, or fail closed on a missing pin. */
function chunkIntegrity(chunkUrl) {
    const map = document.querySelector('script[type="importmap"]');
    if (!map) return null;
    try {
        const integrity = JSON.parse(map.textContent || '{}').integrity || {};
        for (const [key, pin] of Object.entries(integrity)) {
            if (new URL(key, document.baseURI).href === chunkUrl) return pin;
        }
    } catch { /* reject malformed import maps below */ }
    throw new Error('Refusing to retry a JavaScript chunk without an integrity pin');
}

/** Refuse a second reload for the same chunk during one recovery window. */
function recentlyReloaded(chunkUrl) {
    try {
        const record = JSON.parse(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 'null');
        return record?.url === chunkUrl && Date.now() - record.time < CHUNK_RELOAD_WINDOW_MS;
    } catch {
        return true;
    }
}

/** Record a reload guard, returning false when storage is unavailable. */
function rememberReload(chunkUrl) {
    try {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, JSON.stringify({ url: chunkUrl, time: Date.now() }));
        return true;
    } catch {
        return false;
    }
}

// Vite emits this event when a lazy chunk or one of its preload dependencies
// fails. A brief host-side rate limit should not immediately strand the app on
// an error screen: verify the failed asset without executing it, then restart
// boot so the browser imports JavaScript through the page's pinned URL.
window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    if (preloadRecoveryRunning) return;
    preloadRecoveryRunning = true;
    const chunkUrl = failedChunkUrl(event.payload);
    void (async () => {
        if (!chunkUrl) throw event.payload || new Error('Failed chunk URL unavailable');
        const bareUrl = new URL(chunkUrl, location.href);
        if (bareUrl.origin !== location.origin) {
            throw new Error('Refusing to retry a chunk from another origin');
        }
        bareUrl.search = '';
        bareUrl.hash = '';
        const isJavaScript = /\.m?js$/i.test(bareUrl.pathname);
        const integrity = isJavaScript ? chunkIntegrity(bareUrl.href) : null;
        if (recentlyReloaded(bareUrl.href)) throw new Error('Chunk reload already attempted');
        let lastError = event.payload;
        for (let attempt = 0; attempt < CHUNK_RETRY_DELAYS_MS.length; attempt += 1) {
            await waitForChunkRetry(CHUNK_RETRY_DELAYS_MS[attempt]);
            try {
                if (!isJavaScript) {
                    const retryUrl = new URL(bareUrl);
                    retryUrl.searchParams.set('xchain-preload-retry', String(attempt + 1));
                    const response = await fetch(retryUrl, { cache: 'no-store' });
                    if (!response.ok) throw new Error(`Chunk retry returned HTTP ${response.status}`);
                } else {
                    const options = { cache: 'reload', credentials: 'same-origin' };
                    if (integrity) options.integrity = integrity;
                    const response = await fetch(bareUrl.href, options);
                    if (!response.ok) throw new Error(`Chunk retry returned HTTP ${response.status}`);
                }
                if (!rememberReload(bareUrl.href)) throw new Error('Chunk reload guard unavailable');
                location.reload();
                return;
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError;
    })().catch(() => {
        renderBlockingPanel(
            'XChain Wallet could not finish loading',
            'Part of the wallet did not load. Reload the page to try again.',
        );
        hideNativeSplash();
    });
});

// A NATIVE shell whose vault plugin never registered.
//
// Checked beside the capability floor and for the same reason, but it is a
// different failure: the engine is fine, the BUILD is broken. Without this the
// app boots happily and stores the only copy of the vault in WebView storage,
// which the OS may reclaim and the user may clear from Settings - on a build
// whose backup posture (`allowBackup=false`, the iOS backup exclusion)
// guarantees there is no second copy anywhere. It works perfectly right up to
// the moment the wallet is gone, so it must not be allowed to work at all.
// In a browser this is false and nothing changes.
const floor = checkWebViewFloor();

// public/boot-check.js already refused this engine and drew the panel: same
// verdict, from the tier that runs BEFORE this bundle is parsed (the tier
// that exists because an engine too old for `type="module"` never runs a line
// of this file). Nothing to do here but leave its panel alone.
if (globalThis.__xchainBootFloor?.blocked) {
    console.warn('web: boot floor refused this engine before the bundle loaded');
    hideNativeSplash();
} else if (nativeShellIsBroken()) {
    renderBlockingPanel('XChain Wallet cannot open on this device', BROKEN_SHELL_MESSAGE);
    hideNativeSplash();
} else if (!floor.usable) {
    renderBlockingPanel(
        'This device cannot run XChain Wallet safely',
        floorFailureMessage(floor),
    );
    hideNativeSplash();
} else {
    if (floor.stale) {
        // Advice, not a gate. Logged rather than modal: the wallet works, and
        // the direct-APK audience includes de-Googled ROMs where the engine
        // ships with the OS and "just update it" is not one tap.
        console.warn(`[web] ${floorStaleMessage(floor)}`);
    }
    createRoot(container).render(<><App /><NativeShellReady /></>);
    deferNonCriticalWork(syncChainRegistry);
}
