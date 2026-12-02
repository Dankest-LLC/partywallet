<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 Dankest, LLC -->

# PartyWallet

PartyWallet is a self-custodial wallet for [Counterparty](https://counterparty.io/) on Bitcoin and Dogeparty on Dogecoin. It is maintained by [Dankest, LLC](https://dankest.llc) and replaces FreeWallet and DogeWallet for their users.

Use the web app at [wallet.partywallet.io](https://wallet.partywallet.io).

PartyWallet is a fork of [XChain Wallet](https://github.com/XChain-Platform/xchain-wallet). It exposes the XChain Wallet features that Counterparty and Dogeparty support and adds protocol-specific behavior. Internal package names retain the `xchain-wallet` name to keep the fork close to upstream.

## Wallet import

PartyWallet imports existing passphrases in these formats:

- Counterwallet 12-word passphrases
- FreeWallet BIP39 passphrases
- Standard BIP39 passphrases

Keep your passphrase private. PartyWallet is self-custodial, so there is no service that can recover it for you.

## Features

### Wallet

- Balances and transaction history for Counterparty and Dogeparty assets
- Send with memos, including multi-send with per-recipient memos
- Receive and watch-only addresses
- Demo mode and custom protocol servers
- Protocol badges for Counterparty and Dogeparty tokens

### Tokens

- Create named tokens, subassets, and numeric tokens
- Mint more supply and reset supply
- Lock supply and supported token settings
- Change a token description and transfer ownership
- Destroy tokens, pay dividends, publish broadcasts, and sweep an address
- Fair mint on Counterparty

### Trading and dispensers

- Browse markets, order books, and orders on the decentralized exchange
- Create and manage orders
- Complete matched coin payments with BTCpay and DOGEpay auto pay
- Create, refill, close, and browse dispensers

### Signing and advanced actions

- Advanced action form for supported protocol actions
- Sign messages
- Sign transactions supplied as hex or base64

## Applications in this repository

- Web app: Vite browser application
- Browser extension: Chrome MV3 popup and full-screen application
- Desktop: Electron application for Windows, macOS, and Linux
- Android and iOS: Capacitor phone applications that wrap the web build
- Wear OS: watch application under the Android mobile project

The repository does not imply that an application is available in a store.

## Development

Requirements:

- Node.js 22, as declared in [`.nvmrc`](.nvmrc)
- pnpm 11.8.0, as declared by `packageManager` in [`package.json`](package.json)

Install dependencies and start the web app:

```bash
pnpm install
pnpm --filter @xchain-wallet/web dev
```

The development server listens at `http://localhost:5173` by default.

Run the PartyWallet test suites:

```bash
pnpm test:party
```

Build the browser extension:

```bash
pnpm --filter @xchain-wallet/extension build
```

Run or package the desktop application:

```bash
pnpm --filter @xchain-wallet/desktop start
pnpm --filter @xchain-wallet/desktop dist
```

Stage the shared web build for Android or iOS:

```bash
pnpm --filter @xchain-wallet/mobile sync
pnpm --filter @xchain-wallet/mobile sync:ios
```

Native mobile builds also require the platform toolchain. See the [mobile README](packages/mobile/README.md).

## Release tooling

Release scripts live in [`tools/release`](tools/release/README.md). The root package exposes the signing and verification entry points:

```bash
pnpm release:sign
pnpm release:verify
```

These commands require prepared release artifacts and, for signing, maintainer credentials. Follow the release README before using them.

## Repository layout

| Path | Purpose |
| --- | --- |
| `packages/party` | PartyWallet fork behavior and protocol-specific features |
| `packages/core` | Shared wallet routes, components, flows, and storage |
| `packages/protocol-counterparty` | Counterparty protocol adapter |
| `packages/protocol-dogeparty` | Dogeparty protocol adapter |
| `packages/web` | Web application |
| `packages/extension` | Browser extension |
| `packages/desktop` | Electron desktop application |
| `packages/mobile` | Android, iOS, and Wear OS applications |
| `test/unit/party` | PartyWallet fork tests |
| `tools/release` | Release preparation, signing, and verification |

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a change. Report security vulnerabilities through the private process in [SECURITY.md](SECURITY.md), not through a public issue.

## License

PartyWallet is copyright Dankest, LLC and licensed under the [GNU Affero General Public License v3.0 or later](LICENSE.md). See [NOTICE.md](NOTICE.md) for upstream and third-party attributions.
