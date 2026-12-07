// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useMemo, useRef, useState } from 'react';
import {
    Button,
    FormPage,
    Input,
    NetworkField,
    PageHeader,
    Screen,
    StatusMessage,
} from '../../../core/src/ui/index.js';
import { defaultRegistry } from '../../../core/src/registry/index.js';
import { offerableChainIds } from '../../../core/src/flows/seedChainIds.js';
import { addWatchAddress } from './addWatchAddress.js';
import { WATCH_MESSAGES, watchFailureMessage } from './messages.js';

const MAINNET_CHAIN_IDS = Object.freeze(['bitcoin-mainnet', 'dogecoin-mainnet']);
const TESTNET_CHAIN_IDS = Object.freeze(['bitcoin-testnet', 'dogecoin-testnet']);

export function watchChainIds(chainRegistry, developerMode = false, settings = null) {
    if (settings) {
        // PartyWallet fork seam: match the import-address network source.
        return offerableChainIds({ occupied: [], settings, chainRegistry })
            .filter((chainId) => ['bitcoin', 'dogecoin'].includes(chainRegistry.get(chainId)?.coin));
    }
    const requested = developerMode
        ? [...MAINNET_CHAIN_IDS, ...TESTNET_CHAIN_IDS]
        : MAINNET_CHAIN_IDS;
    return requested.filter((chainId) => chainRegistry.has(chainId));
}

/**
 * @param {object} props
 * @param {string} props.walletId
 * @param {string} [props.accountId]
 * @param {boolean} [props.developerMode]
 * @param {'small'|'full'} [props.variant]
 * @param {import('../../../core/src/storage/Vault.js').Vault} [props.storage]
 * @param {import('../../../core/src/registry/index.js').ChainRegistry} [props.chainRegistry]
 * @param {import('../../../core/src/sdk/SDKRegistry.js').SDKRegistry} [props.sdkRegistry]
 * @param {(input: { chainId: string, address: string, label: string }) => Promise<unknown>} [props.onAdd]
 * @param {() => void} props.onBack
 * @param {() => void} props.onSuccess
 */
export function WatchAddressForm({
    walletId,
    accountId,
    developerMode = false,
    settings = null,
    variant = 'full',
    storage,
    chainRegistry = defaultRegistry(),
    sdkRegistry,
    onAdd,
    onBack,
    onSuccess,
}) {
    const chainIds = useMemo(
        () => watchChainIds(chainRegistry, developerMode, settings),
        [chainRegistry, developerMode, settings],
    );
    const [chainId, setChainId] = useState(chainIds[0] || '');
    const selectedChainId = chainIds.includes(chainId) ? chainId : (chainIds[0] || '');
    const [address, setAddress] = useState('');
    const [label, setLabel] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const submitLock = useRef(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (submitLock.current) return;
        if (!address.trim()) {
            setError(WATCH_MESSAGES.requiredAddress);
            return;
        }
        if (!selectedChainId) {
            setError(WATCH_MESSAGES.failed);
            return;
        }
        const input = { chainId: selectedChainId, address: address.trim(), label: label.trim() };
        submitLock.current = true;
        setBusy(true);
        setError(null);
        try {
            if (typeof onAdd === 'function') {
                await onAdd(input);
            } else if (storage && sdkRegistry) {
                await addWatchAddress({
                    storage,
                    chainRegistry,
                    sdkRegistry,
                    walletId,
                    accountId,
                }, input);
            } else {
                setError(WATCH_MESSAGES.unavailable);
                return;
            }
            onSuccess();
        } catch (cause) {
            setError(watchFailureMessage(cause));
        } finally {
            submitLock.current = false;
            setBusy(false);
        }
    }

    return (
        <Screen
            variant={variant}
            header={<PageHeader nested title={WATCH_MESSAGES.title} onBack={busy ? undefined : onBack} />}
        >
            <FormPage
                label={WATCH_MESSAGES.formLabel}
                intro={WATCH_MESSAGES.intro}
                onSubmit={handleSubmit}
                status={error ? <StatusMessage variant="error">{error}</StatusMessage> : null}
                actions={(
                    <Button type="submit" variant="primary" loading={busy} disabled={busy}>
                        {busy ? WATCH_MESSAGES.adding : WATCH_MESSAGES.add}
                    </Button>
                )}
            >
                <NetworkField
                    label={WATCH_MESSAGES.networkLabel}
                    help={WATCH_MESSAGES.networkHelp}
                    value={selectedChainId}
                    onChange={(value) => { setChainId(value); setError(null); }}
                    chainIds={chainIds}
                    chainRegistry={chainRegistry}
                    disabled={busy}
                />
                <Input
                    id="watch-address"
                    label={WATCH_MESSAGES.addressLabel}
                    help={WATCH_MESSAGES.addressHelp}
                    placeholder={WATCH_MESSAGES.addressPlaceholder}
                    value={address}
                    onChange={(event) => { setAddress(event.target.value); setError(null); }}
                    autoComplete="off"
                    spellCheck={false}
                    pasteGuard
                    disabled={busy}
                />
                <Input
                    id="watch-label"
                    label={WATCH_MESSAGES.labelLabel}
                    help={WATCH_MESSAGES.labelHelp}
                    placeholder={WATCH_MESSAGES.labelPlaceholder}
                    value={label}
                    onChange={(event) => { setLabel(event.target.value); setError(null); }}
                    autoComplete="off"
                    spellCheck={false}
                    optional
                    disabled={busy}
                />
            </FormPage>
        </Screen>
    );
}
