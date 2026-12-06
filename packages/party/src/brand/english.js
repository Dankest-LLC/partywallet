// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_PRODUCT_NAME = 'PartyWallet';

const MESSAGE_OVERRIDES = Object.freeze({
    'XChain transaction receipt': 'PartyWallet transaction receipt',
    'Login with XChain': 'Login with PartyWallet',
    'Allow XChain': 'Allow PartyWallet',
    'XChain Recovery Wallet': 'PartyWallet Recovery Wallet',
    'Multi-chain wallet for the XChain platform.': 'The open-source, non-custodial wallet for Counterparty and Dogeparty.',
    'A self-custodial wallet for the XChain Platform.': 'A self-custodial wallet for Counterparty and Dogeparty.',
    'XChain': 'PartyWallet',
    'Open {tick} on the XChain explorer': 'Open {tick} on Tokenscan',
    'View on the XChain explorer': 'View on the PartyWallet explorer',
    'Pick any XChain action to compose it from its raw fields.': 'Pick any available protocol action to compose it from its raw fields.',
    'The encoder this wallet asks to build XChain actions into transactions on this network. Leave it empty to use the default.': 'The encoder this wallet asks to build Counterparty and Dogeparty actions into transactions on this network. Leave it empty to use the default.',
    'partywallet:… / bitcoin:… / address / transaction code': 'partywallet:… / bitcoin:… / dogecoin:… / address / transaction code',
    'Paste an xchain: or bitcoin: payment link, an address, or a transaction code. The wallet will identify it and open the matching next step.': 'Paste a partywallet:, counterparty:, dogeparty:, freewallet:, or dogewallet: link; a bitcoin: or dogecoin: payment link; an address; or a transaction code. The wallet will identify it and open the matching next step.',
});

const PRODUCT_PHRASES = Object.freeze([
    ['XChain Wallet', 'PartyWallet'],
    ['The XChain Platform', 'PartyWallet'],
    ['the XChain Platform', 'PartyWallet'],
    ['The XChain platform', 'PartyWallet'],
    ['the XChain platform', 'PartyWallet'],
    ['XChain Platform', 'PartyWallet'],
    ['XChain platform', 'PartyWallet'],
    ['XChain', 'PartyWallet'],
]);

/** Return a branded copy of one flat English message catalog. */
export function brandEnglishMessages(messages) {
    return Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string') return [key, value];
        if (Object.hasOwn(MESSAGE_OVERRIDES, value)) return [key, MESSAGE_OVERRIDES[value]];
        const branded = PRODUCT_PHRASES.reduce(
            (text, [source, replacement]) => text.replaceAll(source, replacement),
            value.replaceAll('docs.xchain.io', 'partywallet.io'),
        );
        return [key, branded];
    }));
}
