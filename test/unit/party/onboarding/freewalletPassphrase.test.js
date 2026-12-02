// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import { importMnemonic } from '../../../../packages/core/src/flows/importMnemonic.js';
import { unlockWalletRecord } from '../../../../packages/core/src/flows/unlockWallet.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { adaptXChainSDK } from '../../../../packages/core/src/sdk/defaultFactory.js';
import { SDKRegistry } from '../../../../packages/core/src/sdk/SDKRegistry.js';
import { Vault } from '../../../../packages/core/src/storage/Vault.js';
import { InMemoryBackend } from '../../../../packages/core/src/storage/backend.js';
import {
    FREEWALLET_BIP39_FORMAT,
    FREEWALLET_BIP39_SOURCE_PROMPT,
    resolveFreeWalletBip39Format,
} from '../../../../packages/party/src/onboarding/freewalletBip39.js';

const require = createRequire(import.meta.url);
const { XChainSDK } = require('xchain-sdk');
const fixture = JSON.parse(readFileSync(
    new URL('../../../fixtures/party/freewallet-passphrases.json', import.meta.url),
    'utf8',
));

const KDF_PARAMS = {
    algorithm: 'argon2id',
    salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
    iterations: 1,
    memory: 8192,
    parallelism: 1,
};

async function deriveImportedAddresses(vector) {
    const chainRegistry = defaultRegistry();
    const sdkRegistry = new SDKRegistry({
        chainRegistry,
        sdkFactory: adaptXChainSDK(XChainSDK),
        rateLimiter: null,
    });
    const vault = new Vault({
        backend: new InMemoryBackend(),
        masterKey: new Uint8Array(32).fill(29),
        autoSave: false,
    });
    await vault.open();

    const masterKey = new Uint8Array(32).fill(17);
    let signer;
    try {
        const imported = await importMnemonic({
            password: 'public-vector-password',
            mnemonic: vector.phrase,
            format: vector.format,
            vault,
            chainRegistry,
            sdkRegistry,
            activeChainIds: [vector.chainId],
            kdfParams: KDF_PARAMS,
            masterKey,
        });
        signer = await unlockWalletRecord({
            wallet: imported.wallet,
            masterKey,
            chainRegistry,
            sdkRegistry,
        });
        const addresses = await signer.getAddresses({
            chainId: vector.chainId,
            accountIndex: 0,
            change: 0,
            startIndex: 0,
            count: 3,
            addressType: vector.addressType,
        });
        return addresses.map(({ address }) => address);
    } finally {
        signer?.lock();
        masterKey.fill(0);
        sdkRegistry.invalidateAll();
        await vault.close();
    }
}

describe('FreeWallet and DogeWallet passphrase parity', () => {
    it.each(fixture.vectors)('$name', async (vector) => {
        expect(vector.producedBy).toMatch(/vendored/);
        await expect(deriveImportedAddresses(vector)).resolves.toEqual(vector.addresses);
    });
});

describe('FreeWallet BIP39 import selection', () => {
    it.each([
        [true, false, 'bip39'],
        [false, true, FREEWALLET_BIP39_FORMAT],
    ])('uses the only derivation with history', (
        standardHasHistory,
        freewalletHasHistory,
        format,
    ) => {
        expect(resolveFreeWalletBip39Format({
            standardHasHistory,
            freewalletHasHistory,
        })).toEqual({ format, needsWalletSource: false, prompt: null });
    });

    it.each([
        [false, false],
        [true, true],
    ])('asks for the source when history is ambiguous', (
        standardHasHistory,
        freewalletHasHistory,
    ) => {
        expect(resolveFreeWalletBip39Format({
            standardHasHistory,
            freewalletHasHistory,
        })).toEqual({
            format: null,
            needsWalletSource: true,
            prompt: FREEWALLET_BIP39_SOURCE_PROMPT,
        });
    });

    it.each([
        ['standard', 'bip39'],
        ['freewallet', FREEWALLET_BIP39_FORMAT],
    ])('honors an explicit wallet source', (walletSource, format) => {
        expect(resolveFreeWalletBip39Format({ walletSource })).toEqual({
            format,
            needsWalletSource: false,
            prompt: null,
        });
    });
});
