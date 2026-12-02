// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useEffect, useMemo, useState } from 'react';
import {
    Button,
    FormPage,
    Input,
    ListPage,
    PageHeader,
    Screen,
    StatusMessage,
} from '../../../core/src/ui/index.js';
import { TokenField } from '../../../core/src/shared/components/TokenField.jsx';
import { ActionConfirmScreen } from '../../../core/src/shared/components/ActionConfirmScreen.jsx';
import { ResultScreen } from '../../../core/src/shared/components/ResultScreen.jsx';
import { useActionForm } from '../../../core/src/shared/hooks/useActionForm.js';
import { useOwnerActionLane } from '../../../core/src/shared/hooks/useOwnerActionLane.js';
import { isUserRejection } from '../../../core/src/shared/hooks/useActionConfirmFlow.js';
import { TokenPicker } from '../../../core/src/shared/routes/TokenPicker.jsx';
import { screenVariantFor, useMessaging } from '../../../core/src/shared/useMessaging.js';
import { sumTickOnChain } from '../../../core/src/shared/utils/walletBalanceShape.js';
import { protocolForChain } from '../fields/protocolFields.js';
import { descriptionLockedIssuanceReason } from '../fields/descriptionLock.js';

const SUBMIT_METHODS = Object.freeze({
    hardware: 'advancedActionHw',
    software: 'advancedAction',
});

/** Build the upstream ISSUE supply-update action used for a protocol reset. */
export function resetSupplyAction(tick, amount) {
    return {
        action: 'ISSUE',
        params: {
            VERSION: '0',
            TICK: String(tick || '').trim(),
            MINT_SUPPLY: String(amount || '').trim(),
            RESET: '1',
        },
    };
}

function rawQuantity(value) {
    const text = String(value ?? '').trim();
    if (!/^\d+$/.test(text)) return null;
    return BigInt(text).toString();
}

function atomicQuantity(value, divisibility) {
    const text = String(value ?? '').trim();
    if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
    if (!Number.isInteger(divisibility) || divisibility < 0 || divisibility > 18) {
        return rawQuantity(text);
    }
    const [whole, fraction = ''] = text.split('.');
    if (fraction.length > divisibility) return null;
    return BigInt(`${whole}${fraction.padEnd(divisibility, '0')}`).toString();
}

/** Keep only unlocked tokens whose owner address holds their complete supply. */
export function resettableOwnedTokens({ batches, balances }) {
    const seen = new Set();
    const rows = [];
    for (const batch of batches || []) {
        const { chainId, source } = batch || {};
        if (!protocolForChain(chainId) || !source?.address) continue;
        for (const token of batch.rows || []) {
            const tick = String(token?.tick || '').trim();
            const totalSupply = token?.totalSupplyAtomic
                ? rawQuantity(token?.totalSupply)
                : atomicQuantity(token?.totalSupply, token?.divisibility);
            if (!tick || token?.locked !== false || totalSupply === null) continue;
            const held = rawQuantity(sumTickOnChain(balances, chainId, tick, {
                address: source.address,
            }));
            const key = `${chainId}:${tick.toUpperCase()}`;
            if (held !== totalSupply || seen.has(key)) continue;
            seen.add(key);
            rows.push({
                chainId,
                tick,
                ownerAddressId: source.id,
                divisibility: Number.isInteger(token.divisibility) ? token.divisibility : null,
                totalSupply,
                unavailableReason: descriptionLockedIssuanceReason(chainId, token),
            });
        }
    }
    return rows.sort((a, b) => a.tick.localeCompare(b.tick) || a.chainId.localeCompare(b.chainId));
}

/** Loader used by the PartyWallet route registry with React.lazy. */
export function loadResetSupplyForm() {
    return import('./ResetSupplyForm.jsx');
}

function amountProblem(amount, divisibility) {
    const value = String(amount || '').trim();
    if (!value) return 'Enter the new supply.';
    if (!/^\d+(?:\.\d+)?$/.test(value) || !/[1-9]/.test(value)) {
        return 'New supply must be greater than zero.';
    }
    const decimalPlaces = value.includes('.') ? value.length - value.indexOf('.') - 1 : 0;
    const allowedPlaces = Number.isInteger(divisibility) ? divisibility : 8;
    if (decimalPlaces > allowedPlaces) {
        return `New supply can have at most ${allowedPlaces} decimal places.`;
    }
    return null;
}

