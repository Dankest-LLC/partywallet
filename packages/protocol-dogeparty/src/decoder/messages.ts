import { unpackAddress } from "./address.ts";
import { bytesToHex, hexToBytes, readFloat64BE, readUint16BE, readUint32BE, readUint64BE, requireBytes } from "./binary.ts";
import type { DecoderContext, DogepartyAction, MpmaSend, UnknownAction } from "./types.ts";

const SUBASSET_DIGITS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_@!";
const ISSUANCE_LOCK_HEIGHT = 3_852_387;
const ISSUANCE_RESET_HEIGHT = 4_200_500;
const ISSUANCE_RAW_DESCRIPTION_HEIGHT = 5_080_600;
const BROADCAST_COMPACT_TEXT_HEIGHTS = { mainnet: 423_888, testnet: 861_987 } as const;

function assetName(assetId: bigint): string {
  if (assetId === 0n) return "DOGE";
  if (assetId === 1n) return "XDP";
  if (assetId >= 26n ** 12n + 1n) return `A${assetId}`;
  let value = assetId;
  let name = "";
  while (value > 0n) {
    name = String.fromCharCode(65 + Number(value % 26n)) + name;
    value /= 26n;
  }
  if (name.length < 4) throw new Error("invalid asset id");
  return name;
}

function expandSubasset(data: Uint8Array): string {
  let value = 0n;
  for (const byte of data) value = value * 256n + BigInt(byte);
  let result = "";
  while (value !== 0n) {
    const digit = Number(value % 68n);
    if (digit === 0) throw new Error("invalid compact subasset");
    result = SUBASSET_DIGITS[digit - 1] + result;
    value /= 68n;
  }
  return result;
}

class BitReader {
  private readonly data: Uint8Array;
  private offset = 0;
  constructor(data: Uint8Array) {
    this.data = data;
  }
  bits(length: number): bigint {
    if (length < 0 || this.offset + length > this.data.length * 8) throw new Error("truncated bitstream");
    let value = 0n;
    for (let index = 0; index < length; index += 1) {
      const bitOffset = this.offset++;
      value = (value << 1n) | BigInt((this.data[bitOffset >> 3] >> (7 - (bitOffset & 7))) & 1);
    }
    return value;
  }
  bytes(length: number): Uint8Array {
    return Uint8Array.from({ length }, () => Number(this.bits(8)));
  }
}

function bitMemo(reader: BitReader): { memo: string | Uint8Array | null; memoIsHex: boolean | null } {
  if (reader.bits(1) === 0n) return { memo: null, memoIsHex: null };
  const memoIsHex = reader.bits(1) === 1n;
  const bytes = reader.bytes(Number(reader.bits(6)));
  return { memo: memoIsHex ? bytes : new TextDecoder("utf-8", { fatal: true }).decode(bytes), memoIsHex };
}

function decodeMpma(data: Uint8Array): MpmaSend[] {
  const addressCount = readUint16BE(data);
  if (addressCount === 0) throw new Error("empty MPMA address table");
  let offset = 2;
  const addresses: string[] = [];
  for (let index = 0; index < addressCount; index += 1) {
    requireBytes(data, offset, 21);
    addresses.push(unpackAddress(data.slice(offset, offset + 21)));
    offset += 21;
  }
  const reader = new BitReader(data.slice(offset));
  const globalMemo = bitMemo(reader);
  const addressBits = Math.ceil(Math.log2(addressCount));
  const sends: MpmaSend[] = [];
  while (reader.bits(1) === 1n) {
    const asset = assetName(reader.bits(64));
    const recipientCount = addressBits === 0 ? 1 : Number(reader.bits(addressBits)) + 1;
    for (let index = 0; index < recipientCount; index += 1) {
      const addressIndex = addressBits === 0 ? 0 : Number(reader.bits(addressBits));
      if (addressIndex >= addresses.length) throw new Error("invalid MPMA address index");
      const quantity = reader.bits(64);
      const ownMemo = bitMemo(reader);
      sends.push({ asset, destination: addresses[addressIndex], quantity, ...(ownMemo.memo === null ? globalMemo : ownMemo) });
    }
  }
  return sends;
}

function unknown(data: Uint8Array, messageId: number | null, reason: string, context: DecoderContext): UnknownAction {
  return { type: "unknown", messageId, dataHex: bytesToHex(data), reason, ...(context.encoding ? { encoding: context.encoding } : {}) };
}

function action(type: DogepartyAction["type"], messageId: number, fields: Record<string, unknown>, context: DecoderContext): DogepartyAction {
  return { type, messageId, ...fields, ...(context.encoding ? { encoding: context.encoding } : {}) } as DogepartyAction;
}

function parseMessageType(data: Uint8Array): { messageId: number; payload: Uint8Array } {
  requireBytes(data, 0, 1);
  if (data[0] !== 0) return { messageId: data[0], payload: data.slice(1) };
  requireBytes(data, 0, 4);
  return { messageId: readUint32BE(data), payload: data.slice(4) };
}

