// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { describe, expect, it, vi } from 'vitest';
import { COUNTERWALLET_DEFAULT_ADDRESS_TYPE } from '../../../../packages/core/src/crypto/index.js';
import {
    defaultAddressTypeForFormat,
    defaultAddressTypeForWallet,
} from '../../../../packages/core/src/flows/_defaultAddressType.js';
import { createAccount } from '../../../../packages/core/src/flows/createAccount.js';
import { activateChain } from '../../../../packages/core/src/flows/activateChain.js';
import { receiveAddress } from '../../../../packages/core/src/flows/receiveAddress.js';
import { dispenserAddress } from '../../../../packages/core/src/flows/dispenserAddress.js';

const CHAIN_ID = 'bitcoin-regtest';
const descriptor = {
    coin: 'bitcoin',
    networkKind: 'regtest',
    defaultAddressType: 'p2wpkh',
    addressTypes: ['p2pkh', 'p2wpkh'],
};
const chainRegistry = {
    has: (chainId) => chainId === CHAIN_ID,
    get: (chainId) => (chainId === CHAIN_ID ? descriptor : null),
};
const sdkRegistry = {
    get: () => ({ explorer: { getHistory: async () => [] } }),
};

function collection(initial = []) {
    const records = new Map(initial.map((record) => [record.id, record]));
    return {
        get: vi.fn(async (id) => records.get(id) ?? null),
        put: vi.fn(async (record) => { records.set(record.id, record); }),
        delete: vi.fn(async (id) => { records.delete(id); }),
        list: vi.fn(async () => [...records.values()]),
        findBy: vi.fn(async (field, value) => (
            [...records.values()].filter((record) => record[field] === value)
        )),
    };
}

function flowVault({ accounts = [] } = {}) {
    return {
        wallets: collection([{ id: 'wallet-1', format: 'counterwallet-legacy' }]),
        accounts: collection(accounts),
        addresses: collection(),
        settings: {
            get: vi.fn(async () => ({ fees: {}, ads: { perChain: {} } })),
            put: vi.fn(),
        },
    };
}

function signer(kind) {
    return {
        id: `signer-${kind}`,
        kind,
        getAddresses: vi.fn(async ({ startIndex, addressType }) => [{
            index: startIndex,
            path: `m/0'/0/${startIndex}`,
            address: `${kind}-${addressType}-${startIndex}`,
            publicKey: `${kind}-public-key-${startIndex}`,
        }]),
        lock: vi.fn(),
    };
}

const ACCOUNT = {
    id: 'account-1',
    walletId: 'wallet-1',
    name: 'Account 1',
    index: 0,
};
const SOURCE_DEFAULTS = [
    ['trezor', 'p2wpkh'],
    ['ledger', 'p2wpkh'],
    ['software', COUNTERWALLET_DEFAULT_ADDRESS_TYPE],
];

describe('defaultAddressTypeForFormat', () => {
    it('uses the Counterwallet default for a legacy wallet', () => {
        expect(defaultAddressTypeForFormat(descriptor, 'counterwallet-legacy'))
            .toBe(COUNTERWALLET_DEFAULT_ADDRESS_TYPE);
    });

    it.each(['bip39', 'wif-only', 'unknown', undefined])(
        'uses the descriptor default for format %s',
        (format) => {
            expect(defaultAddressTypeForFormat(descriptor, format)).toBe('p2wpkh');
        },
    );
});