/** Reset the complete supply of an owned, unlocked Counterparty or Dogeparty token. */
export function ResetSupplyForm({
    walletId,
    accountId,
    onBack,
    initialChainId,
    initialTick,
    initialFromAddress,
}) {
    const { messaging, shell } = useMessaging();
    const variant = screenVariantFor(shell);
    const {
        addressesByChain,
        loadError,
        chainId,
        setChainId,
        fromAddress,
        setFromAddressId,
        signerReady,
    } = useActionForm({
        walletId,
        action: 'ISSUE',
        submitMethods: {
            hw: SUBMIT_METHODS.hardware,
            software: SUBMIT_METHODS.software,
        },
        initialChainId,
        initialFromAddress,
        lockedToken: Boolean(initialChainId && initialTick),
        noAddressMessage: 'No signing addresses are available for resetting token supply.',
    });

    const [tokens, setTokens] = useState(null);
    const [tokensError, setTokensError] = useState(null);
    const [selectedKey, setSelectedKey] = useState(null);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [amount, setAmount] = useState('');
    const [formError, setFormError] = useState(null);
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (!addressesByChain) return undefined;
        let cancelled = false;
        setTokens(null);
        setTokensError(null);
        const sources = Object.entries(addressesByChain).flatMap(([ownedChainId, addresses]) => (
            protocolForChain(ownedChainId)
                ? (addresses || []).map((source) => ({ chainId: ownedChainId, source }))
                : []
        ));
        if (typeof messaging?.getOwnedTokens !== 'function'
            || typeof messaging?.getWalletBalances !== 'function') {
            setTokens([]);
            setTokensError('Token ownership and balances are not available in this shell.');
            return undefined;
        }
        Promise.all([
            messaging.getWalletBalances(walletId, accountId),
            Promise.all(sources.map(({ chainId: ownedChainId, source }) => (
                Promise.resolve(messaging.getOwnedTokens({
                    chainId: ownedChainId,
                    address: source.address,
                })).then(async (rows) => {
                    const listed = Array.isArray(rows) ? rows : [];
                    let failed = false;
                    const detailed = await Promise.all(listed.map(async (token) => {
                        const needsDescriptionLock = protocolForChain(ownedChainId) === 'counterparty';
                        if (!needsDescriptionLock
                            && token?.totalSupply != null
                            && Number.isInteger(token?.divisibility)) {
                            return token;
                        }
                        if (!token?.tick || typeof messaging?.getTokenInfo !== 'function') {
                            failed = true;
                            return token;
                        }
                        try {
                            const info = await messaging.getTokenInfo({
                                chainId: ownedChainId,
                                tick: token.tick,
                            });
                            if (!info) {
                                failed = true;
                                return token;
                            }
                            const hasSupplyLock = info?.locks
                                && Object.hasOwn(info.locks, 'max_supply');
                            return {
                                ...token,
                                totalSupply: token.totalSupply ?? info.totalSupply,
                                totalSupplyAtomic: token.totalSupply == null
                                    && protocolForChain(ownedChainId) === 'dogeparty',
                                divisibility: Number.isInteger(token.divisibility)
                                    ? token.divisibility
                                    : info.divisibility,
                                locked: hasSupplyLock ? !!info.locks.max_supply : token.locked,
                                locks: info.locks ?? token.locks,
                            };
                        } catch {
                            failed = true;
                            return token;
                        }
                    }));
                    return { chainId: ownedChainId, source, rows: detailed, failed };
                }).catch(() => ({ chainId: ownedChainId, source, rows: [], failed: true }))
            ))),
        ]).then(([balances, batches]) => {
            if (cancelled) return;
            setTokens(resettableOwnedTokens({ batches, balances }));
            if (batches.some((batch) => batch.failed)) {
                setTokensError('Some owned token lists could not be loaded. Results may be incomplete.');
            }
        }).catch(() => {
            if (cancelled) return;
            setTokens([]);
            setTokensError('Could not verify complete token ownership. Try again.');
        });
        return () => { cancelled = true; };
    }, [accountId, addressesByChain, messaging, walletId]);

    useEffect(() => {
        if (!tokens || selectedKey || !initialTick) return;
        const match = tokens.find((token) => (
            token.tick.toUpperCase() === String(initialTick).toUpperCase()
            && (!initialChainId || token.chainId === initialChainId)
        ));
        if (!match) return;
        setSelectedKey(`${match.chainId}:${match.tick.toUpperCase()}`);
        setChainId(match.chainId);
        setFromAddressId(match.ownerAddressId);
    }, [initialChainId, initialTick, selectedKey, setChainId, setFromAddressId, tokens]);

    const selected = useMemo(() => (tokens || []).find(
        (token) => `${token.chainId}:${token.tick.toUpperCase()}` === selectedKey,
    ) || null, [selectedKey, tokens]);
    const owner = selected && addressesByChain
        ? (addressesByChain[selected.chainId] || []).find(
            (address) => address.id === selected.ownerAddressId,
        ) || null
        : null;
    const ownerLane = useOwnerActionLane({
        messaging,
        walletId,
        chainId: selected?.chainId || chainId,
        owner,
        software: SUBMIT_METHODS.software,
        hardware: SUBMIT_METHODS.hardware,
    });
    const unavailableReason = selected?.unavailableReason || null;

    async function handleSubmit(event) {
        event.preventDefault();
        setFormError(null);
        if (!selected || !owner) {
            setFormError('Select an eligible token.');
            return;
        }
        if (unavailableReason) {
            setFormError(unavailableReason);
            return;
        }
        const problem = amountProblem(amount, selected.divisibility);
        if (problem) {
            setFormError(problem);
            return;
        }
        const actionData = resetSupplyAction(selected.tick, amount);
        try {
            const response = await ownerLane.run({
                actionData,
                submitExtra: {
                    action: actionData.action,
                    params: actionData.params,
                },
            });
            setResult(response);
        } catch (error) {
            if (!isUserRejection(error)) {
                setFormError(error?.message || 'Could not reset token supply.');
            }
        }
    }

    function selectToken(selection) {
        const match = (tokens || []).find((token) => (
            token.chainId === selection.chainId && token.tick === selection.tick
        ));
        if (!match) return;
        setSelectedKey(`${match.chainId}:${match.tick.toUpperCase()}`);
        setChainId(match.chainId);
        setFromAddressId(match.ownerAddressId);
        setAmount('');
        setFormError(null);
        setPickerOpen(false);
    }

    if (pickerOpen) {
        return (
            <TokenPicker
                purpose="send"
                walletId={walletId}
                kindFilter="tokens"
                kindLocked
                title="Select Token"
                rows={(tokens || []).map((token) => ({
                    chainId: token.chainId,
                    tick: token.tick,
                }))}
                emptyTitle="No resettable tokens"
                emptyBody="A token must be unlocked, owned by this wallet, and fully held at its owner address."
                onSelect={selectToken}
                onBack={() => setPickerOpen(false)}
            />
        );
    }

    if (ownerLane.open) {
        return (
            <ActionConfirmScreen
                {...ownerLane.confirmProps}
                summary={{
                    verb: 'Reset supply',
                    direction: 'none',
                    chainId: selected?.chainId,
                    address: owner?.address,
                }}
                screenVariant={variant}
                signerReady={signerReady}
            />
        );
    }

    const header = <PageHeader title="Reset Supply" onBack={onBack} />;
    const wrap = (children) => <Screen variant={variant} header={header}>{children}</Screen>;

    if (loadError) {
        return wrap(<ListPage><StatusMessage variant="error">{loadError}</StatusMessage></ListPage>);
    }
    if (!addressesByChain || tokens === null) {
        return wrap(<ListPage><p>Loading eligible tokens...</p></ListPage>);
    }
    if (result) {
        return wrap(
            <ResultScreen
                state={result?.queued ? 'signed-not-broadcast' : (result?.psbtHex ? 'unsigned' : 'success')}
                result={result}
                what="supply reset"
                unsaved={result?.unsaved}
                title="Supply reset submitted"
                message="The new supply will take effect after the transaction confirms."
                onBuildAnother={() => { setResult(null); setAmount(''); }}
                onDone={onBack}
            />,
        );
    }

    return wrap(
        <FormPage
            label="Reset token supply"
            intro="Destroy the current supply and issue a new total amount. This cannot be undone."
            onSubmit={handleSubmit}
            status={unavailableReason || formError || tokensError ? (
                <StatusMessage variant={unavailableReason || formError ? 'error' : 'warning'}>
                    {unavailableReason || formError || tokensError}
                </StatusMessage>
            ) : null}
            actions={(
                <Button
                    type="submit"
                    variant="primary"
                    loading={ownerLane.composing}
                    disabled={Boolean(unavailableReason)}
                >
                    Reset Supply
                </Button>
            )}
        >
            <Input
                label="From address"
                help="The token owner address. It must hold the token's complete current supply."
                value={owner?.address || fromAddress?.address || ''}
                readOnly
                autoComplete="off"
            />
            <TokenField
                id="reset-supply-token"
                label="Token"
                help="Only unlocked tokens fully held by their owner address are listed."
                value={selected ? { chainId: selected.chainId, tick: selected.tick } : null}
                placeholder={tokens.length === 0 ? 'No resettable tokens' : 'Select a token'}
                disabled={Boolean(initialChainId && initialTick) || tokens.length === 0}
                onOpenPicker={() => setPickerOpen(true)}
            />
            <Input
                id="reset-supply-amount"
                label="New supply"
                help="The complete supply that will exist after reset."
                value={amount}
                onChange={(event) => { setAmount(event.target.value); setFormError(null); }}
                inputMode="decimal"
                autoComplete="off"
                disabled={!selected || Boolean(unavailableReason)}
            />
            <p>
                <strong>Network fee:</strong>{' '}
                PartyWallet calculates the normal fee when it builds the transaction.
            </p>
        </FormPage>,
    );
}

export default ResetSupplyForm;
