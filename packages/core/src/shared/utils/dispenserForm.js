// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { partyFieldShown } from '../../../../party/src/fields/protocolFields.js';

// PartyWallet fork seam: Gate inherited dispenser controls by protocol support.
export function dispenserFieldVisibility(chainId) {
    return {
        tokenPayment: partyFieldShown('dispenser', 'tokenPayment', chainId),
        tokenPaymentAmount: partyFieldShown('dispenser', 'tokenPaymentAmount', chainId),
        dispenserAddress: partyFieldShown('dispenser', 'dispenserAddress', chainId),
        fiatCurrency: partyFieldShown('dispenser', 'fiatCurrency', chainId),
        expirationPresets: partyFieldShown('dispenser', 'expirationPresets', chainId),
        allowBlockLists: partyFieldShown('dispenser', 'allowBlockLists', chainId),
        freePeriodFeeRule: partyFieldShown('dispenser', 'freePeriodFeeRule', chainId),
    };
}
