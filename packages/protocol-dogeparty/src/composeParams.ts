import type { ProtocolParams } from "@partywallet/protocol-api";

/**
 * Argument names each dogeparty-lib `compose()` accepts, keyed by JSON-RPC
 * method suffix. The node forwards every `create_*` key outside the common
 * args into `compose()` as a keyword, so a key missing here is rejected.
 */
export const DOGEPARTY_COMPOSE_SIGNATURES: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    bet: [
      "source",
      "feed_address",
      "bet_type",
      "deadline",
      "wager_quantity",
      "counterwager_quantity",
      "target_value",
      "leverage",
      "expiration",
    ],
    broadcast: ["source", "timestamp", "value", "fee_fraction", "text"],
    burn: ["source", "quantity", "overburn"],
    cancel: ["source", "offer_hash"],
    destroy: ["source", "asset", "quantity", "tag"],
    dispenser: [
      "source",
      "asset",
      "give_quantity",
      "escrow_quantity",
      "mainchainrate",
      "status",
      "open_address",
      "oracle_address",
    ],
    dividend: ["source", "quantity_per_unit", "asset", "dividend_asset"],
    dogepay: ["source", "order_match_id"],
    issuance: [
      "source",
      "transfer_destination",
      "asset",
      "quantity",
      "divisible",
      "lock",
      // PartyWallet fork seam: Preserve reset when filtering Dogeparty issuance compose parameters.
      "reset",
      "description",
    ],
    order: [
      "source",
      "give_asset",
      "give_quantity",
      "get_asset",
      "get_quantity",
      "expiration",
      "fee_required",
    ],
    rps: ["source", "possible_moves", "wager", "move_random_hash", "expiration"],
    rpsresolve: ["source", "move", "random", "rps_match_id"],
    send: [
      "source",
      "destination",
      "asset",
      "quantity",
      "memo",
      "memo_is_hex",
      "use_enhanced_send",
    ],
    sweep: ["source", "destination", "flags", "memo"],
  });

/** Keys dogeparty-lib's API layer consumes itself before calling `compose()`. */
export const DOGEPARTY_COMMON_ARGS: readonly string[] = Object.freeze([
  "encoding",
  "fee_per_kb",
  "regular_dust_size",
  "multisig_dust_size",
  "op_return_value",
  "pubkey",
  "allow_unconfirmed_inputs",
  "fee",
  "fee_provided",
  "estimate_fee_per_kb",
  "estimate_fee_per_kb_nblocks",
  "estimate_fee_per_kb_conf_target",
  "estimate_fee_per_kb_mode",
  "unspent_tx_hash",
  "custom_inputs",
  "dust_return_pubkey",
  "disable_utxo_locks",
  "extended_tx_info",
  "p2sh_source_multisig_pubkeys",
  "p2sh_source_multisig_pubkeys_required",
  "p2sh_pretx_txid",
]);

/**
 * Drops every key the node would reject for `create_<rpcAction>`. A method
 * without a known signature keeps only the common args.
 */
export function dogepartyWireParams(rpcAction: string, params: ProtocolParams): ProtocolParams {
  const allowed = new Set<string>([
    ...DOGEPARTY_COMMON_ARGS,
    ...(Object.hasOwn(DOGEPARTY_COMPOSE_SIGNATURES, rpcAction)
      ? DOGEPARTY_COMPOSE_SIGNATURES[rpcAction]
      : []),
  ]);
  return Object.fromEntries(Object.entries(params).filter(([key]) => allowed.has(key)));
}
