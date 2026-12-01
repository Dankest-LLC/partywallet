# @partywallet/protocol-dogeparty

This workspace package adapts Dogeparty services and Dogecoin transactions to the shared protocol shapes used by PartyWallet. It covers transaction composition, protocol and native-balance queries, signed-transaction broadcast, decoding, network metadata, and JSON-RPC access.

## Modules

- `src/compose.ts` provides methods for the shared `ComposeAction` set. Supported actions call Dogeparty JSON-RPC compose methods, apply fee and dust settings, retrieve previous transactions, and return a `ComposeResult`-compatible raw transaction and PSBT. Unsupported capabilities raise `CapabilityError`.
- `src/query.ts` implements the `@partywallet/protocol-api` `QueryClient` contract for balances, history, UTXOs, asset information, dispensers, orders, and network information. Token and explorer data are combined with native DOGE balance sources where required.
- `src/broadcast.ts` submits signed transaction hex through configured explorer endpoints and then a BlockCypher fallback. Successful broadcasts can be recorded in a pending journal and reported through a callback.
- `src/decoder/` implements `Decoder<DogepartyAction>`. It extracts and decodes protocol messages from raw Dogecoin transactions, selects the message prefix by block height, and recognizes burns and known-dispenser payments when no embedded message is present.
- `src/descriptor.ts` defines Dogeparty network parameters, servers, explorers, capabilities, fees, dust values, supported encodings, and the protocol message-prefix switch.
- `src/rpc.ts` provides a JSON-RPC 2.0 client using the shared `ProtocolParams` and `ProtocolServer` types, with request timeouts, ordered server failover, response validation, and structured errors.

The adapter uses `ComposeAction`, `ComposeResult`, `ProtocolParams`, `ProtocolServer`, `Capability`, and `CapabilityError` from `@partywallet/protocol-api` in addition to its explicit `QueryClient` and `Decoder` implementations.

## Development

Run `pnpm typecheck` from this package directory to execute the `typecheck` script. Verify adapter behavior only against regtest services or recorded fixtures. Do not use live mainnet for development verification.

## Reference documentation

- [Message prefix switch](docs/prefix-switch.md) explains the block-height transition from the legacy prefix to the current prefix and identifies the recorded fixture evidence used by the decoder.
