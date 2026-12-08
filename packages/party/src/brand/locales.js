// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import {
    PARTY_ACTION_MESSAGES,
    PARTY_ADDRESS_MESSAGES,
    PARTY_BRANDING_MESSAGES,
    PARTY_CONFIRM_MESSAGES,
    brandEnglishMessages,
    PARTY_ORDER_MESSAGES,
} from './english.js';

const PARTY_SIGN_IN_CALLBACK_MESSAGES = Object.freeze({
    'party.signInCallback.confirm': 'Confirm',
    'party.signInCallback.sentence': 'Send sign-in to {host}',
    'party.signInCallback.sendTo': 'Send to',
    'party.signInCallback.connection': 'Connection',
    'party.signInCallback.httpsEncrypted': 'HTTPS, encrypted',
    'party.signInCallback.address': 'Address',
    'party.signInCallback.signingWith': 'Signing with',
    'party.signInCallback.signature': 'Signature',
    'party.signInCallback.attached': 'Attached',
    'party.signInCallback.signedMessage': 'Signed message',
    'party.signInCallback.cancelSendsNothing': 'Cancel sends nothing.',
    'party.signInCallback.signatureStays': 'The signature stays on this device.',
    'party.signInCallback.cancel': 'Cancel',
    'party.signInCallback.send': 'Send',
    'party.signInCallback.done': 'Done',
    'party.signInCallback.sent': 'Sent to {host}.',
    'party.signInCallback.sentUnconfirmed': 'Sent to {host}. The site did not confirm it arrived.',
    'party.signInCallback.notSent': 'Not sent. {host} could not be reached.',
});

// PartyWallet fork-only shared surfaces keep their copy outside upstream catalogs.
export const PARTY_FORK_MESSAGES = Object.freeze({
    ...PARTY_ACTION_MESSAGES,
    ...PARTY_ADDRESS_MESSAGES,
    ...PARTY_BRANDING_MESSAGES,
    ...PARTY_CONFIRM_MESSAGES,
    ...PARTY_ORDER_MESSAGES,
    ...PARTY_SIGN_IN_CALLBACK_MESSAGES,
    'party.actions.fairMint': 'Fair mint',
    'party.actions.fairMintDescription': 'Mint from an open Counterparty fair minter.',
    'party.actions.fairMintUnavailable': 'Fair mint is not available on {protocol}.',
    'party.actions.resetSupply': 'Reset supply',
    'party.actions.resetSupplyDescription': 'Replace the supply of an unlocked token you own.',
    'party.broadcast.feedValue': 'Feed value',
    'party.broadcast.feeFraction': 'Fee fraction',
    'party.broadcast.timestamp': 'Timestamp',
    'party.common.bytes': 'bytes',
    'party.common.memo': 'Memo',
    'party.common.protocolDefault': 'Protocol default',
    'party.compose.noFeeCoins': 'This address has no {ticker} to pay the network fee. Add {ticker} to it and try again.',
    'party.createOrder.balanceLoading': 'Give balance is still loading. Wait before placing the order.',
    'party.dispenser.balanceLoading': 'Escrow balance is still loading. Wait before creating the dispenser.',
    'party.destroy.tag': 'Tag',
    'party.dispenser.fiatAmountPerFill': 'Fiat amount per fill',
    'party.dividend.protocolFeeBalance': 'The protocol fee is {fee} {tick}, but this address holds {balance} {tick}.',
    'party.explorer.tokenscan': 'Tokenscan',
    'party.send.invalidPaymentAmount': 'This payment request contains an invalid amount.',
    'party.send.invalidPaymentToken': 'This payment request contains an invalid token.',
    'party.send.memoFormat': 'Memo format',
    'party.send.paymentLinkFilled': 'Payment details filled from the pasted payment link.',
    'party.send.rawHex': 'Raw hex',
    'party.send.text': 'Text',
    'party.sweep.hexMemo': 'Hex memo',
    'party.sweep.hexMemoHelp': 'Treat the memo as hexadecimal bytes instead of text.',
    'party.tokenAdmin.everythingLockedForProtocol': 'Everything is already locked for this protocol.',
    'party.tokenAdmin.lockDescriptionLast': 'Lock the description last. Counterparty will not allow any more token changes after it is locked.',
});

const PSEUDO_RTL_OPEN = '\u200f⟦';
const PSEUDO_RTL_CLOSE = '⟧';

export const PSEUDO_RTL_MESSAGE_OVERRIDES = Object.freeze({
    'screen.scanRoute.pasteHelp': `${PSEUDO_RTL_OPEN}Paste a partywallet:, counterparty:, dogeparty:, freewallet:, or dogewallet: link; a bitcoin: or dogecoin: payment link; an address; or a transaction code. The wallet will identify it and open the matching next step.${PSEUDO_RTL_CLOSE}`,
});

const PARTY_MESSAGE_ALIASES = Object.freeze({
    'migration.defaultWalletName': 'party.migration.defaultWalletName',
    'migration.encryptingWallet': 'party.migration.encryptingWallet',
    'migration.whyUpgrade': 'party.migration.whyUpgrade',
    'settings.backup.saveTheWalletAddressesLabels': 'party.settings.backup.exportDescription',
    'settings.backup.httpsExampleComMyBackup': 'party.settings.backup.exampleUrl',
});

function aliasedPartyMessages(messages) {
    return Object.fromEntries(Object.entries(PARTY_MESSAGE_ALIASES).map(([key, partyKey]) => (
        [key, messages[partyKey]]
    )));
}

