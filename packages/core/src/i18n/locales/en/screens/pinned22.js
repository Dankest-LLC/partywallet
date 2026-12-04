// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.pinned22.addAccountUnavailable': 'Adding accounts is not available in this shell.',
    'screen.pinned22.allowedActionsHelp': 'Choose which actions the agent may sign. The agent can never sign an action that is not selected.',
    'screen.pinned22.copyUnavailable': 'Copy is not available here. Use Report a Problem to describe what happened.',
    'screen.pinned22.memoDelimiter': 'Memo cannot contain "|" or ";".',
    'screen.pinned22.pickedFileReadFailed': 'The picked file could not be read. Choose it again.',
    'screen.pinned22.platformTokenSearchFailed': 'Could not search all platform tokens. Try again.',
    'screen.pinned22.predictionMarketsLoadFailed': 'Could not load prediction markets. Try again.',
    'screen.pinned22.psbtRefusal': 'This transaction spends from your wallet and carries XChain action data the wallet cannot read. It will not sign what it cannot show you. Turn on developer mode if you need to inspect and sign it anyway.',
    'screen.pinned22.queuedBroadcastFailed': 'Could not send this transaction. It is still waiting to send. Try again.',
    'screen.pinned22.renameAccountUnavailable': 'messaging.renameAccount is not available in this shell.',
    'screen.pinned22.renameWalletUnavailable': 'messaging.renameWallet is not available in this shell.',
    'screen.pinned22.slowChain': '{chain} is not responding. Its assets appear when it answers.',
    'screen.pinned22.subtokenBridgeUnavailable': '{tick} is a subtoken. Subtokens cannot be bridged yet, so it can only move on {coin}.',
    'screen.pinned22.uploadEnded': 'This upload has ended and cannot be continued.',
    'screen.pinned22.walletLoadFailed': 'Could not load your wallets. Try again.',
    'screen.pinned22.walletSwitchUnavailable': 'Wallet switching is not available here.',
};

addEnglish(messages);

export default messages;
