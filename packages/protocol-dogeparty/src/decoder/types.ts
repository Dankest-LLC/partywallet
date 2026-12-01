export type DogepartyEncoding = "opreturn" | "multisig" | "pubkeyhash" | "synthetic";
export type DogepartyNetwork = "mainnet" | "testnet" | "regtest";

export type DogepartyActionType =
  | "send" | "enhancedSend" | "mpma" | "issuance" | "dispenser" | "dispense"
  | "order" | "btcpay" | "broadcast" | "dividend" | "sweep" | "destroy"
  | "burn" | "cancel" | "bet" | "rps" | "rpsresolve" | "unknown";

export interface KnownDispenser {
  readonly source?: string;
  readonly address?: string;
}

export interface DecoderContext {
  readonly blockIndex?: number;
  readonly destination?: string | null;
  readonly encoding?: DogepartyEncoding;
  readonly network?: DogepartyNetwork;
  readonly knownDispensers?: readonly (string | KnownDispenser)[];
  readonly dispensers?: readonly (string | KnownDispenser)[];
  readonly dispenserAddresses?: readonly string[];
}

export interface ActionBase {
  type: DogepartyActionType;
  messageId: number | null;
  encoding?: DogepartyEncoding;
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

type KnownAction<Type extends Exclude<DogepartyActionType, "unknown">, Fields> =
  Omit<ActionBase, "type"> & { type: Type } & Fields;

export type DogepartyAction =
  | KnownAction<"send", { asset: string; quantity: bigint; destination: string | null }>
  | KnownAction<"enhancedSend", { asset: string; quantity: bigint; destination: string; memo: string | Uint8Array | null }>
  | KnownAction<"mpma", { sends: MpmaSend[] }>
  | KnownAction<"issuance", { asset: string; quantity: bigint; divisible: boolean; lock: boolean; reset: boolean; callable: boolean; callDate: number; callPrice: number; description: string | null; subassetLongname?: string }>
  | KnownAction<"dispenser", { asset: string; giveQuantity: bigint; escrowQuantity: bigint; mainchainRate: bigint; status: number; actionAddress: string | null; oracleAddress: string | null }>
  | KnownAction<"dispense", { destination: string; dogeAmount: bigint }>
  | KnownAction<"order", { giveAsset: string; giveQuantity: bigint; getAsset: string; getQuantity: bigint; expiration: number; feeRequired: bigint }>
  | KnownAction<"btcpay", { orderMatchId: string }>
  | KnownAction<"broadcast", { timestamp: number; value: number; feeFraction: number; text: string }>
  | KnownAction<"dividend", { quantityPerUnit: bigint; asset: string; dividendAsset: string }>
  | KnownAction<"sweep", { destination: string; flags: number; memo: string | Uint8Array | null }>
  | KnownAction<"destroy", { asset: string; quantity: bigint; tag: Uint8Array | null }>
  | KnownAction<"burn", { burned: bigint }>
  | KnownAction<"cancel", { offerHash: string }>
  | KnownAction<"bet", { betType: number; deadline: number; wagerQuantity: bigint; counterwagerQuantity: bigint; targetValue: number; leverage: number; expiration: number }>
  | KnownAction<"rps", { possibleMoves: number; wager: bigint; moveRandomHash: string; expiration: number }>
  | KnownAction<"rpsresolve", { move: number; random: string; rpsMatchId: string }>
  | UnknownAction;

export interface ExtractedDogepartyData {
  data: Uint8Array;
  encoding: Exclude<DogepartyEncoding, "synthetic">;
  prefix: "CNTRPRTY" | "DOGEPRTY" | "XX";
  firstInputTxid: string;
  destinations: Array<{ address: string | null; value: bigint; vout: number }>;
}
