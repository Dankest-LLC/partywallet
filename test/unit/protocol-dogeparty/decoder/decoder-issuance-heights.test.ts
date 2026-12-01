import { describe, expect, it } from "vitest";

import { decodeDogepartyData } from "../../../../packages/protocol-dogeparty/src/decoder";

const ASSET_ID = 26n ** 3n;

function join(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, false);
  return bytes;
}

function uint64(value: bigint): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, value, false);
  return bytes;
}

function float32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, false);
  return bytes;
}

function plainIssuance(formatBytes: number[], descriptionBytes: number[]): Uint8Array {
  return join(
    Uint8Array.of(20),
    uint64(ASSET_ID),
    uint64(9n),
    Uint8Array.of(1, ...formatBytes, 1),
    uint32(42),
    float32(1.5),
    Uint8Array.from(descriptionBytes),
  );
}

function subassetIssuance(formatBytes: number[]): Uint8Array {
  return join(
    Uint8Array.of(21),
    uint64(ASSET_ID),
    uint64(9n),
    Uint8Array.of(1, ...formatBytes, 1, 1),
    new TextEncoder().encode("details"),
  );
}

describe("Dogeparty issuance format heights", () => {
  it.each([
    [3_852_386, [], false, false, 26],
    [3_852_387, [1], true, false, 27],
    [4_200_499, [1], true, false, 27],
    [4_200_500, [1, 1], true, true, 28],
  ] as const)("reads the plain issuance header at block %i", (blockIndex, formatBytes, lock, reset, headerLength) => {
    const message = plainIssuance([...formatBytes], [1, 120]);
    expect(message.length - 1 - 2).toBe(headerLength);
    expect(decodeDogepartyData(message, { blockIndex })).toMatchObject({
      type: "issuance",
      messageId: 20,
      asset: "BAAA",
      quantity: 9n,
      divisible: true,
      lock,
      reset,
      callable: true,
      callDate: 42,
      callPrice: 1.5,
      description: "x",
    });
  });

  it.each([
    [3_852_386, [], false, false, 18],
    [3_852_387, [1], true, false, 19],
    [4_200_499, [1], true, false, 19],
    [4_200_500, [1, 1], true, true, 20],
  ] as const)("reads the subasset issuance header at block %i", (blockIndex, formatBytes, lock, reset, headerLength) => {
    const message = subassetIssuance([...formatBytes]);
    expect(message.length - 1 - 1 - "details".length).toBe(headerLength);
    expect(decodeDogepartyData(message, { blockIndex })).toMatchObject({
      type: "issuance",
      messageId: 21,
      asset: "BAAA",
      quantity: 9n,
      divisible: true,
      lock,
      reset,
      callable: false,
      callDate: 0,
      callPrice: 0,
      subassetLongname: "a",
      description: "details",
    });
  });

  it("switches plain issuance descriptions from length-prefixed to raw bytes", () => {
    const descriptionBytes = [3, 97, 98, 99];
    const message = plainIssuance([1, 1], descriptionBytes);
    expect(decodeDogepartyData(message, { blockIndex: 5_080_599 })).toMatchObject({ description: "abc" });
    expect(decodeDogepartyData(message, { blockIndex: 5_080_600 })).toMatchObject({ description: "\u0003abc" });
  });

  it("uses the newest issuance format when blockIndex is missing", () => {
    const message = plainIssuance([1, 1], Array.from(new TextEncoder().encode("latest")));
    expect(decodeDogepartyData(message)).toMatchObject({
      type: "issuance",
      messageId: 20,
      lock: true,
      reset: true,
      description: "latest",
    });
  });
});
