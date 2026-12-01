# Counterparty hardware encoding measurements

measured: trezor 2026-09-24 emulator

measured: ledger 2026-09-25 emulator

measured: trezor dogecoin 2026-09-25 emulator

The measurement used the pinned `trezor-user-env` image, a T2T1 emulator with firmware 2.12.5, and the deterministic emulator seed configured by `tools/trezor-user-env/up.sh`.

| Encoding | Trezor result | Detail |
| --- | --- | --- |
| OP_RETURN | supported | The emulator signed the exact PSBT returned by a regtest Counterparty `send` composed with `encoding=opreturn`; the vendored signer converted its data carrier to `PAYTOOPRETURN` and preserved the composed outputs. |
| Bare multisig | unsupported | A regtest Counterparty `send` composed with `encoding=multisig` returned a bare multisig PSBT, but Trezor has no raw output-script signing surface for that carrier. The signer rejects the composed PSBT before device approval. |
| Taproot commit/reveal | supported | The emulator signed the Counterparty P2TR commit input as `SPENDTAPROOT`; the reveal remains the pre-signed script-path transaction supplied by the Counterparty compose response. |

Run `bash tools/trezor-user-env/up.sh` followed by `PW_MEASURE=1 pnpm vitest run test/measure/trezor-encodings.test.js` to reproduce the measurement. With `PW_MEASURE=1`, an unreachable controller, bridge, or emulator is a test failure.

The Ledger measurement used the vendored `LedgerSigner`, a Nano S Plus Speculos emulator with Bitcoin app 2.5.1 and its built-in default seed, and PSBTs composed by the local Counterparty regtest node for addresses derived by that app. The companion Bitcoin Test app 2.5.1 was identified and rejected as the wrong app for mainnet signing.

| Encoding | Ledger result | Detail |
| --- | --- | --- |
| OP_RETURN | supported | The Ledger Bitcoin app 2.5.1 displayed the bare data output and signed the exact PSBT returned by a regtest Counterparty `send` composed with `encoding=opreturn`. |
| Bare multisig | unsupported | Counterparty Core composed the `send` with `encoding=multisig`; the Ledger Bitcoin app received the PSBT and refused the bare multisig data carrier with status `0x6a80` (`Invalid data received`). |
| Taproot commit/reveal | supported | The Ledger signed the P2TR commit as a BIP86 key-path spend; the reveal remained the pre-signed script-path transaction returned by Counterparty Core. |

Run the Counterparty regtest stack and Speculos Bitcoin app, then set `SPECULOS_API_URL` and run `PW_MEASURE=1 pnpm test:hardware:ledger`. The measurement fails when the Speculos endpoint, Bitcoin RPC, or Counterparty API is unavailable.

The Dogecoin measurement used the same pinned T2T1 emulator and deterministic seed with the Dogecoin firmware definition. Dogeparty Core composed both transactions for the emulator's BIP44 Dogecoin address against the local Dogeparty regtest stack.

| Encoding | Trezor Dogecoin result | Detail |
| --- | --- | --- |
| Dogecoin OP_RETURN | supported | The emulator signed the exact P2PKH PSBT returned for a Dogeparty `broadcast` composed with `encoding=opreturn`, and the signed transaction preserved every composed output. |
| Dogecoin bare multisig | unsupported | Dogeparty composed the `broadcast` with `encoding=multisig`. The signing request was submitted through the vendored signer, which rejected the data carrier before device approval because Trezor has no raw-script output type for the exact script. |

Run the Dogeparty regtest stack and `bash tools/trezor-user-env/up.sh`, then run `PW_MEASURE=1 pnpm vitest run test/measure/dogecoin-encodings.test.js`. With `PW_MEASURE=1`, an unavailable Dogecoin RPC, Dogeparty RPC, controller, bridge, or emulator is a test failure.
