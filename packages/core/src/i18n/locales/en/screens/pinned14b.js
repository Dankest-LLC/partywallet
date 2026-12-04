// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.ConfirmModal.couldNotCompleteRequest': 'Could not complete this request. Try again.',
    'screen.CrossChainOrderForm.broadcastTitle': 'Cross-chain order broadcast',
    'screen.CrossChainOrderForm.cannotGetNative': 'A cross-chain order cannot get native {getCoinTicker}; ask for a token on the get network.',
    'screen.CrossChainSwapForm.broadcastTitle': 'Cross-chain swap broadcast',
};

addEnglish(messages);

export default messages;
