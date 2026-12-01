// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { isPartyViewVisible } from './index.js';

const TOKEN_DETAIL_ACTION_VIEW_ALIASES = Object.freeze({
    exchange: 'markets',
    manage: 'manage-token',
    'issue-subtoken': 'wizard',
    'lock-settings': 'lock',
    artwork: 'attach-content',
    'gated-content': 'gated-publish',
    'official-list': 'project-roster',
    controller: 'controller-bind',
    bridge: 'bridge-settings',
    'shared-block-list': 'access-lists',
});

const TOKEN_DETAIL_LOCAL_ACTION_IDS = new Set([
    'hide',
    'pin',
    'price-alert',
    'stop-watching',
]);

/** Resolve a token action to the shell view it opens, or null for an in-place action. */
export function tokenDetailActionTargetView(actionId) {
    if (typeof actionId !== 'string' || !actionId) return null;
    if (TOKEN_DETAIL_LOCAL_ACTION_IDS.has(actionId)) return null;
    return TOKEN_DETAIL_ACTION_VIEW_ALIASES[actionId] || actionId;
}

/** Keep issuer actions only when PartyWallet exposes their destination view. */
export function filterPartyTokenOwnerActions(actions) {
    return actions.filter((action) => isPartyViewVisible(tokenDetailActionTargetView(action?.id)));
}
