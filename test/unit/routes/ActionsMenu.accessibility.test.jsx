// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';

import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../packages/core/src/shared/hooks/useWalletMode.js';
import {
    ACTION_ENTRY_DEFS,
    ACTION_GROUPS,
    buildActionEntries,
} from '../../../packages/core/src/shared/actionEntries.js';
import { ActionsMenu } from '../../../packages/core/src/shared/routes/ActionsMenu.jsx';

afterEach(() => { cleanup(); resetWalletModes(); });

function mount(entries, walletMode = 'full') {
    publishWalletModes({ wallets: [{ id: 'w', walletMode }], activeWalletId: 'w' });
    const messaging = {
        getSettings: vi.fn(async () => ({})),
        listWallets: vi.fn(async () => [{ id: 'w', name: 'W', walletMode }]),
    };
    return render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ActionsMenu entries={entries} onBack={() => {}} />
        </MessagingProvider>,
    );
}

const allHandlers = () => Object.fromEntries(
    ACTION_ENTRY_DEFS.map((entry) => [entry.handler, vi.fn()]),
);

const EXPECTED_COUNTERPARTY_ACTION_IDS = [
    'issue', 'mint', 'reset-supply', 'fair-mint', 'destroy', 'sweep', 'lock',
    'description', 'transfer', 'broadcast', 'dispenser', 'dispensers-list',
    'dispenser-explorer', 'dividend', 'coinpay', 'create-order', 'my-orders',
    'sign-message', 'verify-signature', 'sign-psbt',
];

const EXPECTED_DOGEPARTY_ACTION_IDS = EXPECTED_COUNTERPARTY_ACTION_IDS
    .filter((id) => id !== 'fair-mint');

function renderedEntryIds(entries) {
    return entries
        .filter((entry) => screen.queryByText(entry.label, { exact: true }))
        .map((entry) => entry.id);
}

