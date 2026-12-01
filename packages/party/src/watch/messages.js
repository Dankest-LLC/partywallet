// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const WATCH_MESSAGES = Object.freeze({
    title: 'Watch an address',
    formLabel: 'Watch an address',
    intro: 'Add a public address to see its balances without storing a private key.',
    networkLabel: 'Coin',
    networkHelp: 'Choose the coin and network that this address belongs to.',
    addressLabel: 'Address',
    addressHelp: 'Enter a Bitcoin or Dogecoin address. This wallet will not be able to spend from it.',
    addressPlaceholder: 'Paste an address',
    labelLabel: 'Label',
    labelHelp: 'Give this address a name that helps you recognize it.',
    labelPlaceholder: 'Cold storage',
    add: 'Add',
    adding: 'Adding address',
    defaultLabel: 'Watch-only Address',
    requiredAddress: 'Enter an address.',
    invalidAddress: 'That address is not valid for the selected coin and network.',
    duplicateAddress: 'This address is already in this wallet.',
    unavailable: 'Watch-only addresses are not available in this shell.',
    failed: 'Could not add that address. Try again.',
});

export function watchFailureMessage(error) {
    if (error?.name === 'InvalidWatchAddressError') return WATCH_MESSAGES.invalidAddress;
    if (error?.name === 'DuplicateWatchAddressError') return WATCH_MESSAGES.duplicateAddress;
    return WATCH_MESSAGES.failed;
}
