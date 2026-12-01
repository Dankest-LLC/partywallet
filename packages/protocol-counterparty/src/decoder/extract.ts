import { scriptAddress } from "./address.ts";
import { bytesToHex, concatBytes, hexToBytes, rc4, requireBytes } from "./binary.ts";
import { decodeCbor, encodeCbor, type CborValue } from "./cbor.ts";
import type { CounterpartyNetwork, ExtractedCounterpartyData } from "./types.ts";

const PREFIX = new TextEncoder().encode("CNTRPRTY");
const BURN_HASHES = [
  "818895f3dc2c178629d3d2d8fa3ec4a3f8179821",
  "a11b66a67b3ff69671c8f82254099faf374b800e",
];

interface Cursor {
  data: Uint8Array;
  offset: number;
}

interface ParsedTransaction {
  inputs: Array<{ txid: string }>;
  outputs: Array<{ value: bigint; script: Uint8Array }>;
  witnesses: Uint8Array[][];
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
  for (let i = 7; i >= 0; i -= 1) result = (result << 8n) | BigInt(value[i]);
  return result;
}

function varint(cursor: Cursor): number {
  const marker = read(cursor, 1)[0];
  if (marker < 0xfd) return marker;
  if (marker === 0xfd) { const value = read(cursor, 2); return value[0] + value[1] * 0x100; }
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
  for (let i = 0; i < inputCount; i += 1) {
    const txid = bytesToHex(read(cursor, 32).reverse());
    read(cursor, 4);
    read(cursor, varint(cursor));
    read(cursor, 4);
    inputs.push({ txid });
  }
  const outputs: Array<{ value: bigint; script: Uint8Array }> = [];
  const outputCount = varint(cursor);
  for (let i = 0; i < outputCount; i += 1) outputs.push({ value: uint64LE(cursor), script: read(cursor, varint(cursor)) });
  const witnesses: Uint8Array[][] = [];
  if (segwit) {
    for (let i = 0; i < inputCount; i += 1) {
      const items: Uint8Array[] = [];
      const count = varint(cursor);
      for (let n = 0; n < count; n += 1) items.push(read(cursor, varint(cursor)));
      witnesses.push(items);
    }
  }
  read(cursor, 4);
  if (cursor.offset !== cursor.data.length || inputs.length === 0) throw new Error("invalid transaction");
  return { inputs, outputs, witnesses };
}

function burnOutput(outputs: ParsedTransaction["outputs"]): ParsedTransaction["outputs"][number] | undefined {
  return outputs.find(({ script }) => script.length === 25 && script[0] === 0x76 && script[1] === 0xa9 && script[2] === 0x14 && script[23] === 0x88 && script[24] === 0xac
    && BURN_HASHES.includes(bytesToHex(script.slice(3, 23))));
}

export function extractBurnValue(rawHex: string): bigint | null {
  return burnOutput(parseTransaction(rawHex).outputs)?.value ?? null;
}

function scriptPushes(script: Uint8Array): Array<Uint8Array | number> {
  const result: Array<Uint8Array | number> = [];
  for (let offset = 0; offset < script.length;) {
    const opcode = script[offset++];
    let length = -1;
    if (opcode >= 1 && opcode <= 75) length = opcode;
    else if (opcode === 0x4c) { requireBytes(script, offset, 1); length = script[offset++]; }
    else if (opcode === 0x4d) { requireBytes(script, offset, 2); length = script[offset] + script[offset + 1] * 0x100; offset += 2; }
    else if (opcode === 0x4e) { requireBytes(script, offset, 4); length = script[offset] + script[offset + 1] * 0x100 + script[offset + 2] * 0x10000 + script[offset + 3] * 0x1000000; offset += 4; }
    if (length >= 0) { requireBytes(script, offset, length); result.push(script.slice(offset, offset + length)); offset += length; }
    else result.push(opcode);
  }
  return result;
}

function stripPrefix(data: Uint8Array): Uint8Array | null {
  if (data.length < PREFIX.length) return null;
  for (let i = 0; i < PREFIX.length; i += 1) if (data[i] !== PREFIX[i]) return null;
  return data.slice(PREFIX.length);
}

