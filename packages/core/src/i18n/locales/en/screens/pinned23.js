// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.pinned23.activeNetworkSwitchUnavailable': 'Active network switching is not available in this shell.',
    'screen.pinned23.claimsLoadFailed': 'claimed rewards could not be loaded.',
    'screen.pinned23.cosignerShareUnavailable': 'Sharing cosigner keys is not available in this shell.',
    'screen.pinned23.dispenserSearchFailed': 'Could not search for dispensers. Try again.',
    'screen.pinned23.historyLoadFailed': 'Could not load history. Try again.',
    'screen.pinned23.invalidSwapActionId': 'This swap has an invalid action ID and cannot be changed.',
    'screen.pinned23.memoSeparators': 'Memo cannot contain "|" or ";".',
    'screen.pinned23.multipartUnavailable': 'Multi-part file publishing is not available on this network yet. Nothing was sent.',
    'screen.pinned23.ownedTokensLoadFailed': 'Could not load your owned tokens. Try again.',
    'screen.pinned23.predictionMarketsUnavailable': 'Prediction markets are not open on that network yet. Pick a token on another network.',
    'screen.pinned23.taprootMultisigUnavailable': 'Sending from a {brand} multisig is not available yet.',
    'screen.pinned23.transactionReasonMissing': "Couldn't send this transaction. The wallet did not record a specific reason.",
    'screen.pinned23.unexplainedRefusal': '{subject} would be refused for a reason the wallet could not explain.',
    'screen.pinned23.unsupportedAddress': '"{address}" is not a valid supported address.',
    'screen.pinned23.walletImportFailed': 'Could not import the wallet. Check the recovery phrase and try again.',
    'screen.pinned23.walletPasswordIncorrect': 'The wallet password is not right.',
};

addEnglish(messages);

export default messages;