function requireLength(data: Uint8Array, length: number): void {
  if (data.length !== length) throw new Error("invalid message length");
}

function issuanceHeaderLength(blockIndex?: number, subasset = false): number {
  const height = blockIndex ?? Number.MAX_SAFE_INTEGER;
  if (subasset) return height < ISSUANCE_LOCK_HEIGHT ? 18 : height < ISSUANCE_RESET_HEIGHT ? 19 : 20;
  return height < ISSUANCE_LOCK_HEIGHT ? 26 : height < ISSUANCE_RESET_HEIGHT ? 27 : 28;
}

function description(data: Uint8Array, pascal: boolean): string | null {
  if (data.length === 0) return "";
  const bytes = pascal ? data.slice(1, Math.min(data.length, data[0] + 1)) : data;
  if (bytes[0] === 0xc0 && new TextDecoder().decode(bytes.slice(1)) === "NULL") return null;
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function decodeIssuance(messageId: number, payload: Uint8Array, context: DecoderContext): DogepartyAction {
  const subasset = messageId === 21;
  const headerLength = issuanceHeaderLength(context.blockIndex, subasset);
  requireBytes(payload, 0, headerLength);
  const asset = assetName(readUint64BE(payload));
  const quantity = readUint64BE(payload, 8);
  const divisible = payload[16] !== 0;
  if (subasset) {
    let cursor = 17;
    const lock = headerLength >= 19 ? payload[cursor++] !== 0 : false;
    const reset = headerLength >= 20 ? payload[cursor++] !== 0 : false;
    const compactLength = payload[cursor];
    requireBytes(payload, headerLength, compactLength);
    return action("issuance", messageId, {
      asset, quantity, divisible, lock, reset, callable: false, callDate: 0, callPrice: 0,
      subassetLongname: expandSubasset(payload.slice(headerLength, headerLength + compactLength)),
      description: description(payload.slice(headerLength + compactLength), false),
    }, context);
  }
  let cursor = 17;
  const lock = headerLength >= 27 ? payload[cursor++] !== 0 : false;
  const reset = headerLength >= 28 ? payload[cursor++] !== 0 : false;
  const callable = payload[cursor++] !== 0;
  const callDate = readUint32BE(payload, cursor);
  cursor += 4;
  const callPrice = new DataView(payload.buffer, payload.byteOffset + cursor, 4).getFloat32(0, false);
  return action("issuance", messageId, {
    asset, quantity, divisible, lock, reset, callable, callDate, callPrice,
    description: description(payload.slice(headerLength), (context.blockIndex ?? Number.MAX_SAFE_INTEGER) < ISSUANCE_RAW_DESCRIPTION_HEIGHT),
  }, context);
}

function decodeSend(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 16);
  return action("send", 0, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), destination: context.destination ?? null }, context);
}

function decodeEnhancedSend(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireBytes(payload, 0, 37);
  if (payload.length > 71) throw new Error("memo too long");
  return action("enhancedSend", 2, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), destination: unpackAddress(payload.slice(16, 37)), memo: payload.length === 37 ? null : payload.slice(37) }, context);
}

function decodeMpmaMessage(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  return action("mpma", 3, { sends: decodeMpma(payload) }, context);
}

function decodeSweep(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireBytes(payload, 0, 22);
  if (payload.length > 56) throw new Error("memo too long");
  const flags = payload[21];
  const memoBytes = payload.slice(22);
  return action("sweep", 4, { destination: unpackAddress(payload.slice(0, 21)), flags, memo: memoBytes.length === 0 ? null : flags & 4 ? memoBytes : new TextDecoder().decode(memoBytes) }, context);
}

function decodeOrder(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  if (payload.length !== 42 && payload.length !== 44) throw new Error("invalid message length");
  const longExpiration = payload.length === 44;
  return action("order", 10, { giveAsset: assetName(readUint64BE(payload)), giveQuantity: readUint64BE(payload, 8), getAsset: assetName(readUint64BE(payload, 16)), getQuantity: readUint64BE(payload, 24), expiration: longExpiration ? readUint32BE(payload, 32) : readUint16BE(payload, 32), feeRequired: readUint64BE(payload, longExpiration ? 36 : 34) }, context);
}

function decodeBtcpay(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 64);
  return action("btcpay", 11, { orderMatchId: `${bytesToHex(payload.slice(0, 32))}_${bytesToHex(payload.slice(32, 64))}` }, context);
}

function decodeDispenser(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireBytes(payload, 0, 33);
  const status = payload[32];
  let offset = 33;
  let actionAddress: string | null = null;
  let oracleAddress: string | null = null;
  if ((status === 1 || status === 10) && payload.length >= offset + 21) {
    actionAddress = unpackAddress(payload.slice(offset, offset + 21));
    offset += 21;
  }
  if (payload.length >= offset + 21) oracleAddress = unpackAddress(payload.slice(offset, offset + 21));
  return action("dispenser", 12, { asset: assetName(readUint64BE(payload)), giveQuantity: readUint64BE(payload, 8), escrowQuantity: readUint64BE(payload, 16), mainchainRate: readUint64BE(payload, 24), status, actionAddress, oracleAddress }, context);
}

