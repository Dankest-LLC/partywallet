// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MultiRecipientList } from '../../../../packages/core/src/shared/components/MultiSendRecipients.jsx';
import { sendMemoActionFields } from '../../../../packages/core/src/shared/routes/Send.jsx';
import {
    MAX_SEND_MEMO_BYTES,
    sendMemoByteLength,
    sendMemoError,
} from '../../../../packages/core/src/shared/utils/memoLimit.js';

afterEach(cleanup);

describe('PartyWallet send memos', () => {
    it('enforces the 34-byte protocol cap without banning action delimiters', () => {
        expect(MAX_SEND_MEMO_BYTES).toBe(34);
        expect(sendMemoError(`${'a'.repeat(32)}|;`)).toBeNull();
        expect(sendMemoByteLength('1234567890123456789012345678901234')).toBe(34);
        expect(sendMemoError('12345678901234567890123456789012345'))
            .toBe('Memo is 35 bytes; the network accepts at most 34 bytes.');
        expect(sendMemoByteLength('🎉'.repeat(9))).toBe(36);
        expect(sendMemoError('🎉'.repeat(9)))
            .toBe('Memo is 36 bytes; the network accepts at most 34 bytes.');
    });

    it('validates raw hex by represented bytes', () => {
        expect(sendMemoError('af'.repeat(34), { hex: true })).toBeNull();
        expect(sendMemoByteLength('af'.repeat(34), { hex: true })).toBe(34);
        expect(sendMemoError('af'.repeat(35), { hex: true }))
            .toBe('Memo is 35 bytes; the network accepts at most 34 bytes.');
        expect(sendMemoError('abc', { hex: true }))
            .toBe('A hex memo must contain an even number of hexadecimal characters.');
        expect(sendMemoError('zz', { hex: true }))
            .toBe('A hex memo must contain an even number of hexadecimal characters.');
    });

    it('emits the canonical action fields for a hex memo', () => {
        expect({
            action: 'SEND',
            params: {
                TICK: 'XCP',
                AMOUNT: '1',
                DESTINATION: 'recipient',
                ...sendMemoActionFields(' 0aff ', true),
            },
        }).toEqual({
            action: 'SEND',
            params: {
                TICK: 'XCP',
                AMOUNT: '1',
                DESTINATION: 'recipient',
                MEMO: '0aff',
                MEMO_IS_HEX: true,
            },
        });
        expect(sendMemoActionFields('', true)).toEqual({});
    });

    it('collects a memo in each Multi recipient editor', () => {
        const onAddDraftChange = vi.fn();
        render(
            <MultiRecipientList
                chainId="bitcoin-mainnet"
                recipients={[]}
                editDraft={null}
                addDraft={{ editingId: null, to: '', tick: 'XCP', amount: '', memo: '', errors: {} }}
                onEditDraftChange={() => {}}
                onAddDraftChange={onAddDraftChange}
                onStartAdd={() => {}}
                onToggleEdit={() => {}}
                onCommitEdit={() => {}}
                onCommitAdd={() => {}}
                onCancelAdd={() => {}}
                onRemove={() => {}}
                onOpenTokenPicker={() => {}}
                onOpenContactsPicker={() => {}}
                memoMaxLength={68}
                onOpenLargeList={() => {}}
            />,
        );

        const memo = screen.getByRole('textbox', { name: 'Memo' });
        expect(memo).toHaveAttribute('maxlength', '68');
        fireEvent.change(memo, { target: { value: '0aff' } });
        expect(onAddDraftChange).toHaveBeenCalledWith({ memo: '0aff' });
    });
});
