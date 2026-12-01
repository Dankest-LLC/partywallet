import { concatBytes, readFloat64BE, readUint16BE, readUint32BE, readUint64BE, requireBytes } from "./binary.ts";

export type CborValue = bigint | number | string | Uint8Array | boolean | null | CborValue[] | { [key: string]: CborValue };

function integerValue(value: bigint): bigint | number {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;
}

interface DecoderState {
  data: Uint8Array;
  offset: number;
}

function readLength(state: DecoderState, additional: number): bigint {
  const { data } = state;
  if (additional < 24) return BigInt(additional);
  if (additional === 24) { requireBytes(data, state.offset, 1); return BigInt(data[state.offset++]); }
  if (additional === 25) { const value = readUint16BE(data, state.offset); state.offset += 2; return BigInt(value); }
  if (additional === 26) { const value = readUint32BE(data, state.offset); state.offset += 4; return BigInt(value); }
  if (additional === 27) { const value = readUint64BE(data, state.offset); state.offset += 8; return value; }
  throw new Error("unsupported CBOR length");
}

function readString(state: DecoderState, major: number, additional: number): CborValue {
  if (additional === 31) {
    const chunks: Uint8Array[] = [];
    while (state.data[state.offset] !== 0xff) {
      const chunk = readValue(state);
      if (major === 2 && chunk instanceof Uint8Array) chunks.push(chunk);
      else if (major === 3 && typeof chunk === "string") chunks.push(new TextEncoder().encode(chunk));
      else throw new Error("invalid indefinite CBOR string");
    }
    state.offset += 1;
    const combined = concatBytes(...chunks);
    return major === 2 ? combined : new TextDecoder("utf-8", { fatal: true }).decode(combined);
  }
  const length = Number(readLength(state, additional));
  requireBytes(state.data, state.offset, length);
  const value = state.data.slice(state.offset, state.offset + length);
  state.offset += length;
  return major === 2 ? value : new TextDecoder("utf-8", { fatal: true }).decode(value);
}

function readArray(state: DecoderState, additional: number): CborValue[] {
  const result: CborValue[] = [];
  if (additional === 31) {
    while (state.data[state.offset] !== 0xff) result.push(readValue(state));
    state.offset += 1;
  } else {
    const length = Number(readLength(state, additional));
    for (let index = 0; index < length; index += 1) result.push(readValue(state));
  }
  return result;
}

function readMap(state: DecoderState, additional: number): Record<string, CborValue> {
  const result: Record<string, CborValue> = {};
  const length = Number(readLength(state, additional));
  for (let index = 0; index < length; index += 1) {
    const key = String(readValue(state));
    Object.defineProperty(result, key, {
      value: readValue(state), enumerable: true, writable: true, configurable: true,
    });
  }
  return result;
}

function readSimple(state: DecoderState, additional: number): CborValue {
  if (additional === 20) return false;
  if (additional === 21) return true;
  if (additional === 22 || additional === 23) return null;
  if (additional === 26) {
    requireBytes(state.data, state.offset, 4);
    const value = new DataView(state.data.buffer, state.data.byteOffset + state.offset, 4).getFloat32(0, false);
    state.offset += 4;
    return value;
  }
  if (additional === 27) { const value = readFloat64BE(state.data, state.offset); state.offset += 8; return value; }
  throw new Error("unsupported CBOR value");
}

function readValue(state: DecoderState): CborValue {
  requireBytes(state.data, state.offset, 1);
  const head = state.data[state.offset++];
  const major = head >> 5;
  const additional = head & 31;
  if (major === 0) return integerValue(readLength(state, additional));
  if (major === 1) return integerValue(-1n - readLength(state, additional));
  if (major === 2 || major === 3) return readString(state, major, additional);
  if (major === 4) return readArray(state, additional);
  if (major === 5) return readMap(state, additional);
  if (major === 7) return readSimple(state, additional);
  throw new Error("unsupported CBOR value");
}

export function decodeCbor(data: Uint8Array): CborValue {
  const state: DecoderState = { data, offset: 0 };
  const value = readValue(state);
  if (state.offset !== data.length) throw new Error("trailing CBOR data");
  return value;
}

function encodeHead(major: number, value: bigint): Uint8Array {
  if (value < 24n) return Uint8Array.of((major << 5) | Number(value));
  if (value <= 0xffn) return Uint8Array.of((major << 5) | 24, Number(value));
  if (value <= 0xffffn) return Uint8Array.of((major << 5) | 25, Number(value >> 8n), Number(value & 0xffn));
  if (value <= 0xffffffffn) return Uint8Array.of((major << 5) | 26, Number(value >> 24n), Number((value >> 16n) & 0xffn), Number((value >> 8n) & 0xffn), Number(value & 0xffn));
  const output = new Uint8Array(9);
  output[0] = (major << 5) | 27;
  for (let i = 0; i < 8; i += 1) output[8 - i] = Number((value >> BigInt(i * 8)) & 0xffn);
  return output;
}

export function encodeCbor(value: CborValue): Uint8Array {
  if (typeof value === "bigint" || typeof value === "number" && Number.isInteger(value)) {
    const integer = BigInt(value);
    return integer >= 0n ? encodeHead(0, integer) : encodeHead(1, -1n - integer);
  }
  if (typeof value === "number") {
    const output = new Uint8Array(9); output[0] = 0xfb; new DataView(output.buffer).setFloat64(1, value, false); return output;
  }
  if (value instanceof Uint8Array) return concatBytes(encodeHead(2, BigInt(value.length)), value);
  if (typeof value === "string") { const bytes = new TextEncoder().encode(value); return concatBytes(encodeHead(3, BigInt(bytes.length)), bytes); }
  if (Array.isArray(value)) return concatBytes(encodeHead(4, BigInt(value.length)), ...value.map(encodeCbor));
  if (value === false) return Uint8Array.of(0xf4);
  if (value === true) return Uint8Array.of(0xf5);
  if (value === null) return Uint8Array.of(0xf6);
  const entries = Object.entries(value);
  return concatBytes(encodeHead(5, BigInt(entries.length)), ...entries.flatMap(([key, item]) => [encodeCbor(key), encodeCbor(item)]));
}
