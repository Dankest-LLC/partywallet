// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.Pinned07.addressDiscoveryError': 'Could not check for used addresses. Try again.',
    'screen.Pinned07.dispenserAddressError': 'Could not derive a dispenser address.',
    'screen.Pinned07.dispenserOpened': 'Dispenser opened',
    'screen.Pinned07.invalidChainAddress': 'This is not a valid {chain} address. Check it for typos.',
};

addEnglish(messages);

export default messages;
