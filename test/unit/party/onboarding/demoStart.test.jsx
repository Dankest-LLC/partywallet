// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import * as branding from '../../../../packages/core/src/branding/branding.js';
import { deriveMasterKey, makeFreshKdfParams } from '../../../../packages/core/src/crypto/kdf.js';
import { LICENSE_VERSION } from '../../../../packages/core/src/buildInfo.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';
import { InMemoryBackend } from '../../../../packages/core/src/storage/backend.js';
import { Vault } from '../../../../packages/core/src/storage/Vault.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { Onboarding } from '../../../../packages/core/src/shared/routes/Onboarding.jsx';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';

const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

async function hostImport() {
    const password = 'demo';
    const kdfParams = makeFreshKdfParams({ iterations: 1, memory: 8 * 1024 });
    const masterKey = deriveMasterKey(password, kdfParams);
    const vault = new Vault({ backend: new InMemoryBackend(), masterKey });
    await vault.open();

    const chainRegistry = defaultRegistry();
    const sdkRegistry = new SDKRegistry({
        chainRegistry,
        rateLimiter: null,
        sdkFactory: ({ network }) => ({
            wallet: {
                deriveAddress: (publicKey, { type }) => `${network}:${type}:${publicKey}`,
            },
        }),
    });
    const host = createBackgroundHost({
        vault,
        chainRegistry,
        sdkRegistry,
        broadcastQueueStorage: null,
        signThrottleStorage: null,
        logConsoleStorage: null,
    });

    return async (request) => {
        const response = await host.handle({
            type: 'wallet.add.import',
            request: { ...request, mnemonic: MNEMONIC, kdfParams, masterKey },
        });
        if (!response.ok) throw new Error(response.error?.message || 'Host import failed.');
        return response.result;
    };
}

beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('xc:licenseAcceptedAt', new Date().toISOString());
    localStorage.setItem('xc:licenseAcceptedVersion', LICENSE_VERSION);
    localStorage.setItem('xc:onboardingExplainerSeenAt', new Date().toISOString());
});

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('PartyWallet demo onboarding', () => {
    it('renders PartyWallet as the visible heading directly below the logo', () => {
        const { container } = render(
            <MessagingProvider shell="web" messaging={{}}>
                <Onboarding onCreate={() => {}} onImport={() => {}} />
            </MessagingProvider>,
        );

        const welcome = container.querySelector('[data-onboarding-welcome-header]');
        const logo = welcome.querySelector('[data-onboarding-welcome-logo]');
        const heading = screen.getByRole('heading', { level: 1, name: branding.PRODUCT_NAME });
        expect(branding.PRODUCT_NAME).toBe('PartyWallet');
        expect(heading).not.toHaveClass('sr-only');
        expect(logo.nextElementSibling).toBe(heading);

        const css = readFileSync(
            'packages/core/src/shared/routes/Onboarding.module.css',
            'utf8',
        );
        expect(css).toMatch(/\.welcomeTitle\s*\{[^}]*font-size:\s*var\(--xc-type-page-title-size\);/s);
        expect(css).toMatch(/\.welcomeTitle\s*\{[^}]*font-weight:\s*var\(--xc-type-page-title-weight\);/s);
    });

    it('imports through the real background host using only registered chains', async () => {
        const importMnemonic = vi.fn(await hostImport());
        const onDemoEntered = vi.fn();

        render(
            <MessagingProvider shell="web" messaging={{ importMnemonic }}>
                <Onboarding
                    onCreate={() => {}}
                    onImport={() => {}}
                    onDemoEntered={onDemoEntered}
                />
            </MessagingProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Try Demo' }));
        await waitFor(() => expect(onDemoEntered).toHaveBeenCalledTimes(1));

        const requested = importMnemonic.mock.calls[0][0].activeChainIds;
        const registered = defaultRegistry().supportedChains().map(({ id }) => id);
        expect(requested).toEqual(expect.arrayContaining([
            'bitcoin-mainnet',
            'dogecoin-mainnet',
        ]));
        expect(requested.every((id) => registered.includes(id))).toBe(true);
        expect(requested.some((id) => id.startsWith('litecoin-'))).toBe(false);
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
