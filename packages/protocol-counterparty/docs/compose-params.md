# Counterparty Core v11.4.0 compose parameter reference

This reference was derived from a shallow clone of
`https://github.com/CounterpartyXCP/counterparty-core` at tag `v11.4.0`, commit
`e4d1315654b79bb7207cd9f45a8d7b6d5255a290`. Parameter requiredness follows the
Python route signatures: a parameter without a default is required, and a
parameter with a default is optional. Integer asset and BTC quantities are raw
base units unless a row says otherwise.

The normal address route is
`GET /v2/addresses/{address}/compose/{action}`. `detach` and `movetoutxo` use a
UTXO route, as called out in their tables. The complete route registry is in
[`routes.py:174-220`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L174-L220).

## Common construction parameters

Every action accepts these optional query parameters through
`**construct_params`. Defaults shown as `null` are Python `None`.

| Parameter | Type | Default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `encoding` | string | `"auto"` | Data encoding method. Supported choices include `opreturn`, `multisig`, and taproot envelope when `inscription=true`; P2SH is disabled. | [`composer.py:1324-1327`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1324-L1327) |
| `validate` | boolean | `true` | Validate the protocol message before constructing the transaction. | [`composer.py:1327`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1327) |
| `sat_per_vbyte` | number | `null` | Fee rate in satoshis per virtual byte. | [`composer.py:1329`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1329) |
| `confirmation_target` | integer | server setting | Target confirmation count used for fee estimation. | [`composer.py:1330-1334`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1330-L1334) |
| `exact_fee` | integer | `null` | Exact miner fee in satoshis. | [`composer.py:1335`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1335) |
| `max_fee` | integer | `null` | Maximum miner fee in satoshis. | [`composer.py:1336`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1336) |
| `inputs_set` | string | `null` | Comma-separated inputs in `txid:vout` or `txid:vout:value:script_pub_key` form. | [`composer.py:1338-1342`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1338-L1342) |
| `allow_unconfirmed_inputs` | boolean | `false` | Permit unconfirmed UTXOs as inputs. | [`composer.py:1344-1348`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1344-L1348) |
| `exclude_utxos` | string | `null` | Comma-separated transaction IDs or `txid:vout` UTXOs to exclude. | [`composer.py:1349-1353`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1349-L1353) |
| `use_utxos_with_balances` | boolean | `false` | Allow UTXOs carrying Counterparty balances. | [`composer.py:1354`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1354) |
| `exclude_utxos_with_balances` | boolean | `false` | Silently exclude balance-bearing UTXOs. Unconfirmed attach and move UTXOs still need `exclude_utxos`. | [`composer.py:1355-1359`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1355-L1359) |
| `disable_utxo_locks` | boolean | `false` | Disable the composer's short-lived input reservation. | [`composer.py:1360-1364`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1360-L1364) |
| `use_all_inputs_set` | boolean | `false` | Require all UTXOs provided through `inputs_set` to be used. | [`composer.py:1365`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1365) |
| `multisig_pubkey` | string | `null` | Redeem public key for multisig encoding. | [`composer.py:1367-1371`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1367-L1371) |
| `change_address` | string | `null` | Address receiving BTC change. | [`composer.py:1372`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1372) |
| `more_outputs` | string | `null` | Extra outputs in `value:address` or `value:script` form. | [`composer.py:1373-1377`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1373-L1377) |
| `pubkeys` | string | `null` | Public keys needed by multisig destinations. | [`composer.py:1378-1382`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1378-L1382) |
| `verbose` | boolean | `false` | Return transaction accounting, data, PSBT, params, and action name. | [`composer.py:1384-1388`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1384-L1388) |
| `return_only_data` | boolean | `false` | Return only the prefixed protocol data instead of a transaction. | [`composer.py:1389`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1389) |
| `segwit_dust_size` | integer | `null` | Segwit output dust amount; Core defaults to 330 satoshis. | [`composer.py:1391`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1391) |
| `inscription` | boolean | `false` | Use the taproot Ordinals envelope when possible. | [`composer.py:1392`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1392) |

