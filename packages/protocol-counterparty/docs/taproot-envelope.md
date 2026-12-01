# Taproot envelope measurement

measured: 2026-09-25 fe22645c8a302c870056ff29b637bac4cad69e0c08c96e684068e7fe536f4b95

Counterparty Core v11.4.0 was measured on regtest using a funded P2TR address derived from the deterministic measurement mnemonic. The request composed a `broadcast` with `encoding=taproot`, `inscription=true`, an explicit input, and an exact miner fee.

## Observed shape

```json
{
  "transactions": 2,
  "signOrder": [
    "commit"
  ],
  "outputScriptTypes": {
    "commit": [
      "witness_v1_taproot",
      "witness_v1_taproot"
    ],
    "reveal": [
      "nulldata",
      "witness_v1_taproot"
    ]
  }
}
```

## Compose response

The successful response included:

- `rawtransaction`: the unsigned commit transaction.
- `psbt`: a base64 BIP174 PSBT containing the same unsigned commit transaction. It did not include witness UTXO metadata, so the wallet must add the selected input's amount and script before signing.
- `signed_reveal_rawtransaction`: a complete, signed Taproot script-path reveal transaction.
- `envelope_script`: the script found as the second witness element of the reveal input.
- `btc_in`, `btc_out`, `btc_change`, `btc_fee`, `inputs_values`, `lock_scripts`, `params`, and `name`.

The reveal's first input spent the P2TR output of the commit. Its witness contained a 64-byte Schnorr signature, the reported envelope script, and a Taproot control block.

## Wallet sequence

| Order | Operation | Wallet signature |
| --- | --- | --- |
| 1 | Validate that the PSBT, commit, reveal, and envelope script form one linked pair | None |
| 2 | Sign the P2TR commit | Key-path Schnorr signature |
| 3 | Broadcast the signed commit | None |
| 4 | Broadcast `signed_reveal_rawtransaction` | None |

The wallet signs only the commit. Counterparty Core supplies the reveal already signed, so the wallet must not attempt to sign the reveal again. The action transaction ID is the reveal transaction ID on the `measured:` line. The measured commit transaction ID was `ac97eb93f56d5c8ae06f834483c3dcd9855e92e6e4b12f985b07fdeeb645d62c`.
