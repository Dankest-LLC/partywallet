# Dogeparty RPC fixtures

These fixtures capture the dogeparty-lib v9.62.1 JSON-RPC v1 surface used by
DogeWallet. Each named JSON file contains one request and its response. Compose
requests use `extended_tx_info: true`; their returned transactions are not
broadcast. The recorder only signs, broadcasts, and mines the prerequisite
regtest transactions needed to issue `PWFIXTURE`, fund another holder, open a
dispenser, and create open and matched orders.

Start the Dogeparty regtest services, record fixtures, and validate the checked-in
inventory with Node 22:

```sh
bash tools/regtest-dogeparty/up.sh
node tools/fixtures/dogeparty-record.mjs
node tools/fixtures/dogeparty-record.mjs --check
```

`--check` performs a fresh live recording in a temporary directory, forces the
first Dogeparty endpoint to fail, verifies failover to the regtest node, checks
the issued asset plus open dispenser and order, and confirms that none of the
recorded compose actions are broadcast. Use `--out DIR` to write a fresh fixture
set somewhere other than the checked-in directory.

The recorder defaults to `http://127.0.0.1:24005/rpc/` and Dogecoin Core at
`http://127.0.0.1:28335/`, both with `rpc:rpc` authentication. Pass repeated
`--endpoint URL` options to exercise ordered Dogeparty failover. The environment
variables `DOGEPARTY_RPC_URLS`, `DOGEPARTY_RPC_USER`,
`DOGEPARTY_RPC_PASSWORD`, `DOGECOIN_RPC_URL`, `DOGECOIN_RPC_USER`, and
`DOGECOIN_RPC_PASSWORD` provide the equivalent overrides.

To compare a rewrite with the recorded v9.62.1 response structures, give its RPC
URL to the diff tool. The rewrite must expose the same prepared chain state and
understand the recorded source address and transaction IDs.

```sh
node tools/fixtures/dogeparty-diff.mjs http://127.0.0.1:34005/rpc/
```

The diff ignores scalar values and array lengths but compares every object key,
value type, and distinct array item shape. It exits non-zero when any fixture has
a missing, unexpected, or type-changed field. Override rewrite basic
authentication with `DOGEPARTY_RPC_USER` and `DOGEPARTY_RPC_PASSWORD`.

Run the comparator checks with:

```sh
node tools/fixtures/dogeparty-diff.mjs --self-test
```

The self-test starts a local HTTP endpoint and runs two full CLI replays. The
matching replay must exit zero, while an injected response-shape change must be
reported and exit non-zero.