function readCompactSize(data: Uint8Array): { length: number; width: number } {
  const first = data[0];
  const width = first < 0xfd ? 1 : first === 0xfd ? 3 : first === 0xfe ? 5 : 9;
  if (data.length < width) throw new Error("invalid message length");
  if (width === 1) return { length: first, width };
  let length = 0;
  for (let index = width - 1; index >= 1; index -= 1) length = length * 0x100 + data[index];
  return { length, width };
}

function broadcastText(data: Uint8Array, context: DecoderContext): string {
  if (data.length === 0) return "";
  const compactHeight = context.network === "testnet" ? BROADCAST_COMPACT_TEXT_HEIGHTS.testnet : BROADCAST_COMPACT_TEXT_HEIGHTS.mainnet;
  const compact = context.blockIndex === undefined || context.blockIndex >= compactHeight;
  const { length, width } = compact ? readCompactSize(data) : { length: data[0], width: 1 };
  if (width + length > data.length) throw new Error("invalid message length");
  return new TextDecoder().decode(data.slice(width, width + length));
}

function decodeBroadcast(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireBytes(payload, 0, 16);
  return action("broadcast", 30, { timestamp: readUint32BE(payload), value: readFloat64BE(payload, 4), feeFraction: readUint32BE(payload, 12), text: broadcastText(payload.slice(16), context) }, context);
}

function decodeBet(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 38);
  return action("bet", 40, { betType: readUint16BE(payload), deadline: readUint32BE(payload, 2), wagerQuantity: readUint64BE(payload, 6), counterwagerQuantity: readUint64BE(payload, 14), targetValue: readFloat64BE(payload, 22), leverage: readUint32BE(payload, 30), expiration: readUint32BE(payload, 34) }, context);
}

function decodeDividend(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  if (payload.length !== 16 && payload.length !== 24) throw new Error("invalid message length");
  return action("dividend", 50, { quantityPerUnit: readUint64BE(payload), asset: assetName(readUint64BE(payload, 8)), dividendAsset: payload.length >= 24 ? assetName(readUint64BE(payload, 16)) : "XDP" }, context);
}

function decodeBurn(context: DecoderContext): DogepartyAction {
  return action("burn", 60, { burned: 0n }, context);
}

function decodeCancel(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 32);
  return action("cancel", 70, { offerHash: bytesToHex(payload.slice(0, 32)) }, context);
}

function decodeRps(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 46);
  return action("rps", 80, { possibleMoves: readUint16BE(payload), wager: readUint64BE(payload, 2), moveRandomHash: bytesToHex(payload.slice(10, 42)), expiration: readUint32BE(payload, 42) }, context);
}

function decodeRpsResolve(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireLength(payload, 82);
  return action("rpsresolve", 81, { move: readUint16BE(payload), random: bytesToHex(payload.slice(2, 18)), rpsMatchId: `${bytesToHex(payload.slice(18, 50))}_${bytesToHex(payload.slice(50, 82))}` }, context);
}

function decodeDestroy(payload: Uint8Array, context: DecoderContext): DogepartyAction {
  requireBytes(payload, 0, 16);
  if (payload.length > 50) throw new Error("tag too long");
  return action("destroy", 110, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), tag: payload.length === 16 ? null : payload.slice(16) }, context);
}

function decodeKnownMessage(messageId: number, payload: Uint8Array, context: DecoderContext): DogepartyAction | null {
  switch (messageId) {
    case 0: return decodeSend(payload, context);
    case 2: return decodeEnhancedSend(payload, context);
    case 3: return decodeMpmaMessage(payload, context);
    case 4: return decodeSweep(payload, context);
    case 10: return decodeOrder(payload, context);
    case 11: return decodeBtcpay(payload, context);
    case 12: return decodeDispenser(payload, context);
    case 20: case 21: return decodeIssuance(messageId, payload, context);
    case 30: return decodeBroadcast(payload, context);
    case 40: return decodeBet(payload, context);
    case 50: return decodeDividend(payload, context);
    case 60: return decodeBurn(context);
    case 70: return decodeCancel(payload, context);
    case 80: return decodeRps(payload, context);
    case 81: return decodeRpsResolve(payload, context);
    case 110: return decodeDestroy(payload, context);
    default: return null;
  }
}

export function decodeDogepartyData(input: string | Uint8Array, context: DecoderContext = {}): DogepartyAction {
  const data = typeof input === "string" ? hexToBytes(input) : input;
  let messageId: number | null = null;
  try {
    const parsed = parseMessageType(data);
    messageId = parsed.messageId;
    return decodeKnownMessage(messageId, parsed.payload, context)
      ?? unknown(data, messageId, "unsupported message type", context);
  } catch (error) {
    return unknown(data, messageId, error instanceof Error ? error.message : "could not decode", context);
  }
}
