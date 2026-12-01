// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_ACTION_REFUSAL_NAME = 'PartyActionRefusalError';

const FREE_FAIRMINT_AMOUNT_MESSAGE =
    'Amount must be empty for a free fair mint because the minter sets the quantity.';

export function freeFairmintAmountRefusal() {
    const error = new TypeError(FREE_FAIRMINT_AMOUNT_MESSAGE);
    error.name = PARTY_ACTION_REFUSAL_NAME;
    error.code = 'PARTY_ACTION_INVALID';
    error.field = 'AMOUNT';
    return error;
}

/** Return only fork refusals whose complete user copy is allowlisted here. */
export function partyActionFieldRefusal(error) {
    if (!error || typeof error !== 'object') return null;
    if (error.name !== PARTY_ACTION_REFUSAL_NAME) return null;
    if (error.message !== FREE_FAIRMINT_AMOUNT_MESSAGE) return null;
    return { field: 'AMOUNT', message: FREE_FAIRMINT_AMOUNT_MESSAGE };
}
