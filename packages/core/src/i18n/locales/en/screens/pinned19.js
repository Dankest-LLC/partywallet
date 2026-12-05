// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.HwFirmwareBanner.doNotSignRecommendedFirmware': 'Do not sign yet. Install version {recommended} or newer with the vendor update tool, then reconnect and unlock the device.',
    'screen.CreateWallet.passwordsDoNotMatch': 'Passwords do not match.',
    'screen.CreateWallet.verificationCouldNotStart': 'Recovery phrase verification could not start. Go back and try again.',
    'screen.CreateWallet.wordDoesNotMatch': 'Word {position} does not match your written copy.',
    'screen.OracleConsole.olderMarketsLoadError': 'Some older markets could not be loaded. The available markets are shown below.',
    'screen.OracleConsole.refreshMarketsError': 'Could not refresh your markets. The last known markets are still shown.',
    'screen.OracleConsole.loadMarketsError': 'Could not load your markets. Check your connection and try again.',
    'screen.OrderActionPanel.orderNotOpenError': 'This order is not open. Refresh My orders and try again.',
    'screen.OrderActionPanel.cancelOrderError': 'Could not cancel the order. Try again.',
    'screen.OrderActionPanel.editOrderError': 'Could not edit the order. Try again.',
    'screen.SignMessageForm.signingUnavailable': 'Message signing is not available in this app.',
    'screen.SignMessageForm.watchOnlyCannotSign': 'This watch-only wallet cannot sign messages. Open the message on your offline signer to sign it.',
    'screen.VerifySignatureForm.verificationUnavailable': 'Signature verification is not available in this app.',
};

addEnglish(messages);

export default messages;
