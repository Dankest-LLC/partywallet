# Dogeparty regtest lane

This stack runs Dogecoin Core 1.14.9 in regtest mode, addrindexrs-dc 0.4.0, and dogeparty-lib from the local checkout selected by `DOGEPARTY_LIB_SOURCE`. The bring-up script builds the pinned master commit `3db4a08b12e46e4c523d89340619f18b01a255ec`: v9.62.1 plus upstream dispenser rule commit `4c1ebd0`, the busy-timeout fix `c83b423`, and the address-index reply locking fix `3db4a08`.

Set `DOGEPARTY_REF` to override the pinned commit. The ref must resolve to a commit in the local dogeparty-lib checkout, so fetch dogeparty-lib master first when selecting a commit that is not yet available locally.

Start and verify it with:

```sh
bash tools/regtest-dogeparty/up.sh
node tools/regtest-dogeparty/health.mjs
```

The Dogeparty API is available at `http://127.0.0.1:24005/rpc/` with HTTP basic authentication `rpc:rpc`. It accepts the library's JSON-RPC 2.0 envelope and exposes its v1 method set.

`up.sh` creates or reuses the `partywallet-regtest` Dogecoin account address, mines enough blocks for coinbase maturity, and leaves mature DOGE at that address. XDP is created by the library's supported regtest burn mechanism after block 101. Dogecoin Core regtest uses address version `0x6f`, while dogeparty-lib v9.62.1 uses `0x71`. The script puts a 1 DOGE burn first in a signed raw transaction to the Core-valid alias `mq8UgbzHUd3DL6gnv8JKziRPhxT5UsoASR`; it has the same public-key hash as dogeparty-lib's burn address `ndogepartyxxxxxxxxxxxxxxxxxxwpsZCH`, so both decode to the same on-chain script. The mined burn credits XDP to the source address.

The v9.62.1 image applies a narrow regtest patch at build time. The released source has a misspelled local variable and malformed dictionary iteration in its regtest protocol-value lookup, and otherwise selects the latest testnet burn window instead of the declared regtest constants. It also assumes the genesis block has a parent hash and asks the transaction index for the genesis coinbase, which Dogecoin Core does not expose. The patch uses `UNSPENDABLE_REGTEST`, `BURN_START_REGTEST`, and `BURN_END_REGTEST` for burns, preserves the latest testnet value for other regtest protocol settings, and handles the two genesis-only cases.

Override the local sources or host ports when needed:

```sh
DOGEPARTY_LIB_SOURCE=/path/to/dogeparty-lib \
DOGEPARTY_REF=other-commit-or-tag \
ADDRINDEXRS_SOURCE=/path/to/addrindexrs-dc \
DOGECOIN_RPC_PORT=38335 \
DOGEPARTY_RPC_PORT=34005 \
bash tools/regtest-dogeparty/up.sh
```

Stop the containers without deleting their named data volumes:

```sh
docker compose -f tools/regtest-dogeparty/docker-compose.yml down
```
