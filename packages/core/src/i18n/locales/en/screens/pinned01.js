// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.ParallelComposer.actionUnavailableOnChain': 'Row {row}: {action} is not available on {chain}.',
    'screen.ParallelComposer.actionUnavailableInBuild': 'Row {row}: {action} is not available in this build.',
    'screen.ParallelComposer.backToComposer': 'Back to composer',
    'screen.ParallelComposer.batchStepUnavailableInBuild': 'Row {row}: a BATCH step is not available in this build.',
    'screen.ParallelComposer.noRollbackLabel': 'No rollback:',
    'screen.ParallelComposer.rawActionHelp': 'The raw action this row sends. Each row is its own transaction, signed and broadcast one after another; the queue is not atomic, so a later failure does not undo an earlier transaction.',
    'screen.ParallelComposer.resumePartWay': 'Your earlier run stopped part-way. {sent} {sent, plural, one {row was} other {rows were}} already broadcast and will not be sent again. {unsent} {unsent, plural, one {row has} other {rows have}} not been sent yet.',
    'screen.ParallelComposer.rowTitle': 'Row {row}',
    'screen.SweepForm.invalidAddress': 'This is not a valid {chainName} address. Check it for typos.',
    'screen.SweepForm.memoInvalidCharacters': 'Memo cannot contain "|" or ";".',
    'screen.SweepForm.recoverKeysFailed': 'Could not recover unlock keys. Check your connection and try again.',
    'screen.SweepForm.sweepDetails': 'Sweep Details',
    'screen.AdvancedActionsForm.signerModeUnavailable': 'This wallet is in signer mode, so Advanced action is unavailable. Use Sign transaction to sign an unsigned transaction from a watch-only wallet. The wallet mode is shown on Wallet Details.',
};

addEnglish(messages);

export default messages;
