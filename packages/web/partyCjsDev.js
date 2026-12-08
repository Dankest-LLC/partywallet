// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Wrap the fork's CommonJS modules as ES modules on the dev server only.
// (Vite serves a linked .cjs raw over /@fs, so `import x from` it throws at
// module eval and the boot screen never ends; the build already converts it.)
const PARTY_CJS = /\/packages\/party\/src\/[^?]*\.cjs$/;

/** @returns {import('vite').Plugin} */
export function partyCjsDevPlugin() {
    return {
        name: 'party-cjs-dev',
        apply: 'serve',
        enforce: 'pre',
        transform(code, id) {
            if (!PARTY_CJS.test(id.split('?')[0])) return null;
            return {
                code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport default module.exports;\n`,
                map: null,
            };
        },
    };
}
