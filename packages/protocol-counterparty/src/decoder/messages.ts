import { unpackAddress } from "./address.ts";
import { bytesToHex, hexToBytes, readFloat64BE, readUint16BE, readUint32BE, readUint64BE, requireBytes } from "./binary.ts";
import { decodeCbor, type CborValue } from "./cbor.ts";
import type { CounterpartyAction, CounterpartyNetwork, DecoderContext, MpmaSend, UnknownAction } from "./types.ts";

const SUBASSET_DIGITS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_@!";

function assetName(assetId: bigint): string {
  if (assetId === 0n) return "BTC";
  if (assetId === 1n) return "XCP";
  if (assetId >= 26n ** 12n + 1n) return `A${assetId}`;
  let value = assetId;
  let name = "";
  while (value > 0n) {
    const remainder = Number(value % 26n);
    name = String.fromCharCode(65 + remainder) + name;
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

function bigintValue(value: CborValue): bigint {
  if (typeof value !== "bigint" && typeof value !== "number") throw new Error("expected integer");
  return BigInt(value);
}

function numberValue(value: CborValue): number {
  if (typeof value !== "number" && typeof value !== "bigint") throw new Error("expected number");
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new Error("integer is not safely representable");
  return result;
}

function booleanValue(value: CborValue): boolean {
  if (typeof value === "boolean") return value;
  if (value === 0 || value === 0n) return false;
  if (value === 1 || value === 1n) return true;
  throw new Error("expected boolean");
}

function textValue(value: CborValue | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return new TextDecoder("utf-8", { fatal: false }).decode(value);
  throw new Error("expected text");
}

function cborArray(data: Uint8Array): CborValue[] {
  const value = decodeCbor(data);
  if (!Array.isArray(value)) throw new Error("expected CBOR array");
  return value;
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
    for (let i = 0; i < length; i += 1) {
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

function decodeMpma(data: Uint8Array, network: CounterpartyNetwork): MpmaSend[] {
  const addressCount = readUint16BE(data);
  if (addressCount === 0) throw new Error("empty MPMA address table");
  let offset = 2;
  const addresses: string[] = [];
  const variable = data[offset] >= 21 && data[offset] <= 42;
  for (let i = 0; i < addressCount; i += 1) {
    const length = variable ? data[offset++] : 21;
    requireBytes(data, offset, length);
    addresses.push(unpackAddress(data.slice(offset, offset + length), network));
    offset += length;
  }
  const reader = new BitReader(data.slice(offset));
  const globalMemo = bitMemo(reader);
  const addressBits = Math.ceil(Math.log2(addressCount));
  const sends: MpmaSend[] = [];
  while (reader.bits(1) === 1n) {
    const asset = assetName(reader.bits(64));
    const recipientCount = addressBits === 0 ? 1 : Number(reader.bits(addressBits)) + 1;
    for (let i = 0; i < recipientCount; i += 1) {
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

function action(type: CounterpartyAction["type"], messageId: number, fields: Record<string, unknown>, context: DecoderContext): CounterpartyAction {
  return { type, messageId, ...fields, ...(context.encoding ? { encoding: context.encoding } : {}) } as CounterpartyAction;
}

function parseMessageType(data: Uint8Array): { messageId: number; payload: Uint8Array } {
  requireBytes(data, 0, 1);
  if (data[0] !== 0) return { messageId: data[0], payload: data.slice(1) };
  requireBytes(data, 0, 4);
  return { messageId: readUint32BE(data), payload: data.slice(4) };
}

function decodeIssuance(messageId: number, payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  try {
    const fields = cborArray(payload);
    const subasset = messageId === 21 || messageId === 23;
    const common: Record<string, unknown> = {
      asset: assetName(bigintValue(fields[0])), quantity: bigintValue(fields[1]), divisible: booleanValue(fields[2]),
      lock: booleanValue(fields[3]), reset: booleanValue(fields[4]),
    };
    if (subasset) {
      if (!(fields[6] instanceof Uint8Array)) throw new Error("invalid compact subasset");
      common.subassetLongname = expandSubasset(fields[6]);
      common.mimeType = textValue(fields[7]) || "text/plain";
      common.description = textValue(fields[8]);
    } else {
      common.mimeType = textValue(fields[5]) || "text/plain";
      common.description = textValue(fields[6]);
    }
    return action("issuance", messageId, common, context);
  } catch {
    const subasset = messageId === 21 || messageId === 23;
    const baseLength = subasset ? 20 : 19;
    requireBytes(payload, 0, baseLength);
    const fields: Record<string, unknown> = {
      asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), divisible: payload[16] !== 0,
      lock: payload[17] !== 0, reset: payload[18] !== 0, mimeType: "text/plain",
    };
    if (subasset) {
      const length = payload[19];
      requireBytes(payload, 20, length);
      fields.subassetLongname = expandSubasset(payload.slice(20, 20 + length));
      fields.description = new TextDecoder().decode(payload.slice(20 + length));
    } else fields.description = new TextDecoder().decode(payload.slice(19));
    return action("issuance", messageId, fields, context);
  }
}

function decodeFairminter(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  let fields: CborValue[];
  try { fields = cborArray(payload); }
  catch {
    const values = new TextDecoder().decode(payload).split("|");
    if (values.length < 17) throw new Error("invalid fairminter");
    return action("fairminter", 90, {
      asset: values[0], assetParent: values[1] || null, price: BigInt(values[2]), quantityByPrice: BigInt(values[3]),
      maxMintPerTx: BigInt(values[4]), maxMintPerAddress: 0n, hardCap: BigInt(values[5]), premintQuantity: BigInt(values[6]),
      startBlock: Number(values[7]), endBlock: Number(values[8]), softCap: BigInt(values[9]), softCapDeadlineBlock: Number(values[10]),
      mintedAssetCommission: Number(values[11]) / 1e8, burnPayment: values[12] === "1", lockDescription: values[13] === "1",
      lockQuantity: values[14] === "1", divisible: values[15] === "1", mimeType: "text/plain", description: values.slice(16).join("|"),
      poolQuantity: 0n, lpAsset: null,
    }, context);
  }
  if (fields.length < 19) throw new Error("invalid fairminter");
  const withPool = fields.length >= 21;
  return action("fairminter", 90, {
    asset: assetName(bigintValue(fields[0])), assetParent: bigintValue(fields[1]) === 0n ? null : assetName(bigintValue(fields[1])),
    price: bigintValue(fields[2]), quantityByPrice: bigintValue(fields[3]), maxMintPerTx: bigintValue(fields[4]),
    maxMintPerAddress: bigintValue(fields[5]), hardCap: bigintValue(fields[6]), premintQuantity: bigintValue(fields[7]),
    startBlock: numberValue(fields[8]), endBlock: numberValue(fields[9]), softCap: bigintValue(fields[10]),
    softCapDeadlineBlock: numberValue(fields[11]), mintedAssetCommission: Number(bigintValue(fields[12])) / 1e8,
    burnPayment: booleanValue(fields[13]), lockDescription: booleanValue(fields[14]), lockQuantity: booleanValue(fields[15]),
    divisible: booleanValue(fields[16]), poolQuantity: withPool ? bigintValue(fields[17]) : 0n,
    lpAsset: withPool && bigintValue(fields[18]) !== 0n ? assetName(bigintValue(fields[18])) : null,
    mimeType: textValue(fields[withPool ? 19 : 17]) || "text/plain", description: textValue(fields[withPool ? 20 : 18]),
  }, context);
}

function decodeSend(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 16);
  return action("send", 0, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), destination: context.destination || null }, context);
}

function decodeEnhancedSend(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  try {
    const fields = cborArray(payload);
    if (!(fields[2] instanceof Uint8Array)) throw new Error("invalid address");
    const memo = fields[3] instanceof Uint8Array && fields[3].length === 0 ? null : fields[3];
    return action("enhancedSend", 2, { asset: assetName(bigintValue(fields[0])), quantity: bigintValue(fields[1]), destination: unpackAddress(fields[2], context.network), memo }, context);
  } catch {
    requireBytes(payload, 0, 37);
    return action("enhancedSend", 2, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), destination: unpackAddress(payload.slice(16, 37), context.network), memo: payload.length === 37 ? null : payload.slice(37) }, context);
  }
}

function decodeSweep(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  try {
    const fields = cborArray(payload);
    if (!(fields[0] instanceof Uint8Array)) throw new Error("invalid address");
    return action("sweep", 4, { destination: unpackAddress(fields[0], context.network), flags: numberValue(fields[1]), memo: fields[2] ?? null }, context);
  } catch {
    requireBytes(payload, 0, 22);
    const flags = payload[21];
    const memoBytes = payload.slice(22);
    return action("sweep", 4, { destination: unpackAddress(payload.slice(0, 21), context.network), flags, memo: memoBytes.length === 0 ? null : flags & 4 ? memoBytes : new TextDecoder().decode(memoBytes) }, context);
  }
}

function decodeOrder(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 42);
  return action("order", 10, { giveAsset: assetName(readUint64BE(payload)), giveQuantity: readUint64BE(payload, 8), getAsset: assetName(readUint64BE(payload, 16)), getQuantity: readUint64BE(payload, 24), expiration: readUint16BE(payload, 32), feeRequired: readUint64BE(payload, 34) }, context);
}

