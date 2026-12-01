# @partywallet/protocol-counterparty

This workspace package adapts Counterparty services and Bitcoin transactions to the shared protocol shapes used by PartyWallet. It covers transaction composition, protocol queries, signed-transaction broadcast, decoding, and network capability metadata.

## Modules

- `src/compose.ts` builds typed Counterparty Core v2 compose requests for the shared `ComposeAction` set, chooses an encoding supported by the active signer, and returns `ComposeResult`-compatible transaction data.
- `src/query.ts` implements the `@partywallet/protocol-api` `QueryClient` contract for balances, history, UTXOs, assets, dispensers, orders, and network information. It also provides package-specific helpers for mempool data, order matches, icons, and reputation.
- `src/broadcast.ts` submits signed transaction hex to configured Counterparty servers with timeout and server failover handling, then reports the transaction ID and caller-supplied spent and change metadata.
- `src/decoder/` implements `Decoder<CounterpartyAction>`. It extracts protocol data from raw Bitcoin transactions, decodes supported messages, and recognizes burns and synthetic UTXO moves.
- `src/descriptor.ts` provides `counterpartyDescriptor`, which satisfies the `ProtocolDescriptor` contract and records Bitcoin network parameters, addresses, servers, capabilities, and signer encoding support.
- `src/cip25.ts` normalizes legacy asset JSON into CIP-25-shaped metadata and rewrites IPFS and Arweave media URLs through configurable gateways.
- `src/serverHealth.ts` provides cooldown-based server ordering through the `ServerHealth` interface.

The adapter also uses `ProtocolParams` and `ProtocolServer` from `@partywallet/protocol-api`. Its compose result extends the shared `ComposeResult` shape with Counterparty response fields.

## Development

Run `pnpm typecheck` from this package directory to execute the `typecheck` script. Verify adapter behavior only against regtest services or recorded fixtures. Do not use live mainnet for development verification.

## Reference documentation

- [Compose parameters](docs/compose-params.md) lists Counterparty Core compose routes, action parameters, compatibility aliases, and response shapes.
- [Hardware encodings](docs/hardware-encodings.md) records measured OP_RETURN, multisig, and Taproot signing support for the tested hardware paths.
- [Taproot envelope](docs/taproot-envelope.md) describes the measured commit and reveal response shape and the required wallet signing sequence.