describe('ActionsMenu navigation semantics', () => {
    it('titles the catalogue All actions and gives every entry a non-destructive icon row', () => {
        const handlers = Object.fromEntries(
            ACTION_ENTRY_DEFS.map((entry) => [entry.handler, vi.fn()]),
        );
        mount(buildActionEntries(handlers, { pairsTrezor: true }));

        expect(screen.getByRole('heading', { level: 1, name: 'All Actions' })).toBeTruthy();
        // Every entry is an ActionList row (G101): a button in a list item,
        // its icon in the tinted square, in the default (not danger) tone.
        const buttons = screen.getAllByRole('listitem').map((item) => item.querySelector('button'));
        expect(buttons).toHaveLength(ACTION_ENTRY_DEFS.length);
        for (const button of buttons) {
            expect(button.querySelector('[aria-hidden="true"][data-tone] svg'), button.textContent).toBeTruthy();
            expect(button.getAttribute('data-tone'), button.textContent).toBe('default');
        }
    });

    it('draws each section as an ActionList named by its heading, and every row runs its own handler', () => {
        const onIssue = vi.fn();
        const onSwap = vi.fn();
        mount(buildActionEntries({ onIssue, onSwap }));

        const tokens = screen.getByRole('list', { name: 'Tokens' });
        expect(tokens.tagName).toBe('UL');
        expect(tokens.closest('section').getAttribute('aria-labelledby'))
            .toBe(screen.getByRole('heading', { level: 2, name: 'Tokens' }).id);
        fireEvent.click(within(tokens).getByRole('button', { name: /^Issue token/ }));
        expect(onIssue).toHaveBeenCalledTimes(1);
        fireEvent.click(within(screen.getByRole('list', { name: 'Markets' })).getByRole('button', { name: /^Swap/ }));
        expect(onSwap).toHaveBeenCalledTimes(1);
    });

    it('does not filter an armed Issue token entry a second time by its menu id', () => {
        const onIssue = vi.fn();
        mount([{
            id: 'issue',
            label: 'Issue token',
            description: 'Choose a token template.',
            group: 'tokens',
            groupLabel: 'Tokens',
            onSelect: onIssue,
        }]);

        fireEvent.click(screen.getByRole('button', { name: /^Issue token/ }));
        expect(onIssue).toHaveBeenCalledOnce();
    });

    it.each([
        ['Counterparty', 'bitcoin-mainnet', EXPECTED_COUNTERPARTY_ACTION_IDS],
        ['Dogeparty', 'dogecoin-mainnet', EXPECTED_DOGEPARTY_ACTION_IDS],
    ])('renders the expected %s catalogue, including Issue token', (_protocol, chainId, expectedIds) => {
        const handlers = allHandlers();
        const entries = buildActionEntries(handlers, { pairsTrezor: true, chainId });
        mount(entries);

        expect(entries.map((entry) => entry.id)).toEqual(expectedIds);
        expect(renderedEntryIds(entries)).toEqual(expectedIds);
        fireEvent.click(screen.getByRole('button', { name: /^Issue token/ }));
        expect(handlers.onIssue).toHaveBeenCalledTimes(1);
    });

    it('records every menu id that differs from its destination route', () => {
        expect(ACTION_ENTRY_DEFS
            .filter((entry) => entry.targetView)
            .map(({ id, targetView }) => ({ id, targetView })))
            .toEqual([
                { id: 'issue', targetView: 'wizard' },
                { id: 'link', targetView: 'link-form' },
                { id: 'batch', targetView: 'batch-compose' },
            ]);
    });

    it('assigns every catalogue entry to exactly one stable section', () => {
        const groupedIds = ACTION_GROUPS.flatMap((group) => group.entryIds);
        expect(groupedIds).toHaveLength(ACTION_ENTRY_DEFS.length);
        expect(new Set(groupedIds).size).toBe(groupedIds.length);
        expect(new Set(groupedIds)).toEqual(new Set(ACTION_ENTRY_DEFS.map((entry) => entry.id)));
    });

    it('renders ordered, labelled sections as semantic lists', () => {
        const entries = buildActionEntries({
            onIssue: vi.fn(),
            onSwap: vi.fn(),
            onPublishFile: vi.fn(),
            onMultisigCreate: vi.fn(),
            onSignPsbt: vi.fn(),
        });
        mount(entries);

        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
            'Tokens',
            'Markets',
            'Publishing and multi-chain',
            'Communities and shared wallets',
            'Wallet tools',
        ]);
        for (const heading of screen.getAllByRole('heading', { level: 2 })) {
            const section = heading.closest('section');
            expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
            expect(within(section).getAllByRole('listitem')).toHaveLength(1);
        }
    });

    it('keeps explained unavailable actions focusable but inert, and hides dead entries', () => {
        const unavailable = vi.fn();
        mount([
            {
                id: 'unavailable',
                label: 'Unavailable action',
                description: 'Needs a supported chain.',
                disabled: true,
                disabledReason: 'Add a Bitcoin address to this wallet.',
                onSelect: unavailable,
            },
            { id: 'dead', label: 'Dead action' },
        ]);

        const button = screen.getByRole('button', { name: /unavailable action/i });
        button.focus();
        expect(document.activeElement).toBe(button);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        // An off ActionList row shows its reason in place of its description.
        const describedBy = button.getAttribute('aria-describedby').split(' ');
        expect(describedBy.map((id) => document.getElementById(id).textContent)).toEqual([
            'Unavailable: Add a Bitcoin address to this wallet.',
        ]);
        expect(button.textContent).not.toContain('Needs a supported chain.');
        fireEvent.click(button);
        expect(unavailable).not.toHaveBeenCalled();
        expect(screen.queryByText('Dead action')).toBeNull();
    });

    it('limits a signer-mode deep link to actions that can sign or verify', async () => {
        mount(buildActionEntries({
            onIssue: vi.fn(),
            onSignMessage: vi.fn(),
            onVerifySignature: vi.fn(),
            onSignPsbt: vi.fn(),
            onAdvanced: vi.fn(),
        }), 'signer');

        await waitFor(() => expect(screen.queryByText('Issue token')).toBeNull());
        expect(screen.queryByText('Advanced action')).toBeNull();
        expect(screen.getByText('Sign message')).toBeTruthy();
        expect(screen.getByText('Verify signature')).toBeTruthy();
        expect(screen.getByText('Sign transaction')).toBeTruthy();
    });

    it('keeps developer tools out of the catalogue and lists Multisig signing', () => {
        const ids = ACTION_ENTRY_DEFS.map((entry) => entry.id);
        expect(ids).not.toContain('parallel');
        expect(ids).not.toContain('advanced');
        expect(ids).toContain('multisig-sign');
    });
});
