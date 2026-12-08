// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
// SPDX-License-Identifier: AGPL-3.0-or-later

// PartyWallet fork seam: Load the matching fork copy with this lazy catalog.
import '../../../../../party/src/brand/locales/zh-CN.js';

const modules = import.meta.glob(
    ['./*.js', '!./index.js'],
    { eager: true, import: 'default' },
);
const screenModules = import.meta.glob('./screens/*.js', {
    eager: true,
    import: 'default',
});

const zhCN = Object.assign(
    {},
    ...Object.values(modules),
    ...Object.values(screenModules),
);

export default zhCN;
