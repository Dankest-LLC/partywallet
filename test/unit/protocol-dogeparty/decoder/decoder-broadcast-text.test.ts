import { describe, expect, it } from "vitest";

import { decodeDogepartyData } from "../../../../packages/protocol-dogeparty/src/decoder";

const TEXT = "PartyWallet fixture";

function join(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function broadcast(textField: Uint8Array): Uint8Array {
  const header = new Uint8Array(16);
  const view = new DataView(header.buffer);
  view.setUint32(0, 1_700_000_000, false);
  view.setFloat64(4, 1.25, false);
  view.setUint32(12, 0, false);
  return join(Uint8Array.of(30), header, textField);
}

const textBytes = new TextEncoder().encode(TEXT);

describe("Dogeparty broadcast text", () => {
  it("drops the compact-size length byte in the current format", () => {
    const action = decodeDogepartyData(broadcast(join(Uint8Array.of(textBytes.length), textBytes)));
    expect(action).toMatchObject({ type: "broadcast", text: TEXT, timestamp: 1_700_000_000, value: 1.25, feeFraction: 0 });
  });

  it("reads the multi-byte compact-size forms", () => {
    const long = "x".repeat(300);
    const encoded = new TextEncoder().encode(long);
    const action = decodeDogepartyData(broadcast(join(Uint8Array.of(0xfd, 300 & 0xff, 300 >> 8), encoded)));
    expect(action).toMatchObject({ type: "broadcast", text: long });
  });

  it("reads a pascal string before the compact-size height", () => {
    const action = decodeDogepartyData(broadcast(join(Uint8Array.of(textBytes.length), textBytes)), { blockIndex: 400_000 });
    expect(action).toMatchObject({ type: "broadcast", text: TEXT });
  });

  it("switches format at the network height", () => {
    const field = join(Uint8Array.of(textBytes.length), textBytes);
    expect(decodeDogepartyData(broadcast(field), { blockIndex: 423_887 })).toMatchObject({ text: TEXT });
    expect(decodeDogepartyData(broadcast(field), { blockIndex: 423_888 })).toMatchObject({ text: TEXT });
    const pascalOnly = join(Uint8Array.of(3), new TextEncoder().encode("abcdef"));
    expect(decodeDogepartyData(broadcast(pascalOnly), { blockIndex: 423_887 })).toMatchObject({ text: "abc" });
    expect(decodeDogepartyData(broadcast(pascalOnly), { blockIndex: 861_986, network: "testnet" })).toMatchObject({ text: "abc" });
  });

  it("keeps an empty text empty", () => {
    expect(decodeDogepartyData(broadcast(new Uint8Array()))).toMatchObject({ type: "broadcast", text: "" });
  });

  it("rejects a declared length that runs past the payload", () => {
    const field = join(Uint8Array.of(40), textBytes);
    expect(decodeDogepartyData(broadcast(field))).toMatchObject({ type: "unknown", messageId: 30, reason: "invalid message length" });
    expect(decodeDogepartyData(broadcast(field), { blockIndex: 400_000 })).toMatchObject({ type: "unknown", messageId: 30, reason: "invalid message length" });
  });
});
