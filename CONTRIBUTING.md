<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 Dankest, LLC -->

# Contributing to PartyWallet

Thank you for contributing to PartyWallet. Use [GitHub issues](https://github.com/Dankest-LLC/partywallet/issues) for bug reports, feature proposals, and questions. Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md).

## Development setup

PartyWallet requires Node.js 22 from [`.nvmrc`](.nvmrc) and pnpm 11.8.0 from the root [`package.json`](package.json).

```bash
pnpm install
pnpm --filter @xchain-wallet/web dev
```

The web development server listens at `http://localhost:5173` by default.

Internal package names retain the `@xchain-wallet` scope because PartyWallet stays close to its upstream project.

## Tests

Run the fork-specific protocol and unit tests before submitting a change:

```bash
pnpm test:party
```

Use the package scripts relevant to the files you change. Common checks are:

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Browser checks are required for changes to browser behavior, but they are separate from the headless unit suites.

## Fork boundaries

PartyWallet is based on [XChain Wallet](https://github.com/XChain-Platform/xchain-wallet). Keep fork behavior concentrated in `packages/party/src` and fork tests in `test/unit/party`.

When an upstream file must change, keep the change small and mark the boundary with:

```js
// PartyWallet fork seam: explain the fork behavior with a verb-first reason.
```

User-visible text says PartyWallet, Counterparty, or Dogeparty. Internal `xchain` package names and integration identifiers stay unchanged where renaming would make upstream maintenance harder.

## Merging from upstream

Configure a Git remote named `upstream` that points to `https://github.com/XChain-Platform/xchain-wallet`. Fetch and merge upstream regularly so its history remains visible. Resolve conflicts by preserving PartyWallet code in `packages/party/src` and the marked `PartyWallet fork seam` lines in shared upstream files. Run `pnpm test:party` after every upstream merge.

## Pull requests

- Keep each change focused.
- Explain the user-visible behavior and the checks you ran.
- Add or update tests for behavior changes.
- Do not include passphrases, keys, credentials, or private endpoint details.
- Keep PartyWallet features limited to Counterparty and Dogeparty behavior supported by this fork.

## Releases

Release tooling and its required inputs are documented in [`tools/release/README.md`](tools/release/README.md). The root scripts `pnpm release:sign` and `pnpm release:verify` operate on prepared release artifacts. Release credentials remain with the maintainers.

## License

Contributions are licensed under the [GNU Affero General Public License v3.0 or later](LICENSE.md).
