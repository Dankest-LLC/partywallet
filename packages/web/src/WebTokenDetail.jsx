// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { historyScopeForAsset } from '@xchain-wallet/core/shared/utils/historyEntryScope.js';
import { withResolvedIssuer } from '@xchain-wallet/core/shared/utils/tokenDetailIssuer.js';

/** Keep token-detail prop shaping and action adapters in its lazy route chunk. */
export function WebTokenDetail({
    Component, walletId, assetRef, embedded = false, ownerView = false,
    hasDexSurface, onOpenOwner, onOpenAsset, onRemember, onSetSellName,
    onResetSweep, onResetAirdrop, onSetSendPrefill, onSetReceivePrefill,
    onSetHistoryQuery, onSetHistoryChain, onSetMarketsAsset, onSelectEntry,
    onNavigate, onBack,
}) {
    const asset = () => {
        onRemember(assetRef);
        return assetRef;
    };
    const owner = (view, options) => (ctx) => onOpenOwner(view, ctx, options);
    const fromAsset = (view) => () => onOpenAsset(view);
    const manageActions = {
        onIssueSubtoken: owner('wizard'),
        onMint: owner('mint'),
        onResetSupply: owner('reset-supply'),
        onDestroy: owner('destroy'),
        onLock: owner('lock'),
        onMintSettings: owner('mint-settings'),
        onCallbackSettings: owner('callback-settings'),
        onExecuteCallback: owner('execute-callback'),
        onAccessLists: owner('access-lists'),
        onUseSharedBlockList: owner('access-lists', { initialPicker: 'shared-block' }),
        onBridgeSettings: owner('bridge-settings'),
        onPauseToken: owner('pause-token'),
        onUpdateDescription: owner('description'),
        onAttachContent: owner('attach-content'),
        onGatedContent: owner('gated-publish'),
        onManageRoster: owner('project-roster'),
        onTransferOwnership: owner('transfer'),
        onSellOwnership: (ctx) => {
            onSetSellName({
                chainId: assetRef.chainId,
                tick: assetRef.tick,
                fromAddress: ctx?.issuer || assetRef.issuer || undefined,
            });
            onOpenOwner('sell-name', ctx);
        },
        onCreateDispenser: owner('dispenser'),
        onPayDividend: owner('dividend'),
        onAirdrop: (ctx) => { onResetAirdrop(); onOpenOwner('airdrop', ctx); },
        onBroadcast: owner('broadcast'),
        onBindController: owner('controller-bind'),
        onUnbindController: owner('controller-unbind'),
    };
    const assetActions = {
        onMint: fromAsset('mint'),
        onResetSupply: fromAsset('reset-supply'),
        onDestroy: fromAsset('destroy'),
        onSweep: () => { onResetSweep(); onOpenAsset('sweep'); },
        onLock: fromAsset('lock'),
        onUpdateDescription: fromAsset('description'),
        onTransferOwnership: fromAsset('transfer'),
        onPublishOraclePrice: fromAsset('oracle'),
        onCreateDispenser: fromAsset('dispenser'),
        onBrowseDispensers: fromAsset('dispenser-explorer'),
        onPayDividend: fromAsset('dividend'),
        onAirdrop: () => { onResetAirdrop(); onOpenAsset('airdrop'); },
        onSwap: hasDexSurface ? fromAsset('swap') : undefined,
        onCrossChainSwap: hasDexSurface ? fromAsset('cross-chain-swap') : undefined,
        onBridgeMove: fromAsset('bridge-move'),
        onBridgeSettings: fromAsset('bridge-settings'),
    };
    const prefill = (a) => ({
        chainId: a.chainId,
        tick: a.tick,
        kind: a.kind,
        displayName: a.displayName,
        imageUrl: a.imageUrl,
    });
    return (
        <Component
            walletId={walletId}
            chainId={assetRef.chainId}
            tick={assetRef.tick}
            kind={assetRef.kind}
            displayName={assetRef.displayName}
            divisibility={assetRef.divisibility}
            fiatRate={assetRef.fiatRate}
            fiatRateSource={assetRef.fiatRateSource}
            fiatRateStale={assetRef.fiatRateStale === true}
            fiatRateFetchedAt={assetRef.fiatRateFetchedAt || null}
            quantity={assetRef.quantity}
            imageUrl={assetRef.imageUrl}
            embedded={embedded}
            manageActions={assetRef.kind === 'native' ? null : manageActions}
            ownerView={ownerView}
            onIssuerResolved={embedded ? undefined : (creator) => (
                onRemember(withResolvedIssuer(creator))
            )}
            onBack={onBack}
            onSend={() => { onSetSendPrefill(prefill(asset())); onNavigate('send'); }}
            onReceive={() => { onSetReceivePrefill(prefill(asset())); onNavigate('receive'); }}
            onViewActivity={() => {
                const scope = historyScopeForAsset(asset());
                onSetHistoryQuery(scope.searchQuery);
                onSetHistoryChain(scope.chainCoin);
                onNavigate('history');
            }}
            onBuy={hasDexSurface ? () => {
                const a = asset();
                onSetMarketsAsset({
                    chainId: a.chainId,
                    tick: a.tick,
                    kind: a.kind,
                    displayName: a.displayName,
                });
                onNavigate('markets');
            } : undefined}
            onManageToken={() => { asset(); onNavigate('manage-token'); }}
            onSelectEntry={(entry) => { onSelectEntry(entry); onNavigate('action-detail'); }}
            assetActions={assetActions}
        />
    );
}
