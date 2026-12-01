import type { CounterpartyInteger } from "./compose.ts";

export interface CommonComposeParams {
  sat_per_vbyte?: number;
  confirmation_target?: number;
  exact_fee?: CounterpartyInteger;
  max_fee?: CounterpartyInteger;
  inputs_set?: string;
  allow_unconfirmed_inputs?: boolean;
  exclude_utxos?: string;
  use_utxos_with_balances?: boolean;
  exclude_utxos_with_balances?: boolean;
  disable_utxo_locks?: boolean;
  use_all_inputs_set?: boolean;
  change_address?: string;
  more_outputs?: string;
  pubkeys?: string;
  return_only_data?: boolean;
  segwit_dust_size?: CounterpartyInteger;
  inscription?: boolean;
  validate?: boolean;
  fee_per_kb?: CounterpartyInteger;
  fee_provided?: CounterpartyInteger;
  custom_inputs?: string;
  unspent_tx_hash?: string;
  regular_dust_size?: CounterpartyInteger;
  multisig_dust_size?: CounterpartyInteger;
  extended_tx_info?: boolean;
  old_style_api?: boolean;
  p2sh_pretx_txid?: string;
  segwit?: boolean;
  message_only?: boolean;
}

type AddressParams = CommonComposeParams & { address: string };
type UtxoParams = CommonComposeParams & { utxo: string };

export interface ComposeParamsByAction {
  attach: AddressParams & {
    asset: string;
    quantity: CounterpartyInteger;
    utxo_value?: CounterpartyInteger;
    destination_vout?: number;
  };
  bet: AddressParams & {
    feed_address: string;
    bet_type: number;
    deadline: CounterpartyInteger;
    wager_quantity: CounterpartyInteger;
    counterwager_quantity: CounterpartyInteger;
    expiration: number;
    leverage?: number;
    target_value?: CounterpartyInteger;
  };
  broadcast: AddressParams & {
    timestamp?: CounterpartyInteger;
    value?: number;
    fee_fraction?: number;
    text?: string;
    mime_type?: string;
  };
  btcpay: AddressParams & { order_match_id: string };
  burn: AddressParams & {
    quantity: CounterpartyInteger;
    overburn?: boolean;
  };
  cancel: AddressParams & { offer_hash: string };
  destroy: AddressParams & {
    asset: string;
    quantity: CounterpartyInteger;
    tag: string;
  };
  detach: UtxoParams & { destination?: string };
  dispense: AddressParams & {
    dispenser: string;
    quantity: CounterpartyInteger;
  };
  dispenser: AddressParams & {
    asset: string;
    give_quantity: CounterpartyInteger;
    escrow_quantity: CounterpartyInteger;
    mainchainrate: CounterpartyInteger;
    status: number;
    open_address?: string;
    oracle_address?: string;
  };
  dividend: AddressParams & {
    quantity_per_unit: CounterpartyInteger;
    asset: string;
    dividend_asset: string;
  };
  dogepay: AddressParams & { order_match_id: string };
  fairmint: AddressParams & {
    asset: string;
    quantity?: CounterpartyInteger;
  };
  fairminter: AddressParams & {
    asset: string;
    asset_parent?: string;
    lot_price?: CounterpartyInteger;
    lot_size?: CounterpartyInteger;
    max_mint_per_tx?: CounterpartyInteger;
    max_mint_per_address?: CounterpartyInteger;
    hard_cap?: CounterpartyInteger;
    premint_quantity?: CounterpartyInteger;
    start_block?: CounterpartyInteger;
    end_block?: CounterpartyInteger;
    soft_cap?: CounterpartyInteger;
    soft_cap_deadline_block?: CounterpartyInteger;
    minted_asset_commission?: number;
    burn_payment?: boolean;
    lock_description?: boolean;
    lock_quantity?: boolean;
    divisible?: boolean;
    description?: string;
    mime_type?: string;
    pool_quantity?: CounterpartyInteger;
    lp_asset?: string;
    price?: CounterpartyInteger;
    quantity_by_price?: CounterpartyInteger;
  };
  issuance: AddressParams & {
    asset: string;
    quantity: CounterpartyInteger;
    transfer_destination?: string;
    divisible?: boolean;
    lock?: boolean;
    reset?: boolean;
    description?: string;
    mime_type?: string;
  };
  movetoutxo: UtxoParams & {
    destination: string;
    utxo_value?: CounterpartyInteger;
  };
  mpma: AddressParams & {
    assets: string;
    destinations: string;
    quantities: string;
    memos?: readonly string[];
    memos_are_hex?: readonly boolean[] | boolean;
    memo?: string;
    memo_is_hex?: boolean;
  };
  order: AddressParams & {
    give_asset: string;
    give_quantity: CounterpartyInteger;
    get_asset: string;
    get_quantity: CounterpartyInteger;
    expiration: number;
    fee_required: CounterpartyInteger;
  };
  pooldeposit: AddressParams & {
    asset_a?: string;
    asset_b?: string;
    quantity_a?: CounterpartyInteger;
    quantity_b?: CounterpartyInteger;
    min_lp_quantity?: CounterpartyInteger;
    lp_asset?: string;
  };
  poolwithdraw: AddressParams & {
    asset_a?: string;
    asset_b?: string;
    quantity?: CounterpartyInteger;
    min_quantity_a?: CounterpartyInteger;
    min_quantity_b?: CounterpartyInteger;
    lp_asset?: string;
  };
  rps: AddressParams & {
    possible_moves: number;
    wager: CounterpartyInteger;
    move_random_hash: string;
    expiration: number;
  };
  rpsresolve: AddressParams & {
    move: number;
    random: string;
    rps_match_id: string;
  };
  send: AddressParams & {
    destination: string;
    asset: string;
    quantity: CounterpartyInteger;
    memo?: string;
    memo_is_hex?: boolean;
    use_enhanced_send?: boolean;
    no_dispense?: boolean;
  };
  sweep: AddressParams & {
    destination: string;
    flags: number;
    memo: string;
  };
}
