import type { Decoder, ProtocolParams } from "@partywallet/protocol-api";
import { PREFIX_SWITCH_HEIGHT } from "../descriptor.ts";
import { extractDogecoinOutputs, extractDogepartyData } from "./extract.ts";
import { decodeDogepartyData } from "./messages.ts";
import type { DecoderContext, DogepartyAction, KnownDispenser } from "./types.ts";

const LEGACY_BURN_ADDRESS = "DDogepartyxxxxxxxxxxxxxxxxxxw1dfzr";
const CURRENT_BURN_ADDRESS = "DParty4kWgih7MpTUivMn1icgC5x7fxALP";
const TESTNET_BURN_ADDRESS = "ndogepartyxxxxxxxxxxxxxxxxxxwpsZCH";

function dispenserAddresses(context: DecoderContext): Set<string> {
  const values: Array<string | KnownDispenser> = [
    ...(context.knownDispensers ?? []),
    ...(context.dispensers ?? []),
    ...(context.dispenserAddresses ?? []),
  ];
  return new Set(values.flatMap((value) => {
    if (typeof value === "string") return [value];
    return [value.source, value.address].filter((item): item is string => typeof item === "string");
  }));
}

export function decodeDogepartyTransaction(rawHex: string, context: DecoderContext = {}): DogepartyAction {
  let outputs: ReturnType<typeof extractDogecoinOutputs>;
  try {
    outputs = extractDogecoinOutputs(rawHex, context.network);
  } catch (error) {
    return { type: "unknown", messageId: null, dataHex: "", reason: error instanceof Error ? error.message : "invalid transaction" };
  }
  let extracted;
  try {
    extracted = extractDogepartyData(rawHex, context.blockIndex, context.network);
  } catch (error) {
    return { type: "unknown", messageId: null, dataHex: "", reason: error instanceof Error ? error.message : "invalid transaction" };
  }
  if (extracted) {
    const destination = extracted.destinations.find((output) => output.address !== null)?.address ?? null;
    return decodeDogepartyData(extracted.data, { ...context, destination, encoding: extracted.encoding });
  }
  const burnAddress = context.blockIndex !== undefined && context.blockIndex < PREFIX_SWITCH_HEIGHT ? LEGACY_BURN_ADDRESS : CURRENT_BURN_ADDRESS;
  // The testnet and regtest burn shares one P2PKH hash, so it is matched by re-rendering outputs
  // with the testnet version byte; composeBurn decodes without network context.
  const burn = outputs.find((output) => output.address === burnAddress)
    ?? extractDogecoinOutputs(rawHex, "testnet").find((output) => output.address === TESTNET_BURN_ADDRESS);
  if (burn) return { type: "burn", messageId: 60, burned: burn.value, encoding: "synthetic" };
  const known = dispenserAddresses(context);
  const dispense = outputs.find((output) => output.address !== null && known.has(output.address));
  if (dispense?.address) return { type: "dispense", messageId: 13, destination: dispense.address, dogeAmount: dispense.value, encoding: "synthetic" };
  return { type: "unknown", messageId: null, dataHex: "", reason: "no Dogeparty data" };
}

export class DogepartyDecoder implements Decoder<DogepartyAction> {
  decode(rawtransaction: string, context: ProtocolParams = {}): DogepartyAction {
    const network = context.network;
    if (typeof network === "string" && network !== "mainnet" && network !== "testnet" && network !== "regtest") {
      throw new TypeError(`unsupported Dogeparty network ${network}`);
    }
    return decodeDogepartyTransaction(rawtransaction, {
      ...(typeof context.blockIndex === "number" ? { blockIndex: context.blockIndex } : {}),
      ...(network === "mainnet" || network === "testnet" || network === "regtest" ? { network } : {}),
      ...(Array.isArray(context.knownDispensers) ? { knownDispensers: context.knownDispensers as Array<string | KnownDispenser> } : {}),
      ...(Array.isArray(context.dispensers) ? { dispensers: context.dispensers as Array<string | KnownDispenser> } : {}),
      ...(Array.isArray(context.dispenserAddresses) ? { dispenserAddresses: context.dispenserAddresses as string[] } : {}),
    });
  }
}

export const dogepartyDecoder = new DogepartyDecoder();

export { dogepartyPrefix, extractDogecoinOutputs, extractDogepartyData } from "./extract.ts";
export { decodeDogepartyData } from "./messages.ts";
export type { DecoderContext, DogepartyAction, DogepartyActionType, DogepartyEncoding, DogepartyNetwork, ExtractedDogepartyData, KnownDispenser, MpmaSend, UnknownAction } from "./types.ts";
