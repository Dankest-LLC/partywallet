// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.SleepForm.addressWakeBlock': 'Automatically at block {block}. The address cannot wake itself early.',
    'screen.SleepForm.currentBlockRefreshFailed': 'The current block could not be refreshed. Check your connection and try again.',
    'screen.SleepForm.invalidSourceForChain': 'The selected source address is not valid for {chain}.',
    'screen.SleepForm.tokenStateReadFailed': "Could not read the token's current state. Try again in a moment.",
};

addEnglish(messages);

export default messages;
