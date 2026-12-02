// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useContext, useMemo } from 'react';
import { MessagingContext } from '../../../core/src/shared/MessagingContext.js';
import { useWalletSource } from '../../../core/src/shared/hooks/useDemoGuard.jsx';

/** Give a subtree the wallet's read source, so a demo wallet's market screens never read the network. */
export function PartyWalletSourceMessaging({ walletId, children }) {
    const context = useContext(MessagingContext);
    const { messaging } = useWalletSource(walletId);
    const value = useMemo(
        () => (context && context.messaging !== messaging ? { ...context, messaging } : context),
        [context, messaging],
    );
    return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>;
}
