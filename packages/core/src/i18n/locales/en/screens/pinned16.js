// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.AddressList.deleteFailed': 'Could not delete that address. Try again.',
    'screen.AddressList.labelSaveFailed': 'Could not save that label. Try again.',
    'screen.AddressList.loadFailed': 'Could not load the addresses for this wallet. Try again.',
    'screen.AddressList.recoveryPhraseKeySafe': 'Its key comes from your recovery phrase, so it is not lost: Add address > Generate re-derives the lowest missing address before any new one.',
    'screen.AddressList.switchFailed': 'Could not switch to that address. Try again.',
    'screen.CallbackForm.blockPending': 'Callback is not allowed until block {block}. The network is at {height}.',
    'screen.CallbackForm.incompleteConfiguration': 'This token does not have a complete callback configuration.',
    'screen.CallbackForm.invalidSourceAddress': 'The selected source address is not valid for this network.',
    'screen.CallbackForm.partialPayoutUnverifiable': 'The callback payout is at least {payout} {ticker}, and this wallet cannot read every holder, so it cannot confirm this address holds enough {ticker} to cover it.',
    'screen.CallbackForm.refreshFailed': 'Could not refresh callback terms, block height, and payout. Try again.',
    'screen.DisplaySection.resetMessage': 'This restores all balance display options and clears pinned tokens, hidden tokens, and saved list preferences. This cannot be undone.',
    'screen.DisplaySection.saveFailed': 'Could not save this display preference. Try again.',
    'screen.FeesSection.saveFailed': 'Could not save this fee setting. Try again.',
    'screen.HardwareFirstRun.passwordMismatch': 'Passwords do not match.',
    'screen.PairPartnerWallet.addRecoveryWalletFailed': 'Could not add the recovery phrase as a wallet.',
    'screen.PairPartnerWallet.addWalletUnavailable': 'Adding a wallet is not available in this shell.',
    'screen.PairPartnerWallet.codeBuildFailed': "Could not build this wallet's pairing code.",
    'screen.PairPartnerWallet.pairingFailed': 'The two wallets could not be paired.',
    'screen.PairPartnerWallet.pairingUnavailable': 'Wallet pairing is not available in this shell.',
};

addEnglish(messages);

export default messages;
