// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { postFreewalletCallbackForm } from '../../party/src/links/freewalletCallback.js';

export function sendFreewalletCallback({ url, address, message, signature } = {}) {
    return postFreewalletCallbackForm(
        { url, address, message, signature },
        (...args) => globalThis.fetch(...args),
    );
}
