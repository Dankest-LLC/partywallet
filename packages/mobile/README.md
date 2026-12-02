# `@xchain-wallet/mobile`

This package contains the PartyWallet phone and watch shells. The internal package name remains unchanged to keep the fork compatible with XChain Wallet.

The Capacitor phone applications wrap the same built SPA as `@xchain-wallet/web`. Native integrations live in the Android and iOS projects. The Wear OS application is an Android module in `android/wear` and receives wallet data through the phone integration.

## Layout

| Path | Purpose |
| --- | --- |
| `android/app` | Android phone application and native Capacitor plugins |
| `android/wear` | Wear OS watch application |
| `ios/App` | iOS phone application and native integrations |
| `scripts/build.js` | Stages the web build in the Capacitor web directory |
| `scripts/version.js` | Derives native version values |

## Requirements

Use Node.js 22 and pnpm 11.8.0 as declared at the repository root. Android and iOS packaging also require their platform SDKs. This repository does not claim store availability for either application.

## Build the shared application

Install dependencies and stage the production web application:

```bash
pnpm install
pnpm --filter @xchain-wallet/mobile build
```

The package build stages web assets. It does not produce an Android or iOS installable by itself.

## Sync native projects

Stage the web build and synchronize Android:

```bash
pnpm --filter @xchain-wallet/mobile sync
```

Stage the web build and synchronize iOS:

```bash
pnpm --filter @xchain-wallet/mobile sync:ios
```

The sync commands refresh the native projects before platform-specific packaging.

## Version values

Generate the native version values through the package script:

```bash
pnpm --filter @xchain-wallet/mobile version:code
```

## Tests

Mobile changes that affect shared PartyWallet behavior should pass the fork suites from the repository root:

```bash
pnpm test:party
```
