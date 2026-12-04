// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'The network accepted this transaction but did NOT confirm every command in it ({accepted} of {total} confirmed). The rest carry no network approval.',
    'screen.PreflightPanel.networkVerdictUnavailable': 'A network verdict was not reached, so only local checks ran. This is not a network approval.',
    'screen.PreflightPanel.commandUnjudged': 'The network did not judge this command, so only local checks cover it. This is not a network approval of it.',
    'screen.PreflightPanel.oracleFeesUnverified': 'This batch owes oracle usage fees the pre-flight cannot check are covered. Confirm the amounts below before signing.',
    'screen.issueTokenForm.initialMintExceedsSupply': 'Initial mint cannot be more than the max supply.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'Max mint per address cannot be less than max mint per transaction.',
    'screen.issueTokenForm.invalidOwnershipAddress': 'Transfer ownership address is not valid for the active network.',
    'screen.issueTokenForm.invalidInitialMintDestination': 'Initial mint destination is not valid for the active network.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': '{parent} could not be confirmed as a token this wallet owns. Check the ticker and your connection, then try again.',
    'screen.issueTokenForm.parentNotOwned': 'This wallet does not own {parent}. A subtoken can only be created by the owner of its parent.',
};

addEnglish(messages);

export default messages;
