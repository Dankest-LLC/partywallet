# @partywallet/protocol-api

`@partywallet/protocol-api` defines the shared TypeScript contract implemented by every `@partywallet/protocol-*` adapter. It gives the wallet a protocol-independent shape for discovering network details, composing transactions, querying protocol state, and decoding transactions. The package contains contracts and constants only; concrete network behavior belongs in an adapter package.

## Adapter contract

A protocol adapter supplies a `ProtocolDescriptor`, a `ComposeClient`, a `QueryClient`, and a `Decoder`. The descriptor identifies the protocol and assets, chain parameters, address types, servers, explorer details, donation settings, and supported capabilities. Compose methods accept a `ProtocolParams` record and return a `ComposeResult` containing the raw transaction, optional PSBT, normalized parameters, and decoded result. The query client covers balances, history, UTXOs, asset information, dispensers, orders, and network information. The decoder accepts a raw transaction plus optional context.

`ChainParams`, `ProtocolServer`, and `ExplorerDescriptor` provide the reusable pieces of a descriptor. `CapabilityFlags` records support for every member of `Capability`. Callers can raise `CapabilityError` with the unsupported capability and protocol id.

## Shared constants

- `COMPOSE_ACTIONS` is the canonical list of compose method names, and `ComposeAction` is its element type.
- `PARTY_URI_SCHEMES` contains the supported `counterparty`, `dogeparty`, and `partywallet` URI schemes, with `PartyUriScheme` as its element type.
- `Capability` names the features a descriptor can expose, while the type of the same name is the union of those values.

The package root is exported as `@partywallet/protocol-api`.

## Consumers

The Counterparty and Dogeparty adapter packages implement these interfaces. The core protocol registry uses the descriptor, compose, query, and decoder contracts to treat registered adapters uniformly. Core routes use `Capability` to gate protocol-specific features, and the link package uses the shared URI schemes.

## Development

Run the package type check from the repository root:

```sh
pnpm --filter @partywallet/protocol-api typecheck
```

The `typecheck` script runs TypeScript with `--noEmit`, so it validates the public contract without producing build output.
