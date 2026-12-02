// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { Button } from '@xchain-wallet/core/ui';
import { bip39MnemonicToSeed } from '../../../core/src/crypto/mnemonic.js';
import { counterwalletMnemonicToSeedBytes } from '../../../core/src/crypto/counterwallet.js';
import { derive, hdKeyFromSeed, zeroDerivedKey } from '../../../core/src/crypto/hd.js';
import { deriveImportedKeyAddress } from '../../../core/src/shared/utils/wifImportPreview.js';
import {
    FREEWALLET_BIP39_FORMAT,
    FREEWALLET_BIP39_SOURCE_PROMPT,
    adaptFreeWalletBip39Import,
    resolveFreeWalletBip39Format as resolveFreewalletPhraseSource,
} from './freewalletBip39.js';

const HISTORY_ADDRESS_COUNT = 10;

function addressesForSeed(seed, descriptor, format) {
    const addressType = format === 'bip39' ? descriptor.defaultAddressType : 'p2pkh';
    const root = hdKeyFromSeed(seed);
    const addresses = [];
    try {
        for (let index = 0; index < HISTORY_ADDRESS_COUNT; index += 1) {
            const path = format === 'bip39'
                ? descriptor.derivationPaths[addressType].replace(/A'\/C\/I$/, `0'/0/${index}`)
                : `m/0'/0/${index}`;
            const key = derive(root, path);
            try {
                addresses.push(deriveImportedKeyAddress(descriptor, addressType, {
                    publicKeyHex: key.publicKeyHex,
                }));
            } finally {
                zeroDerivedKey(key);
            }
        }
        return addresses;
    } finally {
        root.privateKey?.fill(0);
        root.chainCode?.fill(0);
    }
}

function hasActions(answer) {
    return Array.isArray(answer?.actions) && answer.actions.length > 0;
}

/**
 * Check both candidate derivations with one bulk history read each.
 *
 * @param {{
 *   mnemonic: string,
 *   bip39Passphrase?: string,
 *   descriptor: object,
 *   getWalletHistoryBatch: (request: object) => Promise<object>,
 * }} options
 */
export async function probeFreewalletPhraseSource({
    mnemonic,
    bip39Passphrase = '',
    descriptor,
    getWalletHistoryBatch,
}) {
    const standardSeed = await bip39MnemonicToSeed(mnemonic, bip39Passphrase);
    const adapted = adaptFreeWalletBip39Import({
        mnemonic,
        format: FREEWALLET_BIP39_FORMAT,
    });
    const freewalletSeed = counterwalletMnemonicToSeedBytes(adapted.mnemonic);
    try {
        const standardAddresses = addressesForSeed(standardSeed, descriptor, 'bip39');
        const freewalletAddresses = addressesForSeed(
            freewalletSeed,
            descriptor,
            'counterwallet-legacy',
        );
        const reads = await Promise.allSettled([
            getWalletHistoryBatch({
                chainId: descriptor.id,
                addresses: standardAddresses,
                limit: 1,
            }),
            getWalletHistoryBatch({
                chainId: descriptor.id,
                addresses: freewalletAddresses,
                limit: 1,
            }),
        ]);
        const bothSucceeded = reads.every(({ status }) => status === 'fulfilled');
        return resolveFreewalletPhraseSource({
            standardHasHistory: bothSucceeded && hasActions(reads[0].value),
            freewalletHasHistory: bothSucceeded && hasActions(reads[1].value),
        });
    } finally {
        standardSeed.fill(0);
        freewalletSeed.fill(0);
    }
}

export function FreewalletSourceChoice({ disabled = false, onChoose }) {
    return (
        <fieldset>
            <legend>{FREEWALLET_BIP39_SOURCE_PROMPT}</legend>
            <p>Choose FreeWallet if you created it there. Otherwise choose another wallet.</p>
            <Button
                type="button"
                variant="secondary"
                onClick={() => onChoose('freewallet')}
                disabled={disabled}
            >
                FreeWallet
            </Button>
            <Button
                type="button"
                variant="secondary"
                onClick={() => onChoose('standard')}
                disabled={disabled}
            >
                Another wallet
            </Button>
        </fieldset>
    );
}
