// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.BiometricRow.checkFailed': 'Could not check biometric unlock on this device.',
    'screen.BiometricRow.disableFailed': 'Biometric unlock could not be disabled.',
    'screen.BroadcastForm.messageHelp': 'Plain text recorded on-chain with this transaction. Anyone can read it, and it cannot be edited or removed later.',
    'screen.DuressPassphraseRow.saveFailed': 'Could not save the duress passphrase.',
    'screen.NotificationsSection.permissionRequestFailed': 'Could not request notification permission. Check this app in your browser or system settings.',
    'screen.NotificationsSection.updateFailed': 'Could not update {title}. Try again.',
    'screen.SellOwnershipForm.addressLoadFailed': 'Could not load your addresses. Check your connection and try again.',
    'screen.SellOwnershipForm.memoSeparatorError': 'Memo cannot contain "|" or ";".',
};

addEnglish(messages);

export default messages;
