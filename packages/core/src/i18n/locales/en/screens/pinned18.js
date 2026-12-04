// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.AppearanceSection.saveFailed': 'Could not save appearance settings. Try again.',
    'screen.KeyboardSection.resetAllFailed': 'Could not reset shortcuts. Try again.',
    'screen.KeyboardSection.resetFailed': 'Could not reset this shortcut. Try again.',
    'screen.KeyboardSection.saveFailed': 'Could not save this shortcut. Try again.',
    'screen.ThisWalletSection.passwordChangedBiometricRetireFailed': 'Wallet password changed, but biometric unlock could not be turned off. Turn it off in Settings, then turn it on again with the new password.',
    'screen.ThisWalletSection.passwordChangeFailed': 'Could not change the wallet password.',
    'screen.ThisWalletSection.publicKeyExportFailed': 'Could not export this wallet\'s extended public keys.',
};

addEnglish(messages);

export default messages;
