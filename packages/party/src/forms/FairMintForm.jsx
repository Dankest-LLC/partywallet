// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Button,
    FormPage,
    Input,
    PageHeader,
    Screen,
    Select,
    StatusMessage,
} from '../../../core/src/ui/index.js';
import { ActionConfirmScreen } from '../../../core/src/shared/components/ActionConfirmScreen.jsx';
import { useActionForm } from '../../../core/src/shared/hooks/useActionForm.js';
import {
    isUserRejection,
    useActionConfirmFlow,
} from '../../../core/src/shared/hooks/useActionConfirmFlow.js';
import { useMessaging, screenVariantFor } from '../../../core/src/shared/useMessaging.js';
import { t } from '../../../core/src/i18n/index.js';
import { tickerForDescriptor } from '../../../core/src/registry/coinTicker.js';
import { getOpenFairMinters } from '../sdk/fairMinters.js';
import { actionAvailableOnChain } from '../capabilities/actionCapabilities.js';
import { useNativeCoinSourceRefusal } from './nativeCoinSourceRefusal.js';

const POSITIVE_DECIMAL = /^\d+(?:\.\d{1,8})?$/;

function text(value) {
    return String(value ?? '').trim();
}

function firstText(row, fields) {
    for (const field of fields) {
        const value = text(row?.[field]);
        if (value) return value;
    }
    return '';
}

function rowsOf(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.rows)) return value.rows;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.data?.result)) return value.data.result;
    return [];
}

export function fairMinterAsset(row) {
    return text(row?.asset ?? row?.tick).toUpperCase();
}

export function fairMinterIsFree(row) {
    const price = firstText(row, ['price_normalized', 'lot_price_normalized', 'price', 'lot_price']);
    return price !== '' && /^0+(?:\.0+)?$/.test(price);
}

export function fairMintAction(row, quantity = '') {
    const asset = fairMinterAsset(row);
    if (!asset) throw new TypeError('Choose an open fair minter.');
    const params = { VERSION: '0', TICK: asset };
    if (!fairMinterIsFree(row)) {
        const amount = text(quantity);
        if (!POSITIVE_DECIMAL.test(amount) || !/[1-9]/.test(amount)) {
            throw new TypeError('Quantity must be a positive number with at most 8 decimal places.');
        }
        params.AMOUNT = amount;
    }
    return { action: 'FAIRMINT', params };
}

function openFairMinters(value) {
    const seen = new Set();
    return rowsOf(value)
        .filter((row) => text(row?.status).toLowerCase() === 'open')
        .filter((row) => {
            const asset = fairMinterAsset(row);
            if (!asset || seen.has(asset)) return false;
            seen.add(asset);
            return true;
        })
        .sort((a, b) => fairMinterAsset(a).localeCompare(fairMinterAsset(b)));
}

function minterLabel(row) {
    const asset = fairMinterAsset(row);
    if (fairMinterIsFree(row)) return `${asset}: free mint`;
    const price = firstText(row, ['price_normalized', 'lot_price_normalized', 'price', 'lot_price']);
    const quantity = firstText(row, [
        'quantity_by_price_normalized',
        'lot_size_normalized',
    ]);
    if (price && quantity) return `${asset}: ${price} XCP / ${quantity} ${asset}`;
    return price ? `${asset}: ${price} XCP` : asset;
}

function fairMinterReader(messaging, override) {
    if (typeof override === 'function') return override;
    const shellReader = messaging?.getOpenFairMinters
        || messaging?.getFairMinters
        || messaging?.getFairminters;
    if (typeof shellReader === 'function') return (request) => shellReader(request);
    return (request) => getOpenFairMinters({ ...request, messaging });
}

/** Load the named route export without adding it to a shell's startup bundle. */
export function loadFairMintForm() {
    return import('./FairMintForm.jsx').then((module) => ({ default: module.FairMintForm }));
}

/**
 * @param {object} props
 * @param {string} props.walletId
 * @param {() => void} props.onBack
 * @param {string} [props.initialChainId]
 * @param {(request: { chainId: string, status: 'open' }) => Promise<unknown>} [props.loadFairMinters]
 * @param {(actionData: { action: 'FAIRMINT', params: object }, context: object) => Promise<unknown>} [props.onSubmitAction]
 * @param {(result: unknown) => void} [props.onSuccess]
 */
