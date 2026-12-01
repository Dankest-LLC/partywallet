export type CounterpartyEncoding = "opreturn" | "multisig" | "taproot" | "synthetic";
export type CounterpartyNetwork = "mainnet" | "testnet4" | "regtest";

export type CounterpartyActionType =
  | "send"
  | "enhancedSend"
  | "mpma"
  | "issuance"
  | "fairminter"
  | "fairmint"
  | "attach"
  | "detach"
  | "movetoutxo"
  | "pooldeposit"
  | "poolwithdraw"
  | "dispenser"
  | "dispense"
  | "order"
  | "cancel"
  | "btcpay"
  | "broadcast"
  | "dividend"
  | "sweep"
  | "destroy"
  | "burn"
  | "bet"
  | "rps"
  | "rpsresolve"
  | "unknown";

export interface DecoderContext {
  blockIndex?: number;
  destination?: string | null;
  encoding?: CounterpartyEncoding;
  network?: CounterpartyNetwork;
  utxoSource?: string;
  utxoDestinationVout?: number;
}

export interface ActionBase {
  type: CounterpartyActionType;
  messageId: number | null;
  encoding?: CounterpartyEncoding;
}

export interface UnknownAction extends ActionBase {
  type: "unknown";
  dataHex: string;
  reason: string;
}

export interface MpmaSend {
  asset: string;
  destination: string;
  quantity: bigint;
  memo: string | Uint8Array | null;
  memoIsHex: boolean | null;
}

type KnownAction<Type extends Exclude<CounterpartyActionType, "unknown">, Fields> =
  Omit<ActionBase, "type"> & { type: Type } & Fields;

export type CounterpartyAction =
  | KnownAction<"send", { asset: string; quantity: bigint; destination: string | null }>
  | KnownAction<"enhancedSend", { asset: string; quantity: bigint; destination: string; memo: unknown }>
  | KnownAction<"mpma", { sends: MpmaSend[] }>
  | KnownAction<"issuance", {
      asset: string; quantity: bigint; divisible: boolean; lock: boolean; reset: boolean;
      mimeType: string; description: string | null; subassetLongname?: string;
    }>
  | KnownAction<"fairminter", {
      asset: string; assetParent: string | null; price: bigint; quantityByPrice: bigint;
      maxMintPerTx: bigint; maxMintPerAddress: bigint; hardCap: bigint; premintQuantity: bigint;
      startBlock: number; endBlock: number; softCap: bigint; softCapDeadlineBlock: number;
      mintedAssetCommission: number; burnPayment: boolean; lockDescription: boolean;
      lockQuantity: boolean; divisible: boolean; mimeType: string; description: string | null;
      poolQuantity: bigint; lpAsset: string | null;
    }>
  | KnownAction<"fairmint", { asset: string; quantity: bigint }>
  | KnownAction<"attach", { asset: string; quantity: bigint; destinationVout: number | null }>
  | KnownAction<"detach", { destination: string | null }>
  | KnownAction<"movetoutxo", {
      source: string; destination?: string | null; asset?: string; quantity?: bigint; destinationVout?: number;
    }>
  | KnownAction<"pooldeposit", {
      assetA: string; assetB: string; quantityA: bigint; quantityB: bigint; minLpQuantity: bigint; lpAsset: string;
    }>
  | KnownAction<"poolwithdraw", {
      assetA: string; assetB: string; quantity: bigint; minQuantityA: bigint; minQuantityB: bigint;
    }>
  | KnownAction<"dispenser", {
      asset: string; giveQuantity: bigint; escrowQuantity: bigint; mainchainRate: bigint; status: number;
      actionAddress: string | null; oracleAddress: string | null;
    }>
  | KnownAction<"dispense", { destination: string | null; dataHex: string }>
  | KnownAction<"order", {
      giveAsset: string; giveQuantity: bigint; getAsset: string; getQuantity: bigint;
      expiration: number; feeRequired: bigint;
    }>
  | KnownAction<"cancel", { offerHash: string }>
  | KnownAction<"btcpay", { orderMatchId: string }>
  | KnownAction<"broadcast", {
      timestamp: number; value: number; feeFraction: number; mimeType: string; text: string | null;
    }>
  | KnownAction<"dividend", { quantityPerUnit: bigint; asset: string; dividendAsset: string }>
  | KnownAction<"sweep", { destination: string; flags: number; memo: unknown }>
  | KnownAction<"destroy", { asset: string; quantity: bigint; tag: Uint8Array | null }>
  | KnownAction<"burn", { burned?: bigint }>
  | KnownAction<"bet", {
      betType: number; deadline: number; wagerQuantity: bigint; counterwagerQuantity: bigint;
      targetValue: number; leverage: number; expiration: number;
    }>
  | KnownAction<"rps", {
      possibleMoves?: number; wager?: bigint; moveRandomHash?: string; expiration?: number; dataHex?: string;
    }>
  | KnownAction<"rpsresolve", { move?: number; random?: string; rpsMatchId?: string; dataHex?: string }>
  | UnknownAction;

export interface ExtractedCounterpartyData {
  data: Uint8Array;
  encoding: CounterpartyEncoding;
  firstInputTxid: string;
  destinations: Array<{ address: string | null; value: bigint; vout: number }>;
}
