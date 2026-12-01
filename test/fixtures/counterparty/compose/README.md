# Counterparty compose recordings

These fixtures were recorded by `tools/fixtures/counterparty-record.mjs` from
`https://cp20-api.tokenscan.io:14001`. The public Bitcoin testnet4 source address is
`mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW`; the recorder verifies that it holds both BTC and XCP
before issuing compose requests. Compose requests use
`disable_utxo_locks=true` and are never signed or broadcast.

Record them with:

```sh
node tools/fixtures/counterparty-record.mjs
```

Each JSON file contains the API origin, the request parameters, and the parsed
response body returned by the API. Some actions intentionally contain the
server error body because the public address cannot perform them or the action
is not exposed by Counterparty Core.