function decodeDispenser(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 33);
  let offset = 33;
  const status = payload[32];
  let actionAddress: string | null = null;
  let oracleAddress: string | null = null;
  if ((status === 1 || status === 10) && payload.length >= offset + 21) { actionAddress = unpackAddress(payload.slice(offset, offset + 21), context.network); offset += 21; }
  if (payload.length >= offset + 21) oracleAddress = unpackAddress(payload.slice(offset, offset + 21), context.network);
  return action("dispenser", 12, { asset: assetName(readUint64BE(payload)), giveQuantity: readUint64BE(payload, 8), escrowQuantity: readUint64BE(payload, 16), mainchainRate: readUint64BE(payload, 24), status, actionAddress, oracleAddress }, context);
}

function decodeBroadcast(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  try {
    const fields = cborArray(payload);
    return action("broadcast", 30, { timestamp: numberValue(fields[0]), value: Number(fields[1]), feeFraction: numberValue(fields[2]), mimeType: textValue(fields[3]) || "text/plain", text: textValue(fields[4]) }, context);
  } catch {
    requireBytes(payload, 0, 16);
    return action("broadcast", 30, { timestamp: readUint32BE(payload), value: readFloat64BE(payload, 4), feeFraction: readUint32BE(payload, 12), mimeType: "text/plain", text: new TextDecoder().decode(payload.slice(16)) }, context);
  }
}