const pseudoRtlForkMessages = Object.freeze(Object.fromEntries(
    Object.entries(PARTY_FORK_MESSAGES).map(([key, value]) => [
        key,
        `${PSEUDO_RTL_OPEN}${value}${PSEUDO_RTL_CLOSE}`,
    ]),
));

const BRAND_LOCALE_LOADERS = Object.freeze({
    'ar': () => import('./locales/ar.js'),
    'es': () => import('./locales/es.js'),
    'ja': () => import('./locales/ja.js'),
    'ko': () => import('./locales/ko.js'),
    'pt-BR': () => import('./locales/pt-BR.js'),
    'ru': () => import('./locales/ru.js'),
    'zh-CN': () => import('./locales/zh-CN.js'),
});
const BRAND_LOCALE_CACHE = new Map();

// English fallback keeps a new security prompt complete while translators catch up.
function withSignInCallbackFallback(localeMessages) {
    if (!localeMessages) return localeMessages;
    return {
        ...localeMessages,
        forkMessages: Object.freeze({
            ...PARTY_SIGN_IN_CALLBACK_MESSAGES,
            ...(localeMessages.forkMessages || {}),
        }),
    };
}

/** Cache a fork pack that arrived with its upstream locale module. */
export function registerBrandLocaleMessages(locale, localeMessages) {
    BRAND_LOCALE_CACHE.set(locale, localeMessages);
    return localeMessages;
}

/** Load the fork copy that travels with one lazy upstream locale. */
export async function loadBrandLocaleMessages(locale) {
    if (locale === 'en') {
        return { forkMessages: PARTY_FORK_MESSAGES, overrides: {} };
    }
    if (locale === 'pseudo-rtl') {
        return {
            forkMessages: pseudoRtlForkMessages,
            overrides: PSEUDO_RTL_MESSAGE_OVERRIDES,
        };
    }
    const cached = BRAND_LOCALE_CACHE.get(locale);
    if (cached) return withSignInCallbackFallback(cached);
    const loader = BRAND_LOCALE_LOADERS[locale];
    if (!loader) return null;
    return withSignInCallbackFallback(registerBrandLocaleMessages(locale, (await loader()).default));
}

export const LOCALIZED_OVERRIDE_KEYS = Object.freeze([
    'actionDetail.receipt.shareTitle',
    'extension.sign.loginTitle',
    'hardwareConnect.connect.allow',
    'migration.defaultWalletName',
    'onboarding.welcomeTagline',
    'scan.pastePlaceholder',
    'screen.scanRoute.pasteHelp',
    'settings.about.aSelfCustodialWalletFor',
    'settings.about.logoAlt',
    'settings.help.endpoints.encoderUrl',
    'tokenDetail.actions.explorerTitle',
]);

const PRODUCT_PHRASES = Object.freeze([
    ['XChain Wallet', 'PartyWallet'],
    ['XChain Platform', 'PartyWallet'],
    ['XChain platform', 'PartyWallet'],
    ['XChain', 'PartyWallet'],
    ['إكس تشين', 'PartyWallet'],
]);

const PRESERVED_COMPATIBILITY_KEYS = new Set([
    'scan.error.unknownXchainIntent',
]);

/** Apply the English rules inside pseudo-RTL's display markers. */
function brandPseudoRtlMessages(messages) {
    const branded = Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string'
            || !value.startsWith(PSEUDO_RTL_OPEN)
            || !value.endsWith(PSEUDO_RTL_CLOSE)) {
            return [key, value];
        }
        const inner = value.slice(PSEUDO_RTL_OPEN.length, -PSEUDO_RTL_CLOSE.length);
        const branded = brandEnglishMessages({ [key]: inner });
        return [key, `${PSEUDO_RTL_OPEN}${branded[key]}${PSEUDO_RTL_CLOSE}`];
    }));
    return Object.assign(branded, PSEUDO_RTL_MESSAGE_OVERRIDES);
}

/** Return a branded copy of one flat translated message catalog. */
export function brandLocaleMessages(locale, messages, localeMessages = null) {
    if (locale === 'en') {
        return Object.assign(
            brandEnglishMessages(messages),
            aliasedPartyMessages(PARTY_FORK_MESSAGES),
            PARTY_FORK_MESSAGES,
        );
    }
    if (locale === 'pseudo-rtl') {
        return Object.assign(
            brandPseudoRtlMessages(messages),
            aliasedPartyMessages(pseudoRtlForkMessages),
            pseudoRtlForkMessages,
        );
    }
    const resolvedLocaleMessages = localeMessages || BRAND_LOCALE_CACHE.get(locale);
    const overrides = resolvedLocaleMessages?.overrides || {};
    const forkMessages = resolvedLocaleMessages?.forkMessages || {};
    const branded = Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string' || PRESERVED_COMPATIBILITY_KEYS.has(key)) {
            return [key, value];
        }
        let text = value
            .replaceAll('docs.xchain.io', 'partywallet.io')
            .replaceAll('المستندات.xchain.io', 'partywallet.io')
            .replaceAll('إكس تشين:', 'partywallet:');
        for (const [source, replacement] of PRODUCT_PHRASES) {
            text = text.replaceAll(source, replacement);
        }
        return [key, text];
    }));
    return Object.assign(branded, aliasedPartyMessages(forkMessages), forkMessages, overrides);
}
