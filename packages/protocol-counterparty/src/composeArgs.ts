import type { ComposeAction } from "@partywallet/protocol-api";

const ADDRESS_ARGS = ["address"] as const;
const UTXO_ARGS = ["utxo"] as const;

const freeze = (names: readonly string[]): readonly string[] =>
  Object.freeze([...names]);

/**
 * Query and path arguments each Counterparty Core 11.4.0 compose route
 * accepts, beyond the shared construction arguments. Actions with no route
 * in that release are absent.
 */
export const COUNTERPARTY_COMPOSE_ARGS: Readonly<
  Partial<Record<ComposeAction, readonly string[]>>
> = Object.freeze({
  send: freeze([
    ...ADDRESS_ARGS, "destination", "asset", "quantity", "memo", "memo_is_hex",
    "use_enhanced_send", "no_dispense",
  ]),
  mpma: freeze([
    ...ADDRESS_ARGS, "assets", "destinations", "quantities", "memos",
    "memos_are_hex", "memo", "memo_is_hex",
  ]),
  issuance: freeze([
    ...ADDRESS_ARGS, "asset", "quantity", "transfer_destination", "divisible",
    "lock", "reset", "description", "mime_type",
  ]),
  fairminter: freeze([
    ...ADDRESS_ARGS, "asset", "asset_parent", "lot_price", "lot_size",
    "max_mint_per_tx", "max_mint_per_address", "hard_cap", "premint_quantity",
    "start_block", "end_block", "soft_cap", "soft_cap_deadline_block",
    "minted_asset_commission", "burn_payment", "lock_description",
    "lock_quantity", "divisible", "description", "mime_type", "pool_quantity",
    "lp_asset", "price", "quantity_by_price",
  ]),
  fairmint: freeze([...ADDRESS_ARGS, "asset", "quantity"]),
  broadcast: freeze([
    ...ADDRESS_ARGS, "timestamp", "value", "fee_fraction", "text", "mime_type",
  ]),
  dividend: freeze([
    ...ADDRESS_ARGS, "quantity_per_unit", "asset", "dividend_asset",
  ]),
  burn: freeze([...ADDRESS_ARGS, "quantity", "overburn"]),
  destroy: freeze([...ADDRESS_ARGS, "asset", "quantity", "tag"]),
  sweep: freeze([...ADDRESS_ARGS, "destination", "flags", "memo"]),
  order: freeze([
    ...ADDRESS_ARGS, "give_asset", "give_quantity", "get_asset", "get_quantity",
    "expiration", "fee_required",
  ]),
  cancel: freeze([...ADDRESS_ARGS, "offer_hash"]),
  btcpay: freeze([...ADDRESS_ARGS, "order_match_id"]),
  dispenser: freeze([
    ...ADDRESS_ARGS, "asset", "give_quantity", "escrow_quantity",
    "mainchainrate", "status", "open_address", "oracle_address",
  ]),
  dispense: freeze([...ADDRESS_ARGS, "dispenser", "quantity"]),
  attach: freeze([
    ...ADDRESS_ARGS, "asset", "quantity", "utxo_value", "destination_vout",
  ]),
  detach: freeze([...UTXO_ARGS, "destination", "utxos"]),
  movetoutxo: freeze([...UTXO_ARGS, "destination", "utxo_value"]),
  pooldeposit: freeze([
    ...ADDRESS_ARGS, "asset_a", "asset_b", "quantity_a", "quantity_b",
    "min_lp_quantity", "lp_asset",
  ]),
  poolwithdraw: freeze([
    ...ADDRESS_ARGS, "asset_a", "asset_b", "quantity", "min_quantity_a",
    "min_quantity_b", "lp_asset",
  ]),
  bet: freeze([
    ...ADDRESS_ARGS, "feed_address", "bet_type", "deadline", "wager_quantity",
    "counterwager_quantity", "expiration", "leverage", "target_value",
  ]),
});

/** Construction arguments every Core 11.4.0 compose route accepts. */
export const COUNTERPARTY_SHARED_COMPOSE_ARGS: readonly string[] = freeze([
  "sat_per_vbyte", "confirmation_target", "exact_fee", "max_fee", "inputs_set",
  "allow_unconfirmed_inputs", "exclude_utxos", "use_utxos_with_balances",
  "exclude_utxos_with_balances", "disable_utxo_locks", "use_all_inputs_set",
  "change_address", "more_outputs", "pubkeys", "return_only_data",
  "segwit_dust_size", "inscription", "validate", "fee_per_kb", "fee_provided",
  "custom_inputs", "unspent_tx_hash", "regular_dust_size", "multisig_dust_size",
  "extended_tx_info", "old_style_api", "p2sh_pretx_txid", "segwit",
  "message_only", "encoding", "multisig_pubkey", "verbose",
  "dust_return_pubkey", "return_psbt",
]);

/** Throws before any request when a defined param is not a Core 11.4 argument. */
export function assertCounterpartyComposeArgs(
  action: ComposeAction,
  params: object,
): void {
  const accepted = COUNTERPARTY_COMPOSE_ARGS[action];
  if (!accepted) return;
  const unknown = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key]) => key)
    .filter(
      (key) =>
        !accepted.includes(key) && !COUNTERPARTY_SHARED_COMPOSE_ARGS.includes(key),
    );
  if (unknown.length > 0) {
    throw new TypeError(
      `Counterparty Core 11.4 does not accept ${unknown.join(", ")} for ${action}`,
    );
  }
}