function decodeBet(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 38);
  return action("bet", 40, { betType: readUint16BE(payload), deadline: readUint32BE(payload, 2), wagerQuantity: readUint64BE(payload, 6), counterwagerQuantity: readUint64BE(payload, 14), targetValue: readFloat64BE(payload, 22), leverage: readUint32BE(payload, 30), expiration: readUint32BE(payload, 34) }, context);
}

function decodeDividend(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 16);
  return action("dividend", 50, { quantityPerUnit: readUint64BE(payload), asset: assetName(readUint64BE(payload, 8)), dividendAsset: payload.length >= 24 ? assetName(readUint64BE(payload, 16)) : "XCP" }, context);
}

function decodeRps(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  if (payload.length < 44) return action("rps", 80, { dataHex: bytesToHex(payload) }, context);
  requireBytes(payload, 0, 44);
  return action("rps", 80, { possibleMoves: readUint16BE(payload), wager: readUint64BE(payload, 2), moveRandomHash: bytesToHex(payload.slice(10, 42)), expiration: readUint16BE(payload, 42) }, context);
}

function decodeRpsResolve(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  if (payload.length < 50) return action("rpsresolve", 81, { dataHex: bytesToHex(payload) }, context);
  requireBytes(payload, 0, 50);
  return action("rpsresolve", 81, { move: readUint16BE(payload), random: bytesToHex(payload.slice(2, 18)), rpsMatchId: bytesToHex(payload.slice(18, 50)) }, context);
}

function decodeFairmint(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  try {
    const fields = cborArray(payload);
    return action("fairmint", 91, { asset: assetName(bigintValue(fields[0])), quantity: bigintValue(fields[1]) }, context);
  } catch {
    const [asset, quantity] = new TextDecoder().decode(payload).split("|");
    return action("fairmint", 91, { asset, quantity: BigInt(quantity) }, context);
  }
}

function decimalBigInt(value: string, reason: string): bigint {
  if (!/^(?:0|[1-9]\d*)$/.test(value)) throw new Error(reason);
  return BigInt(value);
}

