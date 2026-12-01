import { PREFIX_SWITCH_HEIGHT } from "../descriptor.ts";
import { scriptAddress } from "./address.ts";
import { bytesToHex, concatBytes, hexToBytes, rc4, requireBytes } from "./binary.ts";
import type { DogepartyEncoding, DogepartyNetwork, ExtractedDogepartyData } from "./types.ts";

interface Cursor {
  data: Uint8Array;
  offset: number;
}

interface ParsedTransaction {
  inputs: Array<{ txid: string }>;
  outputs: Array<{ value: bigint; script: Uint8Array }>;
}

function read(cursor: Cursor, length: number): Uint8Array {
  requireBytes(cursor.data, cursor.offset, length);
  const result = cursor.data.slice(cursor.offset, cursor.offset + length);
  cursor.offset += length;
  return result;
}

function uint32LE(cursor: Cursor): number {
  const value = read(cursor, 4);
  return value[0] + value[1] * 0x100 + value[2] * 0x10000 + value[3] * 0x1000000;
}

function uint64LE(cursor: Cursor): bigint {
  const value = read(cursor, 8);
  let result = 0n;
  for (let index = 7; index >= 0; index -= 1) result = (result << 8n) | BigInt(value[index]);
  return result;
}

function varint(cursor: Cursor): number {
  const marker = read(cursor, 1)[0];
  if (marker < 0xfd) return marker;
  if (marker === 0xfd) {
    const value = read(cursor, 2);
    return value[0] + value[1] * 0x100;
  }
  if (marker === 0xfe) return uint32LE(cursor);
  const value = uint64LE(cursor);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("oversized varint");
  return Number(value);
}

function parseTransaction(rawHex: string): ParsedTransaction {
  const cursor: Cursor = { data: hexToBytes(rawHex), offset: 0 };
  read(cursor, 4);
  let inputCount = varint(cursor);
  let segwit = false;
  if (inputCount === 0) {
    if (read(cursor, 1)[0] !== 1) throw new Error("invalid segwit marker");
    segwit = true;
    inputCount = varint(cursor);
  }
  const inputs: Array<{ txid: string }> = [];
  for (let index = 0; index < inputCount; index += 1) {
    const txid = bytesToHex(read(cursor, 32).reverse());
    read(cursor, 4);
    read(cursor, varint(cursor));
    read(cursor, 4);
    inputs.push({ txid });
  }
  const outputs: Array<{ value: bigint; script: Uint8Array }> = [];
  const outputCount = varint(cursor);
  for (let index = 0; index < outputCount; index += 1) {
    outputs.push({ value: uint64LE(cursor), script: read(cursor, varint(cursor)) });
  }
  if (segwit) {
    for (let index = 0; index < inputCount; index += 1) {
      const itemCount = varint(cursor);
      for (let item = 0; item < itemCount; item += 1) read(cursor, varint(cursor));
    }
  }
  read(cursor, 4);
  if (cursor.offset !== cursor.data.length || inputs.length === 0) throw new Error("invalid transaction");
  return { inputs, outputs };
}

function scriptPushes(script: Uint8Array): Array<Uint8Array | number> {
  const result: Array<Uint8Array | number> = [];
  for (let offset = 0; offset < script.length;) {
    const opcode = script[offset++];
    let length = -1;
    if (opcode >= 1 && opcode <= 75) length = opcode;
    else if (opcode === 0x4c) {
      requireBytes(script, offset, 1);
      length = script[offset++];
    } else if (opcode === 0x4d) {
      requireBytes(script, offset, 2);
      length = script[offset] + script[offset + 1] * 0x100;
      offset += 2;
    } else if (opcode === 0x4e) {
      requireBytes(script, offset, 4);
      length = script[offset] + script[offset + 1] * 0x100 + script[offset + 2] * 0x10000 + script[offset + 3] * 0x1000000;
      offset += 4;
    }
    if (length >= 0) {
      requireBytes(script, offset, length);
      result.push(script.slice(offset, offset + length));
      offset += length;
    } else result.push(opcode);
  }
  return result;
}

function hasPrefix(data: Uint8Array, prefix: Uint8Array, offset = 0): boolean {
  if (offset < 0 || data.length < offset + prefix.length) return false;
  return prefix.every((byte, index) => data[offset + index] === byte);
}

function stripPrefix(data: Uint8Array, prefix: Uint8Array): Uint8Array | null {
  return hasPrefix(data, prefix) ? data.slice(prefix.length) : null;
}

function modernChunk(clear: Uint8Array, prefix: Uint8Array): Uint8Array | null {
  const length = clear[0];
  if (length === undefined || length > clear.length - 1) return null;
  return stripPrefix(clear.slice(1, length + 1), prefix);
}

