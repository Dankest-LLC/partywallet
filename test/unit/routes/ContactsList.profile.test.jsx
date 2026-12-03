// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import { ContactsList } from '../../../packages/core/src/shared/routes/ContactsList.jsx';

const BTC = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const STAMP = '2026-11-01T00:00:00.000Z';
const PROFILE = {
    postalAddresses: [
        { label: 'home', street: '1 First Street', locality: 'London', country: 'United Kingdom', countryCode: 'GB' },
        { label: 'shipping', street: '2 Second Street', locality: 'Paris', country: 'France', countryCode: 'FR' },
    ],
    phones: [{ label: 'mobile', value: '+1 415 555 0100' }],
    emails: [{ label: 'home', value: 'ada@example.test' }],
};

function contact(extra = {}) {
    return {
        schemaVersion: 1,
        id: 'ada',
        name: 'Ada Lovelace',
        notes: '',
        entries: [{ chain: 'bitcoin', address: BTC, label: '' }],
        avatarSeed: BTC,
        createdAt: STAMP,
        updatedAt: STAMP,
        ...extra,
    };
}

function mount(initial = []) {
    const messaging = {
        listContacts: vi.fn(async () => initial),
        saveContact: vi.fn(async ({ record, input }) => record || input),
        deleteContact: vi.fn(),
    };
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ContactsList walletId="w1" onBack={() => {}} />
        </MessagingProvider>,
    );
    return messaging;
}

async function openEdit() {
    fireEvent.click(await screen.findByRole('button', { name: 'Ada Lovelace' }));
    fireEvent.click(screen.getByRole('button', { name: /^Edit/ }));
    await screen.findByRole('button', { name: 'Update Contact' });
}

function addField(label) {
    fireEvent.click(screen.getByRole('button', { name: 'Add Field: Add Field' }));
    fireEvent.click(screen.getByRole('option', { name: label }));
}

afterEach(cleanup);

describe('ContactsList profile forms', () => {
    it('saves postal addresses, a phone and an email through the edit form', async () => {
        const messaging = mount([contact(PROFILE)]);
        await openEdit();
        const streets = screen.getAllByRole('textbox', { name: 'Street' });
        fireEvent.change(streets[0], { target: { value: '10 First Avenue' } });
        fireEvent.change(streets[1], { target: { value: '20 Second Avenue' } });
        fireEvent.change(screen.getByRole('textbox', { name: 'Phone' }), {
            target: { value: '+44 20 7946 0958' },
        });
        fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
            target: { value: 'ada.updated@example.test' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Update Contact' }));

        await waitFor(() => expect(messaging.saveContact).toHaveBeenCalledOnce());
        expect(messaging.saveContact.mock.calls[0][0].record).toMatchObject({
            postalAddresses: [
                { ...PROFILE.postalAddresses[0], street: '10 First Avenue' },
                { ...PROFILE.postalAddresses[1], street: '20 Second Avenue' },
            ],
            phones: [{ label: 'mobile', value: '+44 20 7946 0958' }],
            emails: [{ label: 'home', value: 'ada.updated@example.test' }],
        });
    });

    it('removes the last phone key from the saved record', async () => {
        const messaging = mount([contact({ phones: PROFILE.phones })]);
        await openEdit();
        fireEvent.click(screen.getByRole('button', { name: 'Remove phone' }));
        fireEvent.click(screen.getByRole('button', { name: 'Update Contact' }));

        await waitFor(() => expect(messaging.saveContact).toHaveBeenCalledOnce());
        expect(messaging.saveContact.mock.calls[0][0].record).not.toHaveProperty('phones');
    });

    it('shows only Add Field for a contact with no profile', async () => {
        mount([contact()]);
        await openEdit();

        expect(screen.getByRole('button', { name: 'Add Field: Add Field' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: /^(Phone|Email|Website)$/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('combobox', { name: 'Day' })).not.toBeInTheDocument();
    });

    it('creates a profile-only contact with the blank address omitted', async () => {
        const messaging = mount();
        await screen.findByText(/No contacts yet/);
        fireEvent.click(screen.getByRole('button', { name: 'Add contact' }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace Hopper' } });
        addField('Phone');
        fireEvent.change(screen.getByRole('textbox', { name: 'Phone' }), {
            target: { value: '+1 212 555 0100' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Create contact' }));

        await waitFor(() => expect(messaging.saveContact).toHaveBeenCalledOnce());
        expect(messaging.saveContact.mock.calls[0][0].input).toEqual({
            name: 'Grace Hopper',
            notes: '',
            entries: [],
            phones: [{ label: 'mobile', value: '+1 212 555 0100' }],
        });
    });
});
