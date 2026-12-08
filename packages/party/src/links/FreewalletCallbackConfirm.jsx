// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Icon, Notice, PageHeader, Screen } from '@xchain-wallet/core/ui';

import {
    ConfirmDecisionFooter,
    ConfirmStandard,
    confirmStandardStyles,
} from '../../../core/src/shared/components/ConfirmStandard.jsx';
import { t } from '../../../core/src/i18n/index.js';
import { useMessaging } from '../../../core/src/shared/useMessaging.js';

function resultNotice(outcome, host) {
    if (outcome?.sent && outcome?.unconfirmed) {
        return {
            tone: 'info',
            text: t(
                'party.signInCallback.sentUnconfirmed',
                { host },
                'Sent to {host}. The site did not confirm it arrived.',
            ),
        };
    }
    if (outcome?.sent) {
        return {
            tone: 'success',
            text: t('party.signInCallback.sent', { host }, 'Sent to {host}.'),
        };
    }
    return {
        tone: 'danger',
        text: t(
            'party.signInCallback.notSent',
            { host },
            'Not sent. {host} could not be reached.',
        ),
    };
}

/**
 * Review and explicitly send a signed FreeWallet callback.
 *
 * @param {object} props
 * @param {object} props.pending
 * @param {string} props.walletId
 * @param {string} props.variant
 * @param {string} [props.addressLabel]
 * @param {() => void} props.onCancel
 * @param {() => void} props.onDone
 */
export function FreewalletCallbackConfirm({
    pending,
    walletId,
    variant,
    addressLabel = '',
    onCancel,
    onDone,
}) {
    const { messaging } = useMessaging();
    const [signingWith, setSigningWith] = useState(addressLabel);
    const [sending, setSending] = useState(false);
    const [outcome, setOutcome] = useState(null);
    const sendInFlightRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => () => { mountedRef.current = false; }, []);
    useEffect(() => {
        let cancelled = false;
        if (typeof messaging?.listWallets !== 'function') return undefined;
        Promise.resolve().then(() => messaging.listWallets()).then((walletsValue) => {
            if (cancelled) return;
            const wallets = Array.isArray(walletsValue) ? walletsValue : [];
            const walletName = wallets.find((wallet) => wallet?.id === walletId)?.name;
            if (typeof walletName === 'string' && walletName.trim()) setSigningWith(walletName.trim());
        }).catch(() => {});
        return () => { cancelled = true; };
    }, [messaging, walletId]);

    const handleSend = useCallback(() => {
        if (sendInFlightRef.current || outcome) return;
        sendInFlightRef.current = true;
        setSending(true);
        void Promise.resolve(pending.confirm()).then((result) => {
            if (mountedRef.current) setOutcome(result);
        }).catch(() => {
            if (mountedRef.current) setOutcome({ sent: false, reason: 'SEND_FAILED' });
        }).finally(() => {
            if (mountedRef.current) setSending(false);
        });
    }, [outcome, pending]);

    const facts = useMemo(() => [
        {
            key: 'send-to',
            label: t('party.signInCallback.sendTo', {}, 'Send to'),
            value: pending.host,
            node: <strong><bdi>{pending.host}</bdi></strong>,
        },
        {
            key: 'connection',
            label: t('party.signInCallback.connection', {}, 'Connection'),
            value: t('party.signInCallback.httpsEncrypted', {}, 'HTTPS, encrypted'),
        },
        {
            key: 'address',
            label: t('party.signInCallback.address', {}, 'Address'),
            value: pending.address,
            address: true,
        },
        ...(signingWith ? [{
            key: 'signing-with',
            label: t('party.signInCallback.signingWith', {}, 'Signing with'),
            value: signingWith,
        }] : []),
        {
            key: 'signature',
            label: t('party.signInCallback.signature', {}, 'Signature'),
            value: t('party.signInCallback.attached', {}, 'Attached'),
        },
    ], [pending.address, pending.host, signingWith]);

    const settled = outcome ? resultNotice(outcome, pending.host) : null;
    const header = (
        <PageHeader
            nested
            onBack={onCancel}
            backDisabled={sending}
            title={t('party.signInCallback.confirm', {}, 'Confirm')}
        />
    );
    const footer = settled ? (
        <div className={confirmStandardStyles.decision} data-testid="confirm-decision">
            <Button
                type="button"
                variant="success"
                className={confirmStandardStyles.button}
                icon={<Icon.CheckIcon />}
                onClick={onDone}
            >
                {t('party.signInCallback.done', {}, 'Done')}
            </Button>
        </div>
    ) : (
        <ConfirmDecisionFooter
            onReject={onCancel}
            onApprove={handleSend}
            rejectDisabled={sending}
            approveLoading={sending}
            rejectLabel={t('party.signInCallback.cancel', {}, 'Cancel')}
            rejectIcon={<Icon.XIcon />}
            approveLabel={t('party.signInCallback.send', {}, 'Send')}
            approveIcon={<Icon.SendIcon />}
        />
    );

    return (
        <Screen variant={variant} header={header} restoreScroll={false}>
            <ConfirmStandard
                icon="send"
                sentence={t(
                    'party.signInCallback.sentence',
                    { host: pending.host },
                    'Send sign-in to {host}',
                )}
                facts={facts}
                preserveFactOrder
                messageText={pending.message}
                messageLabel={t('party.signInCallback.signedMessage', {}, 'Signed message')}
            >
                {settled ? (
                    <Notice tone={settled.tone} role="status" flush>
                        {settled.text}
                    </Notice>
                ) : (
                    <Notice
                        tone="info"
                        role="note"
                        flush
                        title={t(
                            'party.signInCallback.cancelSendsNothing',
                            {},
                            'Cancel sends nothing.',
                        )}
                    >
                        {t(
                            'party.signInCallback.signatureStays',
                            {},
                            'The signature stays on this device.',
                        )}
                    </Notice>
                )}
            </ConfirmStandard>
            {footer}
        </Screen>
    );
}

export default FreewalletCallbackConfirm;