function extractModern(outputs: ParsedTransaction["outputs"], key: Uint8Array, prefix: Uint8Array): { data: Uint8Array; encoding: Exclude<DogepartyEncoding, "synthetic">; dataVouts: Set<number> } | null {
  const carriers: Array<{ encoding: Exclude<DogepartyEncoding, "synthetic">; chunks: Uint8Array[]; dataVouts: Set<number> }> = [
    { encoding: "opreturn", chunks: [], dataVouts: new Set() },
    { encoding: "multisig", chunks: [], dataVouts: new Set() },
    { encoding: "pubkeyhash", chunks: [], dataVouts: new Set() },
  ];
  for (const [vout, output] of outputs.entries()) {
    const instructions = scriptPushes(output.script);
    if (instructions[0] === 0x6a) {
      for (const push of instructions.slice(1)) {
        if (!(push instanceof Uint8Array)) continue;
        const chunk = stripPrefix(rc4(push, key), prefix);
        if (chunk) {
          carriers[0].chunks.push(chunk);
          carriers[0].dataVouts.add(vout);
        }
      }
    }
    if (instructions.length === 6 && instructions[0] === 0x51 && instructions[4] === 0x53 && instructions[5] === 0xae) {
      const keys = instructions.slice(1, 3);
      if (keys.every((item) => item instanceof Uint8Array && item.length === 33)) {
        const encrypted = concatBytes(...(keys as Uint8Array[]).map((item) => item.slice(1, -1)));
        const chunk = modernChunk(rc4(encrypted, key), prefix);
        if (chunk) {
          carriers[1].chunks.push(chunk);
          carriers[1].dataVouts.add(vout);
        }
      }
    }
    if (output.script.length === 25 && output.script[0] === 0x76 && output.script[1] === 0xa9 && output.script[2] === 0x14 && output.script[23] === 0x88 && output.script[24] === 0xac) {
      const chunk = modernChunk(rc4(output.script.slice(3, 23), key), prefix);
      if (chunk) {
        carriers[2].chunks.push(chunk);
        carriers[2].dataVouts.add(vout);
      }
    }
  }
  const carrier = carriers.find(({ chunks }) => chunks.length > 0);
  return carrier ? { data: concatBytes(...carrier.chunks), encoding: carrier.encoding, dataVouts: carrier.dataVouts } : null;
}

function extractLegacy(outputs: ParsedTransaction["outputs"], key: Uint8Array, prefix: Uint8Array): { data: Uint8Array; encoding: Exclude<DogepartyEncoding, "synthetic">; dataVouts: Set<number> } | null {
  const chunks: Uint8Array[] = [];
  const dataVouts = new Set<number>();
  let encoding: Exclude<DogepartyEncoding, "synthetic"> | null = null;
  let pubkeyhashStarted = false;
  for (const [vout, output] of outputs.entries()) {
    const instructions = scriptPushes(output.script);
    if (instructions[0] === 0x6a) {
      for (const push of instructions.slice(1)) {
        if (push instanceof Uint8Array) {
          chunks.push(push);
          dataVouts.add(vout);
          encoding ??= "opreturn";
        }
      }
      continue;
    }
    if (instructions.length === 5 && instructions[0] === 0x51 && instructions[3] === 0x52 && instructions[4] === 0xae && instructions[2] instanceof Uint8Array) {
      const carrier = instructions[2];
      const length = carrier[0];
      if (carrier.length === 33 && length <= 32) {
        chunks.push(carrier.slice(1, length + 1));
        dataVouts.add(vout);
        encoding ??= "multisig";
      }
      continue;
    }
    if (output.script.length === 25 && output.script[0] === 0x76 && output.script[1] === 0xa9 && output.script[2] === 0x14 && output.script[23] === 0x88 && output.script[24] === 0xac) {
      const clear = rc4(output.script.slice(3, 23), key);
      if (hasPrefix(clear, prefix, 1) || pubkeyhashStarted) {
        const length = clear[0];
        if (length > 19) continue;
        let chunk = clear.slice(1, length + 1);
        pubkeyhashStarted = true;
        dataVouts.add(vout);
        encoding ??= "pubkeyhash";
        if (hasPrefix(chunk, prefix, chunk.length - prefix.length)) chunk = chunk.slice(0, -prefix.length);
        chunks.push(chunk);
      }
    }
  }
  if (chunks.length === 0 || !encoding) return null;
  const data = concatBytes(...chunks);
  const stripped = stripPrefix(data, prefix);
  return stripped ? { data: stripped, encoding, dataVouts } : null;
}

export function dogepartyPrefix(blockIndex?: number, network: DogepartyNetwork = "mainnet"): "CNTRPRTY" | "DOGEPRTY" | "XX" {
  if (network !== "mainnet") return "XX";
  return blockIndex !== undefined && blockIndex < PREFIX_SWITCH_HEIGHT ? "CNTRPRTY" : "DOGEPRTY";
}

export function extractDogepartyData(rawHex: string, blockIndex?: number, network: DogepartyNetwork = "mainnet"): ExtractedDogepartyData | null {
  const transaction = parseTransaction(rawHex);
  const firstInputTxid = transaction.inputs[0].txid;
  const key = hexToBytes(firstInputTxid);
  const preferredPrefix = dogepartyPrefix(blockIndex, network);
  // Preserve legacy decodes when callers provide a test-chain address context without a height.
  const acceptedPrefixes: Array<ExtractedDogepartyData["prefix"]> = network !== "mainnet" && blockIndex === undefined
    ? [preferredPrefix, "DOGEPRTY"]
    : [preferredPrefix];
  let prefix = preferredPrefix;
  let extracted: ReturnType<typeof extractModern> = null;
  for (const candidate of acceptedPrefixes) {
    const prefixBytes = new TextEncoder().encode(candidate);
    extracted = network === "mainnet" && blockIndex !== undefined && blockIndex < PREFIX_SWITCH_HEIGHT
      ? extractLegacy(transaction.outputs, key, prefixBytes)
      : extractModern(transaction.outputs, key, prefixBytes);
    if (extracted) {
      prefix = candidate;
      break;
    }
  }
  if (!extracted) return null;
  const destinations = transaction.outputs.map((output, vout) => ({
    address: extracted.dataVouts.has(vout) ? null : scriptAddress(output.script, network),
    value: output.value,
    vout,
  }));
  return { data: extracted.data, encoding: extracted.encoding, prefix, firstInputTxid, destinations };
}

export function extractDogecoinOutputs(rawHex: string, network: DogepartyNetwork = "mainnet"): Array<{ address: string | null; value: bigint; vout: number }> {
  return parseTransaction(rawHex).outputs.map((output, vout) => ({ address: scriptAddress(output.script, network), value: output.value, vout }));
}
