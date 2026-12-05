// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.pinned21.actionText.controlCharacters': '{label} cannot contain control characters.',
    'screen.pinned21.actionText.directionControls': '{label} cannot contain text-direction control characters.',
    'screen.pinned21.actionText.zeroWidth': '{label} cannot contain zero-width characters.',
    'screen.pinned21.linkForm.selfLink': 'Cannot link an action to itself.',
    'screen.pinned21.linkForm.verifyAction1': 'Could not verify Action 1. Check the number and try again.',
    'screen.pinned21.migrate.secondWalletUnsupported': 'Adding a second wallet is not supported in this version of the app.',
    'screen.pinned21.migrate.wordMismatch': 'Word {position} does not match your recovery phrase.',
    'screen.pinned21.order.notOwned': 'This order was placed by an address that is not in this wallet, so this wallet cannot change it.',
    'screen.pinned21.submit.notOnBitcoin': '{action} version {version} cannot be sent from a Bitcoin address. Send it from an address on another network, or remove that action.',
    'screen.pinned21.submit.signedNotBroadcast': 'Your transaction is signed but could not reach the network. It is waiting in the queued-transactions banner and only goes out when you broadcast it from there; the wallet reminds you when the network is back. Do not submit this again.',
    'screen.pinned21.submit.signedNotBroadcastUnsaved': 'Your signed transaction could not be saved to the queue. It is held only in this window and will be lost if the window closes. Broadcast it now from the queued-transactions banner, or copy the signed bytes first.',
    'screen.pinned21.swap.notOwned': 'This swap was placed by an address that is not in this wallet, so this wallet cannot change it.',
    'screen.pinned21.wipe.appFailure': 'Could not clear the wallet data this app stores on your computer: {reason}',
    'screen.pinned21.wipe.appNoReason': 'the app did not say why',
    'screen.pinned21.wipe.browser': 'Could not clear the wallet data this browser stores: {reason}',
    'screen.pinned21.wipe.browserNoReason': 'the browser did not say why',
};

addEnglish(messages);

export default messages;