describe('defaultAddressTypeForWallet', () => {
    it('uses the stored wallet format', async () => {
        const get = vi.fn().mockResolvedValue({ format: 'counterwallet-legacy' });
        const vault = { wallets: { get } };

        await expect(defaultAddressTypeForWallet(vault, 'wallet-1', descriptor))
            .resolves.toBe(COUNTERWALLET_DEFAULT_ADDRESS_TYPE);
        expect(get).toHaveBeenCalledWith('wallet-1');
    });

    it('uses the descriptor default without reading a falsy wallet id', async () => {
        const get = vi.fn();
        const vault = { wallets: { get } };

        await expect(defaultAddressTypeForWallet(vault, '', descriptor))
            .resolves.toBe('p2wpkh');
        expect(get).not.toHaveBeenCalled();
    });

    it('uses the descriptor default when a test vault has no wallet collection', async () => {
        await expect(defaultAddressTypeForWallet({}, 'wallet-1', descriptor))
            .resolves.toBe('p2wpkh');
    });

    it('uses the descriptor default when the wallet lookup fails', async () => {
        const get = vi.fn().mockRejectedValue(new Error('unavailable'));
        const vault = { wallets: { get } };

        await expect(defaultAddressTypeForWallet(vault, 'wallet-1', descriptor))
            .rejects.toThrow('unavailable');
        expect(get).toHaveBeenCalledWith('wallet-1');
    });

    it('propagates a wallet-read failure instead of resolving a legacy wallet to the BIP39 default', async () => {
        const get = vi.fn().mockRejectedValue(new Error('read failed'));
        const vault = { wallets: { get } };

        await expect(defaultAddressTypeForWallet(vault, 'wallet-1', descriptor))
            .rejects.toThrow('read failed');
    });

    it('uses the descriptor default when the wallet record does not exist', async () => {
        const get = vi.fn().mockResolvedValue(undefined);
        const vault = { wallets: { get } };

        await expect(defaultAddressTypeForWallet(vault, 'missing', descriptor))
            .resolves.toBe('p2wpkh');
    });
});

describe('flow defaults by derivation source', () => {
    it.each(SOURCE_DEFAULTS)(
        'createAccount uses %s source default %s',
        async (signerKind, expectedType) => {
            const vault = flowVault();
            const flowSigner = signer(signerKind);

            const result = await createAccount({
                walletId: 'wallet-1',
                signer: flowSigner,
                vault,
                chainRegistry,
                sdkRegistry,
                activeChainIds: [CHAIN_ID],
            });

            expect(flowSigner.getAddresses).toHaveBeenCalledWith(expect.objectContaining({
                addressType: expectedType,
            }));
            expect(result.addresses[0].address.addressType).toBe(expectedType);
        },
    );

    it.each(SOURCE_DEFAULTS)(
        'activateChain uses %s source default %s',
        async (signerKind, expectedType) => {
            const vault = flowVault({ accounts: [ACCOUNT] });
            const flowSigner = signer(signerKind);

            const result = await activateChain({
                walletId: 'wallet-1',
                chainId: CHAIN_ID,
                signer: flowSigner,
                vault,
                chainRegistry,
                sdkRegistry,
            });

            expect(flowSigner.getAddresses).toHaveBeenCalledWith(expect.objectContaining({
                addressType: expectedType,
            }));
            expect(result.addresses[0].address.addressType).toBe(expectedType);
        },
    );

    it.each(SOURCE_DEFAULTS)(
        'receiveAddress uses %s source default %s',
        async (signerKind, expectedType) => {
            const vault = flowVault({ accounts: [ACCOUNT] });
            const flowSigner = signer(signerKind);

            const result = await receiveAddress({
                walletId: 'wallet-1',
                accountId: ACCOUNT.id,
                chainId: CHAIN_ID,
                signer: flowSigner,
                vault,
                chainRegistry,
                sdkRegistry,
            });

            expect(flowSigner.getAddresses).toHaveBeenCalledWith(expect.objectContaining({
                addressType: expectedType,
            }));
            expect(result.addressType).toBe(expectedType);
        },
    );

    it.each(SOURCE_DEFAULTS)(
        'dispenserAddress uses %s source default %s',
        async (signerKind, expectedType) => {
            const vault = flowVault({ accounts: [ACCOUNT] });
            const flowSigner = signer(signerKind);

            const result = await dispenserAddress({
                walletId: 'wallet-1',
                accountId: ACCOUNT.id,
                chainId: CHAIN_ID,
                signer: flowSigner,
                vault,
                chainRegistry,
                sdkRegistry,
            });

            expect(flowSigner.getAddresses).toHaveBeenCalledWith(expect.objectContaining({
                addressType: expectedType,
            }));
            expect(result.addressType).toBe(expectedType);
        },
    );
});
