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
    '{coinTicker} is {network} itself, not an XChain token. A callback pays holders in an XChain token, so enter one of those.': '{coinTicker} is {network} itself, not a protocol token. A callback pays holders in a protocol token, so enter one of those.',
    'XChain': 'PartyWallet',
    'Open {tick} on the XChain explorer': 'Open {tick} on Tokenscan',
    'View on the XChain explorer': 'View on the PartyWallet explorer',
    'Carries an {label}': 'Carries a {label}',
    'Pick any XChain action to compose it from its raw fields.': 'Pick any available protocol action to compose it from its raw fields.',
    'The encoder this wallet asks to build XChain actions into transactions on this network. Leave it empty to use the default.': 'The encoder this wallet asks to build Counterparty and Dogeparty actions into transactions on this network. Leave it empty to use the default.',
    'Move every token balance and ownership from one address to a destination, optionally force-closing its open offers.': 'Move every token balance and ownership from one address to a destination.',
    'Permanently lock one or more settings on a token you own (supply, minting, description, and more).': 'Permanently lock a token supply and, on Counterparty, its description.',
    'Publish text, oracle value, or feed reference on-chain.': 'Publish a message or price feed update on-chain.',
    'Open a vending machine that sells your token for coin or fiat.': 'Sell your token for the network coin at a fixed or oracle price.',
    'Place an order to trade at the price you set, token for token or token for coin (such as BTC), with an optional expiry and allow/block lists.': 'Place an order to trade at the price and expiry you set, token for token or token for coin.',
    'View, edit, and cancel your open orders across every pair.': 'View and cancel your open orders across every pair.',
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

const PRESERVED_COMPATIBILITY_KEYS = new Set([
    'scan.error.unknownXchainIntent',
]);

/** Return a branded copy of one flat English message catalog. */
export function brandEnglishMessages(messages) {
    return Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string') return [key, value];
        if (PRESERVED_COMPATIBILITY_KEYS.has(key)) return [key, value];
        if (Object.hasOwn(MESSAGE_OVERRIDES, value)) return [key, MESSAGE_OVERRIDES[value]];
        const branded = PRODUCT_PHRASES.reduce(
            (text, [source, replacement]) => text.replaceAll(source, replacement),
            value.replaceAll('docs.xchain.io', 'partywallet.io'),
        );
        return [key, branded];
    }));
}
