// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { ACTION_ENTRY_DEFS, buildActionEntries } from '@xchain-wallet/core/shared/actionEntries.js';
import { ActionsMenu } from '@xchain-wallet/core/shared/routes/ActionsMenu.jsx';

const ACTION_VIEWS = Object.freeze({
    onMint: 'mint',
    onDestroy: 'destroy',
    onLock: 'lock',
    onUpdateDescription: 'description',
    onTransferOwnership: 'transfer',
    onBroadcast: 'broadcast',
    onPublishOraclePrice: 'oracle',
    onCreateDispenser: 'dispenser',
    onMyDispensers: 'dispensers-list',
    onBrowseDispensers: 'dispenser-explorer',
    onPayDividend: 'dividend',
    onLockAddress: 'lock-address',
    onPairSigner: 'pair-signer',
    onPublishFile: 'publish-file',
    onLink: 'link-form',
    onBatch: 'batch-compose',
    onBridgeMove: 'bridge-move',
    onBridgeSettings: 'bridge-settings',
    onBetting: 'bet-markets',
    onContacts: 'contacts',
    onSignMessage: 'sign-message',
    onVerifySignature: 'verify-signature',
    onSignPsbt: 'sign-psbt',
});

const DEX_ACTION_VIEWS = Object.freeze({
    onSwap: 'swap',
    onCreateOrder: 'create-order',
    onMyOrders: 'my-orders',
    onMySwaps: 'my-swaps',
    onCrossChainSwap: 'cross-chain-swap',
    onCrossChainOrder: 'cross-chain-order',
});

/** Render the web Actions catalogue with its route wiring in the lazy menu chunk. */
export default function WebActionsMenu({
    entries,
    onNavigate,
    onBack,
    onIssue,
    onSweep,
    onAirdrop,
    onPayCoinpay,
    onLockAddress,
    onMultisigSign,
    hasBtcAddress,
    hasGovernanceAddress,
    hasDexSurface,
    pairsTrezor,
    chainId,
}) {
    const open = (view) => () => onNavigate(view);
    const handlers = Object.fromEntries(
        Object.entries(ACTION_VIEWS).map(([handler, view]) => [handler, open(view)]),
    );
    if (hasDexSurface) {
        for (const [handler, view] of Object.entries(DEX_ACTION_VIEWS)) {
            handlers[handler] = open(view);
        }
    }
    handlers.onIssue = onIssue;
    handlers.onSweep = onSweep;
    handlers.onAirdrop = onAirdrop;
    handlers.onPayCoinpay = onPayCoinpay;
    handlers.onLockAddress = onLockAddress;
    handlers.onMultisigCreate = hasBtcAddress ? open('multisig-create') : undefined;
    handlers.onMultisigSign = hasBtcAddress ? onMultisigSign : undefined;
    handlers.onCoSignerAccounts = hasBtcAddress ? open('cosigner-accounts') : undefined;
    handlers.onVoteGovernance = hasGovernanceAddress ? open('governance-polls') : undefined;

    // PartyWallet fork seam: keep explicit fork-only edges in the shell source.
    const overrides = entries(buildActionEntries);
    const definitions = new Map(ACTION_ENTRY_DEFS.map((definition) => [definition.id, definition]));
    for (const entry of overrides) {
        const handler = definitions.get(entry.id)?.handler;
        if (handler) handlers[handler] = entry.onSelect;
    }

    return (
        <ActionsMenu
            entries={buildActionEntries(handlers, { pairsTrezor, chainId })}
            onBack={onBack}
        />
    );
}
