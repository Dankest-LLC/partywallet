// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_PRODUCT_NAME = 'PartyWallet';

export const PARTY_ADDRESS_MESSAGES = Object.freeze({
    'party.address.watchOnlyCannotSign': 'This address is watch-only, so it cannot sign transactions.',
    'party.signMessage.foreignAddress': 'This link requests an address that this wallet cannot sign for.',
});

export const PARTY_ACTION_MESSAGES = Object.freeze({
    'party.actions.moveToUtxo': 'Move to UTXO',
});

export const PARTY_CONFIRM_MESSAGES = Object.freeze({
    'party.confirm.assets': 'Assets',
    'party.confirm.destinationAddress': 'Destination address',
    'party.confirm.destinationOutput': 'Destination output',
    'party.confirm.escrowQuantity': 'Escrow quantity',
    'party.confirm.givePerFill': 'Give per fill',
    'party.confirm.holdersOf': 'Holders of',
    'party.confirm.outpoint': 'Outpoint',
    'party.confirm.price': 'Price',
    'party.confirm.quantity': 'Quantity',
    'party.confirm.returnsToOwningAddress': 'Returns to owning address',
    'party.confirm.token': 'Token',
    'party.psbt.nativePaymentManySummary': 'Send {amount} {ticker} to {count} recipients.',
    'party.psbt.nativePaymentSummary': 'Send {amount} {ticker} to {to}.',
    'party.psbt.recipientLabel': 'Recipient {number}',
    'party.psbt.recipientValue': '{amount} {ticker} to {to}',
    'party.psbt.unreadableAction': 'The protocol action inside this transaction could not be read.',
    'party.psbt.unreadableActionBecause': 'The protocol action inside this transaction could not be read because {reason}.',
    'party.psbt.unreadableRefusal': "This transaction spends from your wallet and carries protocol action data the wallet can't read. It won't sign what it can't show you. Turn on developer mode if you need to inspect and sign it anyway.",
});

export const PARTY_ORDER_MESSAGES = Object.freeze({
    'party.createOrder.dogepartyMinimum': 'DOGE amount must be at least 1 DOGE.',
    'party.createOrder.giveAmountExceedsAvailable': 'Give amount exceeds the available balance.',
    'party.createOrder.protocolDefaultBlocks': 'Protocol default ({blocks} blocks)',
});

export const PARTY_BRANDING_MESSAGES = Object.freeze({
    'party.migration.defaultWalletName': 'PartyWallet Recovery Wallet',
    'party.migration.encryptingWallet':
        'PartyWallet is encrypting the new wallet with your password. This can take a minute on some devices. Keep the app open. Your legacy wallet stays unchanged.',
    'party.migration.whyUpgrade':
        'This makes a new wallet with a standard recovery phrase and new addresses. You write down the new phrase, then move your tokens from the old wallet into the new one. Coins (BTC and DOGE) move only when you send them yourself, so keep some for network fees. The old wallet stays on this device unchanged.',
    'party.settings.backup.exportDescription':
        'Save the wallet, addresses, labels, contacts, settings, and pending transactions in an encrypted .partywallet file that requires its separate backup password.',
    'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
});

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
