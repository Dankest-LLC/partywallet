import { describe, expect, it } from "vitest";

import { decodeCounterpartyData } from "../../../packages/protocol-counterparty/src/decoder";

function utxoMessage(messageId: 100 | 101, fields: string): Uint8Array {
  return Uint8Array.from([messageId, ...new TextEncoder().encode(fields)]);
}

describe("Counterparty UTXO message fields", () => {
  it("decodes canonical movetoutxo quantities", () => {
    expect(decodeCounterpartyData(utxoMessage(100, "source:0|destination:1|XCP|123"))).toMatchObject({
      type: "movetoutxo",
      source: "source:0",
      destination: "destination:1",
      asset: "XCP",
      quantity: 123n,
    });
    expect(decodeCounterpartyData(utxoMessage(100, "source:0||XCP|0"))).toMatchObject({
      type: "movetoutxo",
      destination: null,
      quantity: 0n,
    });
  });

  it("decodes canonical attach quantities and destination vouts", () => {
    expect(decodeCounterpartyData(utxoMessage(101, "XCP|456|7"))).toMatchObject({
      type: "attach",
      asset: "XCP",
      quantity: 456n,
      destinationVout: 7,
    });
    expect(decodeCounterpartyData(utxoMessage(101, "XCP|0|0"))).toMatchObject({
      type: "attach",
      quantity: 0n,
      destinationVout: 0,
    });
  });

  it.each(["-5", "0x10", " 12", "012", "abc"])(
    "rejects non-canonical movetoutxo quantity %j",
    (quantity) => {
      expect(decodeCounterpartyData(utxoMessage(100, `source:0|destination:1|XCP|${quantity}`))).toMatchObject({
        type: "unknown",
        messageId: 100,
        reason: "invalid movetoutxo quantity",
      });
    },
  );

  it.each(["-5", "0x10", " 12", "012", "abc"])("rejects non-canonical attach quantity %j", (quantity) => {
    expect(decodeCounterpartyData(utxoMessage(101, `XCP|${quantity}|2`))).toMatchObject({
      type: "unknown",
      messageId: 101,
      reason: "invalid attach quantity",
    });
  });

  it.each(["1e3", "-1", "9007199254740993"])("rejects invalid attach destination vout %j", (destinationVout) => {
    expect(decodeCounterpartyData(utxoMessage(101, `XCP|12|${destinationVout}`))).toMatchObject({
      type: "unknown",
      messageId: 101,
      reason: "invalid attach destination vout",
    });
  });
});
