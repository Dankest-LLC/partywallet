// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_VISIBLE_VIEW_IDS = Object.freeze([
    'home',
    'history',
    'action-detail',
    'alerts',
    'token-detail',
    'receive',
    'addresses',
    'watch-address',
    'view-private-key',
    'address-preferences',
    'settings',
    'wallet-picker',
    'wallet-details',
    'wallet-rename',
    'wallet-backup',
    'wallet-remove',
    'wallet-phrase',
    'account-picker',
    'account-details',
    'account-rename',
    'add-account',
    'add-wallet',
    'migrate-bip39',
    'send',
    'send-picker',
    'actions',
    'wizard',
    'description',
    'transfer',
    'mint',
    'reset-supply',
    'fair-mint',
    'destroy',
    'broadcast',
    'sweep',
    'lock',
    'dividend',
    'dispenser',
    'dispensers-list',
    'dispensers-picker',
    'dispenser-detail',
    'dispenser-explorer',
    'create-order',
    'my-orders',
    'order-detail',
    'cancel-order',
    'coinpay',
    'obligations',
    'advanced',
    'sign-message',
    'verify-signature',
    'sign-psbt',
    'market',
    'market-trade',
    'markets',
    'markets-picker',
]);

const PARTY_VISIBLE_VIEWS = new Set(PARTY_VISIBLE_VIEW_IDS);

export const PARTY_DISABLED_WATCHERS = Object.freeze([
    'DispenserEscrowWatcher',
    'GovernancePollWatcher',
    'DeadlineWatcher',
]);

const PARTY_DISABLED_WATCHER_NAMES = new Set(PARTY_DISABLED_WATCHERS);

/** Keep new upstream views hidden until PartyWallet explicitly enables them. */
export function isPartyViewVisible(viewId) {
    return typeof viewId === 'string' && PARTY_VISIBLE_VIEWS.has(viewId);
}

/** Keep local controls and remove controls that open a hidden route. */
export function filterPartyViewTargets(items) {
    return items.filter((item) => !item?.targetView || isPartyViewVisible(item.targetView));
}

/** Refuse fork-incompatible polling services at their shared startup seam. */
export function partyWatcherMayStart(watcherName, currentWatcher = null) {
    return !currentWatcher && !PARTY_DISABLED_WATCHER_NAMES.has(watcherName);
}

/** Send refused and unknown destinations to the safe shell root. */
export function partyViewOrHome(viewId) {
    return isPartyViewVisible(viewId) ? viewId : 'home';
}