export function FairMintForm({
    walletId,
    onBack,
    initialChainId,
    loadFairMinters,
    onSubmitAction,
    onSuccess,
}) {
    const { messaging, shell } = useMessaging();
    const variant = screenVariantFor(shell);
    const {
        chainRegistry,
        addressesByChain,
        loadError: addressLoadError,
        chainId,
        setChainId,
        fromAddress,
        setFromAddressId,
        chainsWithAddresses,
        descriptor,
        signerReady,
        isWatcherMode,
        isHwSource,
        hwStatus,
        onHwStatusChange,
        buildFrom,
        submit,
    } = useActionForm({
        walletId,
        action: 'FAIRMINT',
        submitMethods: { software: 'advancedAction', hw: 'advancedActionHw' },
        initialChainId,
        noAddressMessage: 'No Counterparty address is available for fair minting.',
    });
    const confirmFlow = useActionConfirmFlow({ messaging, walletId });
    const [minters, setMinters] = useState(/** @type {any[] | null} */ (null));
    const [selectedAsset, setSelectedAsset] = useState('');
    const [quantity, setQuantity] = useState('');
    const [loadError, setLoadError] = useState(null);
    const [formError, setFormError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [password, setPassword] = useState('');
    const [result, setResult] = useState(null);
    const passwordRef = useRef('');
    passwordRef.current = password;

    const fairMintAvailable = actionAvailableOnChain('fairmint', chainId);
    const counterpartyChainKey = chainsWithAddresses
        .filter((id) => actionAvailableOnChain('fairmint', id))
        .join('\u0000');
    const counterpartyChains = useMemo(
        () => (counterpartyChainKey ? counterpartyChainKey.split('\u0000') : []),
        [counterpartyChainKey],
    );

    useEffect(() => {
        if (!fairMintAvailable || !counterpartyChains.includes(chainId)) {
            setMinters(null);
            setSelectedAsset('');
            return undefined;
        }
        const read = fairMinterReader(messaging, loadFairMinters);
        if (!read) {
            setMinters([]);
            setLoadError('Open fair minters are unavailable.');
            return undefined;
        }
        let cancelled = false;
        setMinters(null);
        setLoadError(null);
        Promise.resolve()
            .then(() => read({ chainId, status: 'open' }))
            .then((value) => {
                if (cancelled) return;
                const next = openFairMinters(value);
                setMinters(next);
                setSelectedAsset((current) => (
                    next.some((row) => fairMinterAsset(row) === current)
                        ? current
                        : fairMinterAsset(next[0])
                ));
            })
            .catch(() => {
                if (!cancelled) {
                    setMinters([]);
                    setSelectedAsset('');
                    setLoadError('Could not load open fair minters. Try again.');
                }
            });
        return () => { cancelled = true; };
    }, [chainId, counterpartyChains, fairMintAvailable, loadFairMinters, messaging]);

    const selectedMinter = minters?.find((row) => fairMinterAsset(row) === selectedAsset) || null;
    const showQuantity = Boolean(selectedMinter && !fairMinterIsFree(selectedMinter));
    const chainAddresses = chainId && addressesByChain ? addressesByChain[chainId] || [] : [];
    const nativeCoinSourceRefusal = useNativeCoinSourceRefusal({
        messaging,
        chainId,
        fromAddress,
        addressesByChain,
        walletMode: isWatcherMode ? 'watcher' : null,
        nativeTicker: tickerForDescriptor(descriptor),
    });

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy) return;
        setFormError(null);
        if (!actionAvailableOnChain('fairmint', chainId)) {
            setFormError(t(
                'party.actions.fairMintUnavailable',
                { protocol: 'Dogeparty' },
                'Fair mint is not available on {protocol}.',
            ));
            return;
        }
        if (!fromAddress) {
            setFormError('Choose a Counterparty source address.');
            return;
        }
        if (nativeCoinSourceRefusal) {
            setFormError(nativeCoinSourceRefusal);
            return;
        }
        let actionData;
        try {
            actionData = fairMintAction(selectedMinter, quantity);
        } catch (error) {
            setFormError(error.message);
            return;
        }
        const from = buildFrom();
        const context = { walletId, chainId, from, fairMinter: selectedMinter };
        setBusy(true);
        try {
            let nextResult;
            if (typeof onSubmitAction === 'function') {
                nextResult = await onSubmitAction(actionData, context);
            } else if (isWatcherMode) {
                nextResult = await submit({ params: actionData.params });
            } else {
                nextResult = await confirmFlow.run({
                    chainId,
                    from,
                    actionData,
                    onApprove: (prebuiltPsbt) => submit({
                        params: actionData.params,
                        password: passwordRef.current,
                        extraBase: { action: actionData.action, prebuiltPsbt },
                    }),
                });
            }
            setPassword('');
            setResult(nextResult ?? {});
            onSuccess?.(nextResult);
        } catch (error) {
            if (!isUserRejection(error)) {
                setFormError(error?.message || 'Fair mint failed.');
            }
        } finally {
            setBusy(false);
        }
    }

    if (confirmFlow.open) {
        const fairMintSummary = {
            verb: 'Fair mint',
            amount: showQuantity ? quantity.trim() : undefined,
            ticker: selectedAsset,
            chainId,
            direction: 'in',
            address: fromAddress?.address,
        };
        return (
            <ActionConfirmScreen
                confirmAction={confirmFlow.confirmAction}
                summary={fairMintSummary}
                walletId={walletId}
                screenVariant={variant}
                chainLabel={descriptor?.displayName || chainId}
                signerReady={signerReady}
                password={password}
                onPasswordChange={setPassword}
                credentialsReady={isHwSource ? hwStatus === 'available' : signerReady || password.length > 0}
                hwSource={isHwSource ? fromAddress : null}
                hwStatus={hwStatus}
                onHwStatusChange={onHwStatusChange}
                chainId={chainId}
                getSignerStatus={messaging.getSignerStatus}
            />
        );
    }

    const header = <PageHeader nested title="Fair Mint" onBack={busy ? undefined : onBack} />;
    if (chainId && !fairMintAvailable) {
        const protocol = chainId.startsWith('dogecoin-')
            ? 'Dogeparty'
            : descriptor?.displayName || chainId;
        return (
            <Screen variant={variant} header={header}>
                <FormPage
                    label={t('party.actions.fairMint')}
                    status={(
                        <StatusMessage variant="error">
                            {t(
                                'party.actions.fairMintUnavailable',
                                { protocol },
                                'Fair mint is not available on {protocol}.',
                            )}
                        </StatusMessage>
                    )}
                />
            </Screen>
        );
    }
    if (result) {
        return (
            <Screen variant={variant} header={header}>
                <FormPage
                    status={<StatusMessage variant="success">Fair mint submitted.</StatusMessage>}
                    actions={<Button variant="success" onClick={onBack}>Done</Button>}
                />
            </Screen>
        );
    }

    const status = formError || loadError || addressLoadError;
    const loading = addressesByChain === null || minters === null;
    return (
        <Screen variant={variant} header={header}>
            <FormPage
                label="Fair mint"
                intro="Mint from an open Counterparty fair minter. Free minters choose the protocol quantity automatically."
                onSubmit={handleSubmit}
                status={status ? <StatusMessage variant="error">{status}</StatusMessage> : null}
                actions={(
                    <Button
                        type="submit"
                        variant="primary"
                        loading={busy || confirmFlow.composing}
                        disabled={busy || confirmFlow.composing || loading || !selectedMinter || !fromAddress}
                    >
                        Fair Mint
                    </Button>
                )}
            >
                <Select
                    id="fair-mint-network"
                    label="Network"
                    help="Fair minting is available on Counterparty only."
                    value={chainId || ''}
                    onChange={(event) => {
                        setChainId(event.target.value);
                        setFormError(null);
                    }}
                    disabled={busy || counterpartyChains.length < 2}
                    options={counterpartyChains.map((id) => ({
                        value: id,
                        label: chainRegistry.get(id)?.displayName || id,
                    }))}
                    placeholder="No Counterparty network"
                />
                <Select
                    id="fair-mint-source"
                    label="From address"
                    help="This address signs the fair mint and pays its Bitcoin network fee."
                    value={fromAddress?.id || ''}
                    onChange={(event) => {
                        setFromAddressId(event.target.value);
                        setFormError(null);
                    }}
                    disabled={busy || chainAddresses.length < 2}
                    options={chainAddresses.map((address) => ({
                        value: address.id,
                        label: address.label || address.address,
                        sub: address.label ? address.address : undefined,
                    }))}
                    placeholder="No Counterparty address"
                />
                <Select
                    id="fair-minter"
                    label="Fair minter"
                    help="Only open Counterparty fair minters are listed."
                    value={selectedAsset}
                    onChange={(event) => {
                        setSelectedAsset(event.target.value);
                        setQuantity('');
                        setFormError(null);
                    }}
                    disabled={busy || !minters?.length}
                    options={(minters || []).map((row) => ({
                        value: fairMinterAsset(row),
                        label: minterLabel(row),
                    }))}
                    placeholder={loading ? 'Loading open fair minters' : 'No open fair minters'}
                />
                {showQuantity ? (
                    <Input
                        id="fair-mint-quantity"
                        label="Quantity"
                        help="The quantity of the selected token to fair mint."
                        value={quantity}
                        onChange={(event) => {
                            const value = event.target.value.replace(/,/g, '');
                            if (value === '' || /^\d*\.?\d*$/.test(value)) setQuantity(value);
                            setFormError(null);
                        }}
                        inputMode="decimal"
                        autoComplete="off"
                        disabled={busy}
                    />
                ) : null}
            </FormPage>
        </Screen>
    );
}
