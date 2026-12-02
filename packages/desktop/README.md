# `@xchain-wallet/desktop`

This package is the Electron desktop shell for PartyWallet. The internal package name remains unchanged to keep the fork compatible with XChain Wallet.

## Architecture

The application has two process boundaries:

- The Electron main process owns desktop storage, the wallet message host, application windows, updates, and native integrations.
- The renderer runs the shared React wallet from `@xchain-wallet/core`.
- `preload.cjs` exposes the narrow bridges used by the renderer while Electron context isolation remains enabled.

PartyWallet behavior is shared with the other application shells. Protocol-specific behavior belongs in `packages/party/src`.

## Development

Install dependencies from the repository root, then start the desktop application:

```bash
pnpm install
pnpm --filter @xchain-wallet/desktop start
```

Build only the renderer:

```bash
pnpm --filter @xchain-wallet/desktop build
```

## Packaging

Create desktop packages or an unpacked application:

```bash
pnpm --filter @xchain-wallet/desktop dist
pnpm --filter @xchain-wallet/desktop dist:unpacked
```

Run the reproducible-build workflow:

```bash
pnpm --filter @xchain-wallet/desktop reproduce
```

These commands build application artifacts. They do not state that a desktop release is published or available through a store.

## Tests

Desktop changes that affect shared PartyWallet behavior should pass the fork suites from the repository root:

```bash
pnpm test:party
```
