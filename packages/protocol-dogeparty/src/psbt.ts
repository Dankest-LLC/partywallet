export type ParsedTransaction = {
  readonly unsigned: Uint8Array;
  readonly inputTxids: readonly string[];
  readonly outputCount: number;
};

export function hexBytes(hex: string, label: string): Uint8Array {
  if (typeof hex !== "string" || hex.length === 0 || hex.length % 2 || !/^[0-9a-f]+$/i.test(hex)) {
    throw new TypeError(`${label} must be non-empty even-length hexadecimal`);
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function bytesHex(bytes: Uint8Array): string {
  let value = "";
  for (const byte of bytes) value += byte.toString(16).padStart(2, "0");
  return value;
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function compactSize(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Invalid compact size");
  if (value < 0xfd) return Uint8Array.of(value);
  if (value <= 0xffff) return Uint8Array.of(0xfd, value & 0xff, (value >>> 8) & 0xff);
  if (value <= 0xffff_ffff) {
    return Uint8Array.of(
      0xfe,
      value & 0xff,
      (value >>> 8) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 24) & 0xff,
    );
  }
  const result = new Uint8Array(9);
  result[0] = 0xff;
  let remaining = BigInt(value);
  for (let index = 1; index < result.length; index += 1) {
    result[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return result;
}

function readCompactSize(bytes: Uint8Array, cursor: { value: number }): number {
  if (cursor.value >= bytes.length) throw new TypeError("Truncated transaction compact size");
  const prefix = bytes[cursor.value++];
  const byteCount = prefix === 0xfd ? 2 : prefix === 0xfe ? 4 : prefix === 0xff ? 8 : 0;
  if (byteCount === 0) return prefix;
  if (cursor.value + byteCount > bytes.length) {
    throw new TypeError("Truncated transaction compact size");
  }
  let value = 0n;
  for (let index = 0; index < byteCount; index += 1) {
    value |= BigInt(bytes[cursor.value + index]) << BigInt(index * 8);
  }
  cursor.value += byteCount;
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new TypeError("Transaction compact size is too large");
  return number;
}

function take(bytes: Uint8Array, cursor: { value: number }, length: number): Uint8Array {
  if (cursor.value + length > bytes.length) throw new TypeError("Truncated transaction");
  const value = bytes.subarray(cursor.value, cursor.value + length);
  cursor.value += length;
  return value;
}

export function parseUnsignedTransaction(txHex: string): ParsedTransaction {
  const bytes = hexBytes(txHex, "tx_hex");
  if (bytes.length < 10) throw new TypeError("tx_hex is too short");
  const cursor = { value: 0 };
  const version = take(bytes, cursor, 4);
  if (bytes[cursor.value] === 0 && bytes[cursor.value + 1] !== 0) {
    throw new TypeError("Dogeparty compose returned an unexpected witness transaction");
  }
  const inputCount = readCompactSize(bytes, cursor);
  if (inputCount === 0) throw new TypeError("Dogeparty compose transaction has no inputs");
  const inputTxids: string[] = [];
  const unsignedInputs: Uint8Array[] = [];
  for (let index = 0; index < inputCount; index += 1) {
    const hash = take(bytes, cursor, 32);
    const outputIndex = take(bytes, cursor, 4);
    const scriptLength = readCompactSize(bytes, cursor);
    take(bytes, cursor, scriptLength);
    const sequence = take(bytes, cursor, 4);
    inputTxids.push(bytesHex(Uint8Array.from(hash).reverse()));
    unsignedInputs.push(hash, outputIndex, Uint8Array.of(0), sequence);
  }
  const outputStart = cursor.value;
  const outputCount = readCompactSize(bytes, cursor);
  for (let index = 0; index < outputCount; index += 1) {
    take(bytes, cursor, 8);
    take(bytes, cursor, readCompactSize(bytes, cursor));
  }
  take(bytes, cursor, 4);
  if (cursor.value !== bytes.length) throw new TypeError("tx_hex has trailing data");
  return {
    unsigned: concatBytes([
      version,
      compactSize(inputCount),
      ...unsignedInputs,
      bytes.subarray(outputStart),
    ]),
    inputTxids,
    outputCount,
  };
}

function keyValue(key: Uint8Array, value: Uint8Array): Uint8Array {
  return concatBytes([compactSize(key.length), key, compactSize(value.length), value]);
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function psbtBytes(
  transaction: ParsedTransaction,
  previousTransactions: readonly Uint8Array[],
): Uint8Array {
  if (previousTransactions.length !== transaction.inputTxids.length) {
    throw new TypeError("Every PSBT input requires a previous transaction");
  }
  return concatBytes([
    Uint8Array.of(0x70, 0x73, 0x62, 0x74, 0xff),
    keyValue(Uint8Array.of(0), transaction.unsigned),
    Uint8Array.of(0),
    ...previousTransactions.flatMap((previous) => [
      keyValue(Uint8Array.of(0), previous),
      Uint8Array.of(0),
    ]),
    ...Array.from({ length: transaction.outputCount }, () => Uint8Array.of(0)),
  ]);
}

export function psbtFromTransaction(
  transaction: ParsedTransaction,
  previousTransactions: readonly Uint8Array[],
): string {
  return base64(psbtBytes(transaction, previousTransactions));
}

export function psbtHexFromTransaction(
  transaction: ParsedTransaction,
  previousTransactions: readonly Uint8Array[],
): string {
  return bytesHex(psbtBytes(transaction, previousTransactions));
}
