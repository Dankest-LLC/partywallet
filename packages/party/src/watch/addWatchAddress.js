// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createAddress } from '../../../core/src/schemas/address.js';
import { activeChainIdsFromSettings } from '../../../core/src/flows/seedChainIds.js';
import { WATCH_MESSAGES } from './messages.js';

export const WATCH_ONLY_PATH_PREFIX = 'watch-only:';

export class InvalidWatchAddressError extends Error {
    constructor() {
        super(WATCH_MESSAGES.invalidAddress);
        this.name = 'InvalidWatchAddressError';
    }
}

export class DuplicateWatchAddressError extends Error {
    constructor(address) {
        super(WATCH_MESSAGES.duplicateAddress);
        this.name = 'DuplicateWatchAddressError';
        this.address = address;
    }
}

function requireDependency(value, name) {
    if (!value) throw new Error(`addWatchAddress: ${name} is required`);
    return value;
}

async function resolveAccount(storage, walletId, accountId) {
    if (typeof accountId === 'string' && accountId.length > 0) {
        const account = await storage.accounts.get(accountId);
        if (!account || (walletId && account.walletId !== walletId)) {
            throw new Error('addWatchAddress: account does not belong to this wallet');
        }
        return account;
    }
    if (typeof walletId === 'string' && walletId.length > 0) {
        const accounts = await storage.accounts.findBy('walletId', walletId);
        if (accounts.length > 0) return accounts[0];
        throw new Error('addWatchAddress: wallet has no account');
    }
    const accounts = await storage.accounts.list();
    if (accounts.length === 1) return accounts[0];
    throw new Error('addWatchAddress: walletId or accountId is required');
}

function sameAddress(left, right, addressType) {
    if (addressType === 'p2wpkh' || addressType === 'p2tr') {
        return left.toLowerCase() === right.toLowerCase();
    }
    return left === right;
}

function duplicateInWallet(document, account, descriptor, address, addressType) {
    const accountIds = new Set(document.accounts
        .filter((candidate) => candidate.walletId === account.walletId)
        .map((candidate) => candidate.id));
    return document.addresses.some((candidate) => (
        accountIds.has(candidate.accountId)
        && candidate.chain === descriptor.coin
        && candidate.network === descriptor.networkKind
        && sameAddress(candidate.address, address, candidate.addressType || addressType)
    ));
}

function validationType(validation, descriptor) {
    if (validation === true) return descriptor.defaultAddressType;
    if (!validation || validation.valid !== true) throw new InvalidWatchAddressError();
    if (validation.network
        && validation.network !== descriptor.id
        && validation.network !== descriptor.networkKind) {
        throw new InvalidWatchAddressError();
    }
    const addressType = validation.type || descriptor.defaultAddressType;
    if (!descriptor.addressTypes.includes(addressType)) throw new InvalidWatchAddressError();
    return addressType;
}

/**
 * Persist an account-scoped address that has no signing key.
 *
 * @param {object} dependencies
 * @param {import('../../../core/src/storage/Vault.js').Vault} dependencies.storage
 * @param {import('../../../core/src/registry/index.js').ChainRegistry} dependencies.chainRegistry
 * @param {import('../../../core/src/sdk/SDKRegistry.js').SDKRegistry} dependencies.sdkRegistry
 * @param {string} [dependencies.walletId]
 * @param {string} [dependencies.accountId]
 * @param {{ chainId: string, address: string, label?: string }} input
 */
export async function addWatchAddress({
    storage,
    chainRegistry,
    sdkRegistry,
    walletId,
    accountId,
}, {
    chainId,
    address,
    label,
}) {
    requireDependency(storage, 'storage');
    requireDependency(chainRegistry, 'chainRegistry');
    requireDependency(sdkRegistry, 'sdkRegistry');
    const descriptor = chainRegistry.get(chainId);
    if (!descriptor) throw new InvalidWatchAddressError();
    if (!['bitcoin', 'dogecoin'].includes(descriptor.coin)
        || !['mainnet', 'testnet', 'regtest'].includes(descriptor.networkKind)) {
        throw new InvalidWatchAddressError();
    }
    if (descriptor.networkKind === 'regtest') {
        const settings = await storage.settings?.get?.();
        if (!activeChainIdsFromSettings(settings, chainRegistry).includes(chainId)) {
            throw new InvalidWatchAddressError();
        }
    }

    const normalizedAddress = typeof address === 'string' ? address.trim() : '';
    if (!normalizedAddress) throw new InvalidWatchAddressError();
    const sdk = sdkRegistry.get(chainId);
    if (typeof sdk?.wallet?.validateAddress !== 'function') {
        throw new Error('addWatchAddress: SDK address validation is unavailable');
    }
    let validation;
    try {
        validation = sdk.wallet.validateAddress(normalizedAddress);
        if (validation?.valid !== true && chainId === 'dogecoin-regtest') {
            // PartyWallet fork seam: validate shared Dogecoin test and regtest prefixes.
            validation = sdkRegistry.get('dogecoin-testnet')?.wallet?.validateAddress(normalizedAddress);
            if (validation?.valid === true) validation = { ...validation, network: descriptor.id };
        }
    } catch {
        throw new InvalidWatchAddressError();
    }
    const addressType = validationType(validation, descriptor);
    const account = await resolveAccount(storage, walletId, accountId);
    const snapshot = {
        accounts: await storage.accounts.list(),
        addresses: await storage.addresses.list(),
    };
    if (duplicateInWallet(snapshot, account, descriptor, normalizedAddress, addressType)) {
        throw new DuplicateWatchAddressError(normalizedAddress);
    }

    const addressRecord = createAddress({
        accountId: account.id,
        chain: descriptor.coin,
        network: descriptor.networkKind,
        source: 'watch-only',
        addressType,
        // Mark this account-owned record as intentionally non-derivable.
        derivationPath: `${WATCH_ONLY_PATH_PREFIX}${chainId}`,
        address: normalizedAddress,
        publicKey: 'unavailable',
        label: typeof label === 'string' && label.trim()
            ? label.trim()
            : WATCH_MESSAGES.defaultLabel,
        signerId: null,
    });

    if (typeof storage.putManyGuarded === 'function') {
        await storage.putManyGuarded((document) => {
            const currentAccount = document.accounts.find((candidate) => candidate.id === account.id);
            if (!currentAccount || currentAccount.walletId !== account.walletId) {
                throw new Error('addWatchAddress: account changed before the address was saved');
            }
            if (duplicateInWallet(
                document,
                currentAccount,
                descriptor,
                normalizedAddress,
                addressType,
            )) {
                throw new DuplicateWatchAddressError(normalizedAddress);
            }
            if (document.addresses.some((candidate) => candidate.id === addressRecord.id)) {
                throw new Error(`addWatchAddress: address id collision "${addressRecord.id}"`);
            }
            return [{ store: storage.addresses, record: addressRecord }];
        });
    } else {
        await storage.addresses.put(addressRecord);
    }
    return addressRecord;
}
