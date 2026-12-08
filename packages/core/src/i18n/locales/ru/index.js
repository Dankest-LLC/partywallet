// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// PartyWallet fork seam: Load the matching fork copy with this lazy catalog.
import '../../../../../party/src/brand/locales/ru.js';

const modules = import.meta.glob(
    ['./*.js', '!./index.js'],
    { eager: true, import: 'default' },
);
const screenModules = import.meta.glob('./screens/*.js', {
    eager: true,
    import: 'default',
});

const ru = Object.assign(
    {},
    ...Object.values(modules),
    ...Object.values(screenModules),
);

export default ru;
