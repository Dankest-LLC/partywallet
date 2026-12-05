// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.BatchComposerForm.batchBroadcast': 'Batch broadcast',
    'screen.CoinpayForm.expiredDoNotPay': 'Expired, do not pay',
    'screen.CoinpayForm.expiryLossWarning': 'This payment must confirm before the payment deadline. If it confirms after the deadline, the coin is still sent but you do not receive the tokens.',
    'screen.CoinpayForm.invalidPayingAddressError': 'The paying address is not valid for this network. Return to Payments due and refresh.',
    'screen.CoinpayForm.unrecognizedNetworkError': 'This payment uses a network the wallet does not recognize. Return to Payments due and refresh.',
    'screen.DelegateVoteForm.addressNotInWalletError': 'This address is not in this wallet on this network.',
    'screen.DelegateVoteForm.delegateToHelp': 'The holder who will cast your weight on polls you do not vote on directly.',
    'screen.DelegateVoteForm.invalidDelegateAddressError': 'Delegate-to address is not valid for {network}.',
    'screen.DelegateVoteForm.invalidMemoCharactersError': 'Memo cannot contain | or ; characters.',
    'screen.DelegateVoteForm.invalidSourceAddressError': 'The selected source address is not valid for this network.',
};

addEnglish(messages);

export default messages;