function decimalSafeInteger(value: string, reason: string): number {
  const parsed = decimalBigInt(value, reason);
  if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(reason);
  return Number(parsed);
}

function decodeMoveToUtxo(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  const [source, destination, asset, quantity] = new TextDecoder().decode(payload).split("|");
  if (!source || !asset || quantity === undefined) throw new Error("invalid movetoutxo");
  return action("movetoutxo", 100, {
    source, destination: destination || null, asset, quantity: decimalBigInt(quantity, "invalid movetoutxo quantity"),
  }, context);
}

function decodeAttach(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  const [asset, quantity, destinationVout] = new TextDecoder().decode(payload).split("|");
  if (!asset || quantity === undefined) throw new Error("invalid attach");
  return action("attach", 101, {
    asset,
    quantity: decimalBigInt(quantity, "invalid attach quantity"),
    destinationVout: destinationVout ? decimalSafeInteger(destinationVout, "invalid attach destination vout") : null,
  }, context);
}

function decodeDestroy(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 16);
  return action("destroy", 110, { asset: assetName(readUint64BE(payload)), quantity: readUint64BE(payload, 8), tag: payload.length === 16 ? null : payload.slice(16) }, context);
}

function decodePoolDeposit(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 48);
  return action("pooldeposit", 120, { assetA: assetName(readUint64BE(payload)), assetB: assetName(readUint64BE(payload, 8)), quantityA: readUint64BE(payload, 16), quantityB: readUint64BE(payload, 24), minLpQuantity: readUint64BE(payload, 32), lpAsset: assetName(readUint64BE(payload, 40)) }, context);
}

function decodePoolWithdraw(payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  requireBytes(payload, 0, 40);
  return action("poolwithdraw", 121, { assetA: assetName(readUint64BE(payload)), assetB: assetName(readUint64BE(payload, 8)), quantity: readUint64BE(payload, 16), minQuantityA: readUint64BE(payload, 24), minQuantityB: readUint64BE(payload, 32) }, context);
}

function decodeMessage(messageId: number, payload: Uint8Array, context: DecoderContext): CounterpartyAction {
  switch (messageId) {
    case 0: return decodeSend(payload, context);
    case 2: return decodeEnhancedSend(payload, context);
    case 3: return action("mpma", messageId, { sends: decodeMpma(payload, context.network ?? "mainnet") }, context);
    case 4: return decodeSweep(payload, context);
    case 10: return decodeOrder(payload, context);
    case 11: requireBytes(payload, 0, 64); return action("btcpay", messageId, { orderMatchId: bytesToHex(payload.slice(0, 64)) }, context);
    case 12: return decodeDispenser(payload, context);
    case 13: return action("dispense", messageId, { destination: context.destination || null, dataHex: bytesToHex(payload) }, context);
    case 20: case 21: case 22: case 23: return decodeIssuance(messageId, payload, context);
    case 30: return decodeBroadcast(payload, context);
    case 40: return decodeBet(payload, context);
    case 50: return decodeDividend(payload, context);
    case 60: return action("burn", messageId, {}, context);
    case 70: requireBytes(payload, 0, 32); return action("cancel", messageId, { offerHash: bytesToHex(payload.slice(0, 32)) }, context);
    case 80: return decodeRps(payload, context);
    case 81: return decodeRpsResolve(payload, context);
    case 90: return decodeFairminter(payload, context);
    case 91: return decodeFairmint(payload, context);
    case 100: return decodeMoveToUtxo(payload, context);
    case 101: return decodeAttach(payload, context);
    case 102: { const destination = new TextDecoder().decode(payload); return action("detach", messageId, { destination: destination === "0" ? null : destination }, context); }
    case 110: return decodeDestroy(payload, context);
    case 120: return decodePoolDeposit(payload, context);
    case 121: return decodePoolWithdraw(payload, context);
    default: throw new Error("unsupported message type");
  }
}

export function decodeCounterpartyData(input: string | Uint8Array, context: DecoderContext = {}): CounterpartyAction {
  const data = typeof input === "string" ? hexToBytes(input) : input;
  let messageId: number | null = null;
  try {
    const parsed = parseMessageType(data);
    messageId = parsed.messageId;
    return decodeMessage(messageId, parsed.payload, context);
  } catch (error) {
    return unknown(data, messageId, error instanceof Error ? error.message : "could not decode", context);
  }
}
