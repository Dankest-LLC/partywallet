# Dogeparty message prefix switch

measured: 2026-09-24 mainnet block 3829071, CNTRPRTY before and DOGEPRTY from this block

Dogeparty-lib defines `CNTRPRTY` from mainnet height 1 and `DOGEPRTY` from
height 3,829,071 in its
[`magic_word_prefix` activation table](https://github.com/DogepartyXDP/dogeparty-lib/blob/5a453630a202d50d65cfc344affc17d1f032d67a/dogepartylib/protocol_changes.json).
The decoder selects that value by block height and strips it after decoding the
data output. For OP_RETURN, the bytes are decrypted with ARC4 using the first
input transaction hash, as shown in
[`blocks.py`](https://github.com/DogepartyXDP/dogeparty-lib/blob/5a453630a202d50d65cfc344affc17d1f032d67a/dogepartylib/lib/blocks.py).

## Mainnet transaction evidence

On 2026-09-24, JSON-RPC 2.0 `get_transactions` and verbose
`getrawtransaction` calls with named argument objects to
`api.dogeparty.net:4006` returned these transactions. Their block indexes,
block hashes, raw transaction hex, and decoded message bytes match the recorded
fixtures.

| Side | Block | Transaction | Encoding | Decoded prefix |
| --- | ---: | --- | --- | --- |
| Before | 1,505,451 | `8946f8049ee495476c9af936f289f01ef5c6f53087d7eb77eba162be1e6e63c5` | multisig | `CNTRPRTY` |
| After | 3,847,603 | `be8c2d719d254a439415f0420e4fda6774071368ccfe51d089b628df00d6cb09` | OP_RETURN | `DOGEPRTY` |

The pre-switch transaction contains hex `434e545250525459` directly in its first
multisig data public key. That byte sequence is ASCII `CNTRPRTY`.

The post-switch transaction's first input spends
`a2ce5eeb0bdfc4fdf1be7246f0d8671afc5f414a74d4f78319ed73679171712f`.
Using that txid as the ARC4 key decrypts its OP_RETURN payload to bytes beginning
with `444f474550525459`, which is ASCII `DOGEPRTY`. The remaining bytes begin
with message type 10, an order.

The complete raw transactions and expected decoded payloads are stored in
`test/fixtures/dogeparty/txs/`.
