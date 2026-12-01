import { describe, expect, it } from "vitest";

import {
  decodeCbor,
  encodeCbor,
  type CborValue,
} from "../../../packages/protocol-counterparty/src/decoder/cbor.ts";
import { hexToBytes } from "../../../packages/protocol-counterparty/src/decoder/binary.ts";

describe("Counterparty CBOR codec", () => {
  it.each([
    ["zero", 0],
    ["largest inline integer", 23],
    ["one-byte integer", 24],
    ["255", 255],
    ["65536", 65_536],
    ["2**32", 2 ** 32],
    ["bigint above 2**53", 2n ** 53n + 1n],
    ["negative one", -1],
    ["negative 25", -25],
    ["byte string", Uint8Array.of(0, 127, 255)],
    ["UTF-8 text string", "Party Wallet 🎉"],
    ["nested arrays", [1, ["two", [3]]]],
    ["map", { asset: "XCP", quantity: 42 }],
    ["true", true],
    ["false", false],
    ["null", null],
    ["float64", 12.5],
  ] satisfies Array<[string, CborValue]>)('round trips $0', (unused, value) => {
    void unused;
    expect(decodeCbor(encodeCbor(value))).toEqual(value);
  });

  it("decodes indefinite-length byte strings", () => {
    expect(decodeCbor(hexToBytes("5f42010243030405ff"))).toEqual(Uint8Array.of(1, 2, 3, 4, 5));
  });

  it("decodes indefinite-length text strings", () => {
    expect(decodeCbor(hexToBytes("7f624865636c6c6fff"))).toBe("Hello");
  });

  it("decodes indefinite-length arrays", () => {
    expect(decodeCbor(hexToBytes("9f01820203ff"))).toEqual([1, [2, 3]]);
  });

  it("rejects trailing, truncated, and unsupported data", () => {
    expect(() => decodeCbor(hexToBytes("0000"))).toThrow("trailing CBOR data");
    expect(() => decodeCbor(hexToBytes("8201"))).toThrow("truncated data");
    expect(() => decodeCbor(hexToBytes("c000"))).toThrow("unsupported CBOR value");
  });

  it("decodes __proto__ as an own data property", () => {
    const decoded = decodeCbor(hexToBytes("a1695f5f70726f746f5f5fa1617801"));

    expect(Object.keys(decoded as object)).toEqual(["__proto__"]);
    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
    expect((decoded as Record<string, CborValue>).x).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(decoded, "__proto__")).toMatchObject({
      enumerable: true,
      writable: true,
      configurable: true,
      value: { x: 1 },
    });
  });
});
