// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import sdkModule from 'xchain-sdk';
import {
    addWatchAddress,
    DuplicateWatchAddressError,
    InvalidWatchAddressError,
    WATCH_ONLY_PATH_PREFIX,
} from '../../../../packages/party/src/watch/addWatchAddress.js';
import { walletBalances } from '../../../../packages/core/src/flows/balances.js';
import { createAccount } from '../../../../packages/core/src/schemas/account.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import { Vault } from '../../../../packages/core/src/storage/Vault.js';
import { InMemoryBackend } from '../../../../packages/core/src/storage/backend.js';

const XChainSDK = sdkModule.XChainSDK ?? sdkModule.default?.XChainSDK ?? sdkModule.default;
const BTC = '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH';
const DOGE = 'DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE';
const BTC_REGTEST = 'bcrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080';
const DOGE_REGTEST = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';

function sdkFor(chainId) {
    const sdk = new XChainSDK({
        network: chainId,
        explorerUrl: 'https://example.com',
        encoderUrl: 'https://example.com',
    });
    return {
        wallet: sdk.wallet,
        getAddress: async (address) => ({
            address,
            balances: { confirmed: address === BTC ? '1.25000000' : '2.50000000', pending: '0' },
        }),
        getBalances: async () => ({ data: [], total: 0 }),
    };
}

const chainRegistry = defaultRegistry();
const sdkRegistry = { get: (chainId) => sdkFor(chainId) };

describe('addWatchAddress', () => {
    let storage;
    let account;

    beforeEach(async () => {
        storage = new Vault({
            backend: new InMemoryBackend(),
            masterKey: new Uint8Array(32).fill(23),
        });
        await storage.open();
        account = createAccount({ walletId: 'wallet-1', name: 'Main', index: 0 });
        await storage.accounts.put(account);
    });

    it.each([
        ['bitcoin-mainnet', BTC, 'p2pkh'],
        ['dogecoin-mainnet', DOGE, 'p2pkh'],
    ])('persists a valid %s address without a key', async (chainId, address, addressType) => {
        const record = await addWatchAddress({
            storage,
            chainRegistry,
            sdkRegistry,
            walletId: 'wallet-1',
            accountId: account.id,
        }, { chainId, address, label: 'Treasury' });

        expect(record).toMatchObject({
            accountId: account.id,
            source: 'watch-only',
            address,
            addressType,
            publicKey: 'unavailable',
            label: 'Treasury',
            signerId: null,
        });
        expect(record.derivationPath).toBe(`${WATCH_ONLY_PATH_PREFIX}${chainId}`);
        expect(await storage.addresses.get(record.id)).toEqual(record);
    });

    it.each([
        ['bitcoin-regtest', BTC_REGTEST],
        ['dogecoin-regtest', DOGE_REGTEST],
    ])('persists a valid %s address when regtest is active', async (chainId, address) => {
        vi.spyOn(storage.settings, 'get').mockResolvedValue({
            activeNetwork: 'regtest',
            fees: {
                'bitcoin-regtest': { strategy: 'normal' },
                'dogecoin-regtest': { strategy: 'normal' },
            },
        });
        const record = await addWatchAddress({
            storage, chainRegistry, sdkRegistry, walletId: 'wallet-1', accountId: account.id,
        }, { chainId, address, label: 'Regtest' });
        expect(record).toMatchObject({ address, network: 'regtest', source: 'watch-only' });
    });

    it('refuses a regtest address when the build configuration is mainnet-only', async () => {
        await expect(addWatchAddress({
            storage, chainRegistry, sdkRegistry, walletId: 'wallet-1', accountId: account.id,
        }, { chainId: 'bitcoin-regtest', address: BTC_REGTEST }))
            .rejects.toBeInstanceOf(InvalidWatchAddressError);
        expect(await storage.addresses.list()).toEqual([]);
    });

    it('refuses an address from a different network without writing a record', async () => {
        await expect(addWatchAddress({
            storage,
            chainRegistry,
            sdkRegistry,
            walletId: 'wallet-1',
            accountId: account.id,
        }, {
            chainId: 'dogecoin-mainnet',
            address: BTC,
        })).rejects.toBeInstanceOf(InvalidWatchAddressError);
        expect(await storage.addresses.list()).toEqual([]);
    });

    it('refuses a duplicate in the same wallet without adding a second row', async () => {
        const dependencies = {
            storage,
            chainRegistry,
            sdkRegistry,
            walletId: 'wallet-1',
            accountId: account.id,
        };
        await addWatchAddress(dependencies, { chainId: 'bitcoin-mainnet', address: BTC });
        await expect(addWatchAddress(
            dependencies,
            { chainId: 'bitcoin-mainnet', address: BTC },
        )).rejects.toBeInstanceOf(DuplicateWatchAddressError);
        expect(await storage.addresses.list()).toHaveLength(1);
    });

    it('feeds the persisted record through the Home wallet balance aggregator', async () => {
        await addWatchAddress({
            storage,
            chainRegistry,
            sdkRegistry,
            walletId: 'wallet-1',
            accountId: account.id,
        }, { chainId: 'bitcoin-mainnet', address: BTC });

        const result = await walletBalances({
            vault: storage,
            walletId: 'wallet-1',
            chainRegistry,
            sdkRegistry,
        });

        expect(result['bitcoin-mainnet']).toHaveLength(1);
        expect(result['bitcoin-mainnet'][0]).toMatchObject({
            address: BTC,
            balances: {
                native: { tick: 'BTC', quantity: '125000000', divisibility: 8 },
                tokens: [],
            },
            error: null,
        });
    });
});