## Deprecated and legacy aliases

These names remain accepted in v11.4.0. `message_only` is an alias but does not
join the warning-producing deprecated list. The ignored compatibility flags do
not restore P2SH or manual segwit selection.

| Alias | Replacement or behavior | Source |
| --- | --- | --- |
| `fee_per_kb` | Converted to `sat_per_vbyte` by dividing by 1024. | [`composer.py:1394`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1394), [`composer.py:1422-1438`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1422-L1438) |
| `fee_provided` | Copied to `max_fee`. | [`composer.py:1395`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1395), [`composer.py:1438`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1438) |
| `dust_return_pubkey` | Copied to `multisig_pubkey`. | [`composer.py:1397`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1397), [`composer.py:1439`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1439) |
| `return_psbt` | Copied to `verbose`. | [`composer.py:1398`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1398), [`composer.py:1440`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1440) |
| `custom_inputs` | Copied to `inputs_set`. | [`composer.py:1343`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1343), [`composer.py:1441`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1441) |
| `unspent_tx_hash` | Deprecated in favor of `inputs_set`. | [`composer.py:1396`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1396) |
| `regular_dust_size` | Accepted but deprecated; dust is calculated automatically. | [`composer.py:1399`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1399) |
| `multisig_dust_size` | Accepted but deprecated; dust is calculated automatically. | [`composer.py:1400`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1400) |
| `extended_tx_info` | API v1 compatibility only; use API v2. | [`composer.py:1401`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1401) |
| `old_style_api` | API v1 compatibility only; use API v2. | [`composer.py:1402`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1402) |
| `p2sh_pretx_txid` | Ignored because P2SH encoding is disabled. | [`composer.py:1403`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1403) |
| `segwit` | Ignored because segwit inputs are detected automatically. | [`composer.py:1404`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1404) |
| `message_only` | Alias for `return_only_data`; truthy values are copied to it. | [`composer.py:1390`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1390), [`composer.py:1428-1433`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1428-L1433) |

## Response shapes

