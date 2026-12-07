// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import { BackupSection } from '../../../packages/core/src/shared/components/settings/BackupSection.jsx';

const CONTENT = JSON.stringify({
    magic: 'XCHAIN-WALLET-BACKUP',
    formatVersion: 1,
    createdAt: '2026-12-06T18:00:00.000Z',
    walletName: 'Party Vault',
    encryption: {
        algorithm: 'aes-256-gcm',
        kdf: {
            algorithm: 'argon2id',
            salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
            iterations: 3,
            memory: 65536,
            parallelism: 1,
        },
        iv: 'AAAAAAAAAAAAAAAA',
        tag: 'AAAAAAAAAAAAAAAAAAAAAA==',
    },
    payload: 'nonempty-encrypted-payload',
});

let clickedDownload;
let downloadedBlob;
let originalCreateObjectURL;
let originalRevokeObjectURL;
let originalAnchorClick;

beforeEach(() => {
    clickedDownload = '';
    downloadedBlob = null;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    originalAnchorClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = vi.fn((blob) => {
        downloadedBlob = blob;
        return 'blob:party-backup-test';
    });
    URL.revokeObjectURL = vi.fn();
    HTMLAnchorElement.prototype.click = function click() {
        clickedDownload = this.download;
    };
});

afterEach(() => {
    cleanup();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    HTMLAnchorElement.prototype.click = originalAnchorClick;
    delete window.showSaveFilePicker;
    vi.restoreAllMocks();
});

function mount(shell) {
    const exportBackupFile = vi.fn(async () => ({ fileContent: CONTENT }));
    render(
        <MessagingProvider shell={shell} messaging={{ exportBackupFile }}>
            <BackupSection activeWallet={{ id: 'wallet-1', name: 'Party Vault' }} />
        </MessagingProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export…' }));
    fireEvent.change(screen.getByLabelText('Backup password'), {
        target: { value: 'backup-secret' },
    });
    fireEvent.change(screen.getByLabelText('Confirm backup password'), {
        target: { value: 'backup-secret' },
    });
    return exportBackupFile;
}

function abortError() {
    return Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' });
}

describe('PartyWallet web backup export', () => {
    it('downloads the encrypted payload when the web host cannot use a save picker', async () => {
        window.showSaveFilePicker = vi.fn(async () => { throw abortError(); });
        const exportBackupFile = mount('web');

        fireEvent.click(screen.getByRole('button', { name: 'Export Backup' }));

        expect(await screen.findByText('Confirm the backup file')).toBeTruthy();
        expect(window.showSaveFilePicker).not.toHaveBeenCalled();
        expect(exportBackupFile).toHaveBeenCalledOnce();
        expect(clickedDownload).toBe('Party-Vault-backup-2026-12-06.partywallet');
        expect(downloadedBlob).toBeInstanceOf(Blob);
        expect(downloadedBlob.size).toBeGreaterThan(0);
    });

    it('still reports not saved when a picker user cancels', async () => {
        window.showSaveFilePicker = vi.fn(async () => { throw abortError(); });
        const exportBackupFile = mount('desktop');

        fireEvent.click(screen.getByRole('button', { name: 'Export Backup' }));

        expect(await screen.findByText(/The backup file wasn't saved/)).toBeTruthy();
        expect(window.showSaveFilePicker).toHaveBeenCalledOnce();
        expect(exportBackupFile).not.toHaveBeenCalled();
        expect(URL.createObjectURL).not.toHaveBeenCalled();
    });
});