function extractOpReturn(outputs: ParsedTransaction["outputs"], key: Uint8Array): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  for (const output of outputs) {
    if (output.script[0] !== 0x6a) continue;
    const pushes = scriptPushes(output.script.slice(1));
    for (const push of pushes) if (push instanceof Uint8Array) chunks.push(push);
  }
  if (chunks.length === 0) return null;
  return stripPrefix(rc4(concatBytes(...chunks), key));
}

function extractMultisig(outputs: ParsedTransaction["outputs"], key: Uint8Array): Uint8Array | null {
  const result: Uint8Array[] = [];
  for (const output of outputs) {
    const instructions = scriptPushes(output.script);
    if (instructions.length !== 6 || instructions[0] !== 0x51 || instructions[4] !== 0x53 || instructions[5] !== 0xae) continue;
    const keys = instructions.slice(1, 3);
    if (!keys.every((item) => item instanceof Uint8Array && item.length === 33)) continue;
    const encrypted = concatBytes(...(keys as Uint8Array[]).map((item) => item.slice(1, -1)));
    const decrypted = rc4(encrypted, key);
    const length = decrypted[0];
    if (length > decrypted.length - 1) continue;
    const chunk = stripPrefix(decrypted.slice(1, length + 1));
    if (chunk) result.push(chunk);
  }
  return result.length === 0 ? null : concatBytes(...result);
}

function extractEnvelope(witnesses: Uint8Array[][]): Uint8Array | null {
  for (const witness of witnesses) {
    for (const item of witness) {
      let instructions: Array<Uint8Array | number>;
      try { instructions = scriptPushes(item); } catch { continue; }
      const start = instructions.findIndex((value, index) => value === 0x63 && index > 0 && instructions[index - 1] === 0);
      if (start < 0) continue;
      const end = instructions.indexOf(0x68, start + 1);
      if (end < 0) continue;
      const body = instructions.slice(start + 1, end);
      if (body[0] instanceof Uint8Array && new TextDecoder().decode(body[0]) === "ord") {
        const metadata: Uint8Array[] = [];
        const content: Uint8Array[] = [];
        let mimeType = "text/plain";
        let inContent = false;
        for (let i = 1; i < body.length; i += 1) {
          const value = body[i];
          if (value === 0) { inContent = true; continue; }
          if (!(value instanceof Uint8Array)) continue;
          if (inContent) { content.push(value); continue; }
          const tag = value;
          const taggedValue = body[++i];
          if (tag.length === 1 && tag[0] === 1 && taggedValue instanceof Uint8Array) mimeType = new TextDecoder().decode(taggedValue);
          if (tag.length === 1 && tag[0] === 5 && taggedValue instanceof Uint8Array) metadata.push(taggedValue);
        }
        if (metadata.length === 0) continue;
        const decoded = decodeCbor(concatBytes(...metadata));
        if (!Array.isArray(decoded) || decoded.length === 0 || typeof decoded[0] !== "number") continue;
        const [messageId, ...fields] = decoded;
        fields.push(mimeType);
        fields.push(concatBytes(...content));
        return concatBytes(Uint8Array.of(messageId), encodeCbor(fields as CborValue[]));
      }
      const chunks = body.filter((value): value is Uint8Array => value instanceof Uint8Array);
      if (chunks.length > 0) return concatBytes(...chunks);
    }
  }
  return null;
}

export function extractCounterpartyData(rawHex: string, network: CounterpartyNetwork = "mainnet"): ExtractedCounterpartyData | null {
  const transaction = parseTransaction(rawHex);
  const firstInputTxid = transaction.inputs[0].txid;
  const destinations = transaction.outputs.map((output, vout) => ({ address: scriptAddress(output.script, network), value: output.value, vout }));
  const taproot = extractEnvelope(transaction.witnesses);
  if (taproot) return { data: taproot, encoding: "taproot", firstInputTxid, destinations };
  const key = hexToBytes(firstInputTxid);
  const opreturn = extractOpReturn(transaction.outputs, key);
  if (opreturn) return { data: opreturn, encoding: "opreturn", firstInputTxid, destinations };
  const multisig = extractMultisig(transaction.outputs, key);
  if (multisig) return { data: multisig, encoding: "multisig", firstInputTxid, destinations };
  if (burnOutput(transaction.outputs)) {
    return { data: Uint8Array.of(60), encoding: "synthetic", firstInputTxid, destinations };
  }
  return null;
}
