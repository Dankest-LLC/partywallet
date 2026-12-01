import type { Decoder, ProtocolParams } from "@partywallet/protocol-api";
import { extractBurnValue, extractCounterpartyData } from "./extract.ts";
import { decodeCounterpartyData } from "./messages.ts";
import type { CounterpartyAction, DecoderContext } from "./types.ts";

const BURN_ADDRESSES = ["1CounterpartyXXXXXXXXXXXXXXXUWLpVr", "mvCounterpartyXXXXXXXXXXXXXXW24Hef"];

export function decodeCounterpartyTransaction(rawHex: string, context: Omit<DecoderContext, "encoding" | "destination"> = {}): CounterpartyAction {
  let extracted;
  try { extracted = extractCounterpartyData(rawHex, context.network); }
  catch (error) {
    return { type: "unknown", messageId: null, dataHex: "", reason: error instanceof Error ? error.message : "invalid transaction" };
  }
  if (!extracted && context.utxoSource) {
    return {
      type: "movetoutxo",
      messageId: 100,
      source: context.utxoSource,
      destinationVout: context.utxoDestinationVout ?? 0,
      encoding: "synthetic",
    };
  }
  if (!extracted) return { type: "unknown", messageId: null, dataHex: "", reason: "no Counterparty data" };
  const firstDestination = extracted.destinations.find((output) => output.address !== null)?.address || null;
  const decoded = decodeCounterpartyData(extracted.data, { ...context, destination: firstDestination, encoding: extracted.encoding });
  if (decoded.type === "burn") {
    return { ...decoded, burned: extractBurnValue(rawHex) ?? 0n };
  }
  return decoded;
}

export function decodeBitcoinBurn(outputs: Array<{ address: string | null; value: bigint }>): CounterpartyAction | null {
  const burn = outputs.find((output) => output.address !== null && BURN_ADDRESSES.includes(output.address));
  return burn ? { type: "burn", messageId: 60, burned: burn.value } : null;
}

export class CounterpartyDecoder implements Decoder<CounterpartyAction> {
  decode(rawtransaction: string, context: ProtocolParams = {}): CounterpartyAction {
    const network = context.network;
    if (typeof network === "string" && network !== "mainnet" && network !== "testnet4" && network !== "regtest") {
      throw new TypeError(`unsupported Counterparty network ${network}`);
    }
    return decodeCounterpartyTransaction(rawtransaction, {
      ...(typeof context.blockIndex === "number" ? { blockIndex: context.blockIndex } : {}),
      ...(network === "mainnet" || network === "testnet4" || network === "regtest" ? { network } : {}),
      ...(typeof context.utxoSource === "string" ? { utxoSource: context.utxoSource } : {}),
      ...(typeof context.utxoDestinationVout === "number" ? { utxoDestinationVout: context.utxoDestinationVout } : {}),
    });
  }
}

export const counterpartyDecoder = new CounterpartyDecoder();

export { decodeCounterpartyData, extractCounterpartyData };
export type { CounterpartyAction, CounterpartyActionType, CounterpartyEncoding, CounterpartyNetwork, DecoderContext, ExtractedCounterpartyData, MpmaSend, UnknownAction } from "./types.ts";