| Mode or field | Shape and meaning | Source |
| --- | --- | --- |
| Default | `{ rawtransaction }`; inscription composition also includes `signed_reveal_rawtransaction` and `envelope_script`. | [`composer.py:1507-1512`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1507-L1512) |
| `verbose=true` | Includes `rawtransaction`, `psbt`, `params`, `name`, `btc_in`, `btc_out`, `btc_change`, `btc_fee`, `data`, `lock_scripts`, `inputs_values`, and `signed_tx_estimated_size`. Inscription results also retain `signed_reveal_rawtransaction` and `envelope_script`. | [`composer.py:1218-1249`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1218-L1249), [`composer.py:1500-1506`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1500-L1506) |
| `return_only_data=true` | `{ data }`, where `data` is the Counterparty prefix plus message bytes, or `null`. | [`composer.py:1467-1475`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1467-L1475) |
| `warnings` | Added when a deprecated parameter has a non-null, non-false value. | [`composer.py:1449-1455`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1449-L1455), [`composer.py:1514-1515`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/composer.py#L1514-L1515) |
| `xcp_fee` | Added to `dividend`, `sweep`, `attach`, `pooldeposit`, and `poolwithdraw` compose results. | [`compose.py:236-238`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L236-L238) |

## Action: `bet`

Endpoint: `GET /v2/addresses/{address}/compose/bet`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Betting address, mapped to `source`. | [`compose.py:243`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L243) |
| `feed_address` | Required | string | Feed being bet on. | [`compose.py:244`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L244) |
| `bet_type` | Required | integer | `0` bullish CFD, `1` bearish CFD, `2` equal, or `3` not equal; CFD types are deprecated. | [`compose.py:245-258`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L245-L258) |
| `deadline` | Required | integer | Settlement Unix timestamp. | [`compose.py:246`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L246) |
| `wager_quantity` | Required | integer | XCP wager in satoshis. | [`compose.py:247`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L247) |
| `counterwager_quantity` | Required | integer | Minimum opposing XCP wager in satoshis. | [`compose.py:248`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L248) |
| `expiration` | Required | integer | Blocks before an unmatched bet expires. | [`compose.py:249`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L249) |
| `leverage` | Optional | integer, `5040` | Leverage expressed as a fraction of 5040. | [`compose.py:250`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L250) |
| `target_value` | Optional | integer, `null` | Target for equal or not-equal bets. | [`compose.py:251`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L251) |

## Action: `broadcast`

Endpoint: `GET /v2/addresses/{address}/compose/broadcast`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Broadcasting address, mapped to `source`. | [`compose.py:282`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L282) |
| `timestamp` | Optional | integer, `0` | Broadcast Unix timestamp. | [`compose.py:283`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L283) |
| `value` | Optional | number, `0.0` | Numeric broadcast value. | [`compose.py:284`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L284) |
| `fee_fraction` | Optional | number, `0.0` | Feed operator share as a fraction of 1. | [`compose.py:285`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L285) |
| `text` | Optional | string, `""` | Text or hex-encoded binary payload. | [`compose.py:286`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L286) |
| `mime_type` | Optional | string, `""` | MIME type; empty means `text/plain`. | [`compose.py:287-297`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L287-L297) |

## Action: `btcpay`

Endpoint: `GET /v2/addresses/{address}/compose/btcpay`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | BTC-paying address, mapped to `source`. | [`compose.py:310`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L310) |
| `order_match_id` | Required | string | Order match ID to pay. | [`compose.py:310-314`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L310-L314) |

## Action: `burn`

Endpoint: `GET /v2/addresses/{address}/compose/burn`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Address holding BTC to burn, mapped to `source`. | [`compose.py:320`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L320) |
| `quantity` | Required | integer | BTC amount in satoshis. | [`compose.py:320-324`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L320-L324) |
| `overburn` | Optional | boolean, `false` | Permit the address to exceed the normal 1 BTC cap. | [`compose.py:320-325`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L320-L325) |

## Action: `cancel`

Endpoint: `GET /v2/addresses/{address}/compose/cancel`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Address that created the offer, mapped to `source`. | [`compose.py:331`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L331) |
| `offer_hash` | Required | string | Transaction hash of the open order or bet. | [`compose.py:331-335`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L331-L335) |

## Action: `destroy`

Endpoint: `GET /v2/addresses/{address}/compose/destroy`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Asset-holding address, mapped to `source`. | [`compose.py:341`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L341) |
| `asset` | Required | string | Asset to destroy. | [`compose.py:341-345`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L341-L345) |
| `quantity` | Required | integer | Asset amount in base units. | [`compose.py:341-346`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L341-L346) |
| `tag` | Required | string | Destruction tag. | [`compose.py:341-347`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L341-L347) |

## Action: `dispenser`

Endpoint: `GET /v2/addresses/{address}/compose/dispenser`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Dispensing address, mapped to `source`. | [`compose.py:355`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L355) |
| `asset` | Required | string | Asset or subasset to dispense. | [`compose.py:356`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L356) |
| `give_quantity` | Required | integer | Asset amount per dispense in base units. | [`compose.py:357`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L357) |
| `escrow_quantity` | Required | integer | Asset amount placed in escrow. | [`compose.py:358`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L358) |
| `mainchainrate` | Required | integer | BTC satoshis charged per portion. | [`compose.py:359`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L359) |
| `status` | Required | integer | `0` open, `1` open on `open_address`, or `10` closed. | [`compose.py:360-372`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L360-L372) |
| `open_address` | Optional | string, `null` | Address on which to open the dispenser. | [`compose.py:361`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L361) |
| `oracle_address` | Optional | string, `null` | Price oracle address. | [`compose.py:362`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L362) |

## Action: `dispense`

Endpoint: `GET /v2/addresses/{address}/compose/dispense`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Address paying BTC, mapped to `source`. | [`compose.py:586`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L586) |
| `dispenser` | Required | string | Dispenser destination. | [`compose.py:587`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L587) |
| `quantity` | Required | integer | BTC amount in satoshis. | [`compose.py:588-595`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L588-L595) |

## Action: `dividend`

Endpoint: `GET /v2/addresses/{address}/compose/dividend`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Issuer address, mapped to `source`. | [`compose.py:389-390`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L389-L390) |
| `quantity_per_unit` | Required | integer | Dividend asset base units paid per held unit. | [`compose.py:389-395`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L389-L395) |
| `asset` | Required | string | Asset whose holders receive the dividend. | [`compose.py:390-396`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L390-L396) |
| `dividend_asset` | Required | string | Asset used for payment. | [`compose.py:390-397`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L390-L397) |

## Action: `issuance`

Endpoint: `GET /v2/addresses/{address}/compose/issuance`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Issuer or owner address, mapped to `source`. | [`compose.py:422`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L422) |
| `asset` | Required | string | Asset name or new subasset longname. | [`compose.py:423`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L423) |
| `quantity` | Required | integer | Amount to issue, or zero for transfer. | [`compose.py:424`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L424) |
| `transfer_destination` | Optional | string, `null` | New owner address. | [`compose.py:425`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L425) |
| `divisible` | Optional | boolean, `true` | Asset divisibility. | [`compose.py:426`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L426) |
| `lock` | Optional | boolean, `false` | Permanently lock the supply. | [`compose.py:427`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L427) |
| `reset` | Optional | boolean, `false` | Reset existing supply. | [`compose.py:428`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L428) |
| `description` | Optional | string, `null` | Text or hex-encoded binary description. | [`compose.py:429`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L429) |
| `mime_type` | Optional | string, `""` | Description MIME type; empty means `text/plain`. | [`compose.py:430-443`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L430-L443) |

## Action: `mpma`

Endpoint: `GET /v2/addresses/{address}/compose/mpma`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Sending address, mapped to `source`. | [`compose.py:461`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L461) |
| `assets` | Required | string | Comma-separated assets. | [`compose.py:462`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L462) |
| `destinations` | Required | string | Comma-separated destination addresses. | [`compose.py:463`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L463) |
| `quantities` | Required | string | Comma-separated integer base-unit quantities. | [`compose.py:464`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L464) |
| `memos` | Optional | list, `null` | One memo per send. | [`compose.py:465`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L465) |
| `memos_are_hex` | Optional | boolean, `null` | Whether per-send memos are hex. | [`compose.py:466`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L466) |
| `memo` | Optional | string, `null` | Default memo for sends without per-send memos. | [`compose.py:467`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L467) |
| `memo_is_hex` | Optional | boolean, `false` | Whether the default memo is hex. | [`compose.py:468`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L468) |

## Action: `order`

Endpoint: `GET /v2/addresses/{address}/compose/order`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Order creator, mapped to `source`. | [`compose.py:517`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L517) |
| `give_asset` | Required | string | Asset offered. | [`compose.py:518`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L518) |
| `give_quantity` | Required | integer | Offered amount in base units. | [`compose.py:519`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L519) |
| `get_asset` | Required | string | Requested asset. | [`compose.py:520`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L520) |
| `get_quantity` | Required | integer | Requested amount in base units. | [`compose.py:521`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L521) |
| `expiration` | Required | integer | Validity in blocks; zero means indefinite. | [`compose.py:522-533`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L522-L533) |
| `fee_required` | Required | integer | Required BTC miner fee in satoshis when buying BTC; may be zero. | [`compose.py:523-534`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L523-L534) |

## Action: `send`

Endpoint: `GET /v2/addresses/{address}/compose/send`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Sending address, mapped to `source`. | [`compose.py:550`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L550) |
| `destination` | Required | string | Receiving address. | [`compose.py:551`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L551) |
| `asset` | Required | string | Asset or subasset. | [`compose.py:552`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L552) |
| `quantity` | Required | integer | Asset amount in base units. | [`compose.py:553`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L553) |
| `memo` | Optional | string, `null` | Memo payload. | [`compose.py:554`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L554) |
| `memo_is_hex` | Optional | boolean, `false` | Whether the memo is hex. | [`compose.py:555`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L555) |
| `use_enhanced_send` | Optional | boolean, `true` | Use enhanced send; false constructs legacy dust send. | [`compose.py:556-568`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L556-L568) |
| `no_dispense` | Optional | boolean, `false` | Do not convert a send to a known dispenser into `dispense`. | [`compose.py:557-569`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L557-L569) |

## Action: `sweep`

Endpoint: `GET /v2/addresses/{address}/compose/sweep`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Sweeping address, mapped to `source`. | [`compose.py:612`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L612) |
| `destination` | Required | string | Recipient for balances and ownership. | [`compose.py:612-616`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L612-L616) |
| `flags` | Required | integer | OR mask: balances `1`, ownership `2`, binary memo `4`. | [`compose.py:612-621`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L612-L621) |
| `memo` | Required | string | Memo, hex when flag `4` is set. | [`compose.py:612-622`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L612-L622) |

## Action: `fairminter`

Endpoint: `GET /v2/addresses/{address}/compose/fairminter`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Fairminter owner, mapped to `source`. | [`compose.py:646`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L646) |
| `asset` | Required | string | Asset name, or child name when `asset_parent` is set. | [`compose.py:647`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L647) |
| `asset_parent` | Optional | string, `""` | Parent asset for a subasset. | [`compose.py:648`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L648) |
| `lot_price` | Optional | integer, `0` | XCP price per lot, formerly `price`. | [`compose.py:649-677`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L649-L677) |
| `lot_size` | Optional | integer, `1` | Asset amount minted per paid lot, formerly `quantity_by_price`. | [`compose.py:650-678`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L650-L678) |
| `max_mint_per_tx` | Optional | integer, `0` | Per-transaction mint cap; zero means unlimited when priced. | [`compose.py:651`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L651) |
| `max_mint_per_address` | Optional | integer, `0` | Per-address mint cap; zero means unlimited. | [`compose.py:652`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L652) |
| `hard_cap` | Optional | integer, `0` | Total mint cap; zero means unlimited. | [`compose.py:653`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L653) |
| `premint_quantity` | Optional | integer, `0` | Amount minted to the owner when the sale starts. | [`compose.py:654`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L654) |
| `start_block` | Optional | integer, `0` | Sale start block. | [`compose.py:655`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L655) |
| `end_block` | Optional | integer, `0` | Sale end block. | [`compose.py:656`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L656) |
| `soft_cap` | Optional | integer, `0` | Minimum mint amount. | [`compose.py:657`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L657) |
| `soft_cap_deadline_block` | Optional | integer, `0` | Deadline block for reaching the soft cap. | [`compose.py:658`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L658) |
| `minted_asset_commission` | Optional | number, `0.0` | Owner commission as a fraction of 1. | [`compose.py:659`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L659) |
| `burn_payment` | Optional | boolean, `false` | Burn payment instead of sending it to the owner. | [`compose.py:660`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L660) |
| `lock_description` | Optional | boolean, `false` | Lock the asset description. | [`compose.py:661`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L661) |
| `lock_quantity` | Optional | boolean, `false` | Prevent quantity changes after minting. | [`compose.py:662`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L662) |
| `divisible` | Optional | boolean, `true` | Asset divisibility. | [`compose.py:663`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L663) |
| `description` | Optional | string, `""` | Asset description. | [`compose.py:664`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L664) |
| `mime_type` | Optional | string, `""` | Description MIME type; empty means `text/plain`. | [`compose.py:665`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L665) |
| `pool_quantity` | Optional | integer, `0` | Asset reserved for an AMM pool at soft-cap resolution. | [`compose.py:666`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L666) |
| `lp_asset` | Optional | string, `""` | Numeric LP asset name; generated when omitted and a pool is requested. | [`compose.py:667`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L667) |
| `price` | Optional legacy alias | integer, `0` | Used as `lot_price` when `lot_price` is zero. | [`compose.py:668-700`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L668-L700) |
| `quantity_by_price` | Optional legacy alias | integer, `1` | Used as `lot_size` when `lot_size` is not greater than one. | [`compose.py:669-700`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L669-L700) |

## Action: `fairmint`

Endpoint: `GET /v2/addresses/{address}/compose/fairmint`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Minting address, mapped to `source`. | [`compose.py:730`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L730) |
| `asset` | Required | string | Fairminter asset. | [`compose.py:730-734`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L730-L734) |
| `quantity` | Optional | integer, `0` | Amount to mint in base units. | [`compose.py:730-735`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L730-L735) |

## Action: `attach`

Endpoint: `GET /v2/addresses/{address}/compose/attach`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Address supplying the asset, mapped to `source`. | [`compose.py:838`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L838) |
| `asset` | Required | string | Asset or subasset to attach. | [`compose.py:839`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L839) |
| `quantity` | Required | integer | Asset amount in base units. | [`compose.py:840`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L840) |
| `utxo_value` | Optional | integer, `null` | Satoshi value of the destination UTXO. | [`compose.py:841`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L841) |
| `destination_vout` | Optional | integer, `null` | Vout index of the destination output. | [`compose.py:842`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L842) |

## Action: `detach`

Primary endpoint: `GET /v2/utxos/{utxo}/compose/detach`. The alternate
`GET /v2/compose/detach` accepts multiple UTXOs and forces them into
`inputs_set` with `use_all_inputs_set=true` and `use_utxos_with_balances=true`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `utxo` | Required path | string | Source UTXO in `txid:vout` form, mapped to `source`. | [`compose.py:875-883`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L875-L883) |
| `destination` | Optional | string, `null` | Receiving address; defaults to the address corresponding to the UTXO. | [`compose.py:878-884`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L878-L884) |
| `utxos` | Required on alternate route | string | Comma-separated source UTXOs. It cannot be combined with `inputs_set`. | [`compose.py:893-905`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L893-L905) |

## Action: `movetoutxo`

Endpoint: `GET /v2/utxos/{utxo}/compose/movetoutxo`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `utxo` | Required path | string | Source UTXO, mapped to `source`. | [`compose.py:927-930`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L927-L930) |
| `destination` | Required | string | Address for the newly created destination UTXO. | [`compose.py:927-931`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L927-L931) |
| `utxo_value` | Optional | integer, `null` | Satoshi value of the UTXO from which assets move. | [`compose.py:927-932`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L927-L932) |

## Action: `pooldeposit`

Endpoint: `GET /v2/addresses/{address}/compose/pooldeposit`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Liquidity provider, mapped to `source`. | [`compose.py:743`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L743) |
| `asset_a` | Optional | string, `null` | First pool asset. | [`compose.py:744`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L744) |
| `asset_b` | Optional | string, `null` | Second pool asset. | [`compose.py:745`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L745) |
| `quantity_a` | Optional | integer, `null` | Maximum amount of `asset_a` in base units. | [`compose.py:746-760`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L746-L760) |
| `quantity_b` | Optional | integer, `null` | Maximum amount of `asset_b` in base units. | [`compose.py:747-761`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L747-L761) |
| `min_lp_quantity` | Optional | integer, `0` | Minimum acceptable LP token amount. | [`compose.py:748-762`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L748-L762) |
| `lp_asset` | Optional | string, `null` | Optional LP asset name for the first deposit. | [`compose.py:749-763`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L749-L763) |

## Action: `poolwithdraw`

Endpoint: `GET /v2/addresses/{address}/compose/poolwithdraw`.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `address` | Required path | string | Withdrawing address, mapped to `source`. | [`compose.py:790`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L790) |
| `asset_a` | Optional | string, `null` | First pool asset. | [`compose.py:791`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L791) |
| `asset_b` | Optional | string, `null` | Second pool asset. | [`compose.py:792`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L792) |
| `quantity` | Optional | integer, `null` | LP token amount to destroy in base units. | [`compose.py:793-804`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L793-L804) |
| `min_quantity_a` | Optional | integer, `0` | Minimum acceptable `asset_a` output. | [`compose.py:794-805`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L794-L805) |
| `min_quantity_b` | Optional | integer, `0` | Minimum acceptable `asset_b` output. | [`compose.py:795-806`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L795-L806) |
| `lp_asset` | Optional | string, `null` | LP token name as an alternative to the pair. | [`compose.py:796-807`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L796-L807) |

## Action: `dogepay`

This action is part of the shared `ComposeClient` runtime action registry, but
Counterparty Core v11.4.0 does not expose it. It belongs to another protocol
adapter. The cited registry is the complete v11.4.0 compose route list.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `not_applicable` | Unavailable | none | No Counterparty v11.4.0 compose endpoint or parameters. | [`routes.py:174-220`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L174-L220) |

## Action: `rps`

This legacy shared-client action is not exposed by Counterparty Core v11.4.0.
The cited registry is the complete v11.4.0 compose route list.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `not_applicable` | Unavailable | none | No Counterparty v11.4.0 compose endpoint or parameters. | [`routes.py:174-220`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L174-L220) |

## Action: `rpsresolve`

This legacy shared-client action is not exposed by Counterparty Core v11.4.0.
The cited registry is the complete v11.4.0 compose route list.

| Parameter | Requirement | Type and default | Meaning | Source |
| --- | --- | --- | --- | --- |
| `not_applicable` | Unavailable | none | No Counterparty v11.4.0 compose endpoint or parameters. | [`routes.py:174-220`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L174-L220) |

## `estimatexcpfees` siblings

These GET endpoints return the estimated XCP fee as an integer. The matching
compose response also carries that value in `xcp_fee`.

| Action | Endpoint and parameters | Source |
| --- | --- | --- |
| `dividend` | `/v2/addresses/{address}/compose/dividend/estimatexcpfees`; required path `address`, required query `asset`. | [`routes.py:183-186`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L183-L186), [`compose.py:411-417`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L411-L417) |
| `sweep` | `/v2/addresses/{address}/compose/sweep/estimatexcpfees`; required path `address`. | [`routes.py:192-195`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L192-L195), [`compose.py:636-641`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L636-L641) |
| `pooldeposit` | `/v2/addresses/{address}/compose/pooldeposit/estimatexcpfees`; path `address` is accepted but ignored by the fee function. | [`routes.py:200-203`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L200-L203), [`compose.py:780-785`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L780-L785) |
| `poolwithdraw` | `/v2/addresses/{address}/compose/poolwithdraw/estimatexcpfees`; path `address` is accepted but ignored by the fee function. | [`routes.py:204-208`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L204-L208), [`compose.py:828-833`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L828-L833) |
| `attach` | `/v2/addresses/{address}/compose/attach/estimatexcpfees` and `/v2/compose/attach/estimatexcpfees`; the first accepts an ignored path `address`, and the second takes no action parameter. | [`routes.py:212-220`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/routes.py#L212-L220), [`compose.py:867-872`](https://github.com/CounterpartyXCP/counterparty-core/blob/v11.4.0/counterparty-core/counterpartycore/lib/api/compose.py#L867-L872) |
