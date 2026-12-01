// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PARTY_PROVIDER } from '../../../packages/party/src/provider.js';
import { getExtensionProvider, hasExtensionProvider } from '../../../packages/web/src/extensionWallet.js';

// Vitest runs from the repo root.
const read = (file) => readFileSync(join(process.cwd(), file), 'utf8');

afterEach(() => {
    delete globalThis.window.xchain;
    delete globalThis.window.partywallet;
});

describe('PartyWallet provider identity', () => {
    it('ignores an XChain Wallet provider on the page', () => {
        globalThis.window.xchain = { isXChainWallet: true, connect() {} };
        expect(getExtensionProvider()).toBeUndefined();
        expect(hasExtensionProvider()).toBe(false);
    });

    it('detects only a provider branded as PartyWallet', () => {
        globalThis.window.partywallet = { isXChainWallet: true };
        expect(hasExtensionProvider()).toBe(false);
        globalThis.window.partywallet = { isPartyWallet: true };
        expect(hasExtensionProvider()).toBe(true);
    });

    it('keeps the inject and content scripts on the same identifiers', () => {
        const inject = read('packages/extension/src/inject/xchainProvider.js');
        const content = read('packages/extension/src/content/contentScript.js');
        expect(inject).toContain(`Object.defineProperty(window, '${PARTY_PROVIDER.global}'`);
        expect(inject).toContain(`${PARTY_PROVIDER.brand}: true`);
        for (const id of [PARTY_PROVIDER.readyEvent, PARTY_PROVIDER.source, PARTY_PROVIDER.responseSource, PARTY_PROVIDER.eventSource]) {
            expect(inject).toContain(`'${id}'`);
        }
        for (const id of [PARTY_PROVIDER.source, PARTY_PROVIDER.responseSource, PARTY_PROVIDER.eventSource]) {
            expect(content).toContain(`'${id}'`);
        }
        const code = `${inject}\n${content}`.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
        expect(code).not.toMatch(/'xchain-inject(-response|-event)?'|isXChainWallet: true|defineProperty\(window, 'xchain'/);
    });
});
