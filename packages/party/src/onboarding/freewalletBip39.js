// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import {
    bip39MnemonicToEntropy,
    isValidBip39Mnemonic,
} from '../../../core/src/crypto/mnemonic.js';
import {
    COUNTERWALLET_WORDLIST,
    COUNTERWALLET_WORDLIST_SIZE,
} from '../../../core/src/crypto/counterwallet.js';

export const FREEWALLET_BIP39_FORMAT = 'freewallet-bip39';
export const FREEWALLET_BIP39_SOURCE_PROMPT =
    'Which wallet did this recovery phrase come from?';

function counterwalletMnemonicForSeed(seed) {
    if (!(seed instanceof Uint8Array) || seed.length !== 16) {
        throw new Error('FreeWallet BIP39 import requires a 12-word phrase.');
    }

    const words = [];
    const n = BigInt(COUNTERWALLET_WORDLIST_SIZE);
    for (let offset = 0; offset < seed.length; offset += 4) {
        const x = (BigInt(seed[offset]) << 24n)
            | (BigInt(seed[offset + 1]) << 16n)
            | (BigInt(seed[offset + 2]) << 8n)
            | BigInt(seed[offset + 3]);
        const w1 = x % n;
        const quotient = x / n;
        const w2 = (quotient + w1) % n;
        const w3 = ((quotient / n) + w2) % n;
        words.push(
            COUNTERWALLET_WORDLIST[Number(w1)],
            COUNTERWALLET_WORDLIST[Number(w2)],
            COUNTERWALLET_WORDLIST[Number(w3)],
        );
    }
    return words.join(' ');
}

/**
 * Route FreeWallet's BIP39 words through the raw 16-byte seed format.
 *
 * @param {{ mnemonic: string, format?: string, origin?: string, bip39Passphrase?: string }} request
 */
export function adaptFreeWalletBip39Import(request) {
    if (request.format !== FREEWALLET_BIP39_FORMAT) return request;
    if (!isValidBip39Mnemonic(request.mnemonic)) {
        throw new Error('FreeWallet BIP39 import requires a valid BIP39 phrase.');
    }
    if ((request.bip39Passphrase ?? '').length > 0) {
        throw new Error('FreeWallet BIP39 wallets do not support a BIP39 passphrase.');
    }

    return {
        ...request,
        mnemonic: counterwalletMnemonicForSeed(
            bip39MnemonicToEntropy(request.mnemonic),
        ),
        format: 'counterwallet-legacy',
        origin: request.origin ?? 'imported-freewallet',
    };
}

/**
 * Select the derivation when history distinguishes it, or request its source.
 *
 * @param {{
 *   standardHasHistory?: boolean,
 *   freewalletHasHistory?: boolean,
 *   walletSource?: 'standard' | 'freewallet' | null,
 * }} evidence
 */
export function resolveFreeWalletBip39Format({
    standardHasHistory = false,
    freewalletHasHistory = false,
    walletSource = null,
} = {}) {
    if (walletSource === 'standard') {
        return { format: 'bip39', needsWalletSource: false, prompt: null };
    }
    if (walletSource === 'freewallet') {
        return {
            format: FREEWALLET_BIP39_FORMAT,
            needsWalletSource: false,
            prompt: null,
        };
    }
    if (standardHasHistory !== freewalletHasHistory) {
        return {
            format: standardHasHistory ? 'bip39' : FREEWALLET_BIP39_FORMAT,
            needsWalletSource: false,
            prompt: null,
        };
    }
    return {
        format: null,
        needsWalletSource: true,
        prompt: FREEWALLET_BIP39_SOURCE_PROMPT,
    };
}
