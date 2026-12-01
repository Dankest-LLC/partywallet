import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  hexBytes,
  parseUnsignedTransaction,
  psbtFromTransaction,
} from "../../../packages/protocol-dogeparty/src/psbt";

type CreateSendFixture = {
  request: {
    params: {
      custom_inputs: readonly { txid: string }[];
    };
  };
  response: {
    result: {
      tx_hex: string;
    };
  };
};

const fixture = JSON.parse(readFileSync(
  new URL("../../fixtures/dogeparty/create-send.json", import.meta.url),
  "utf8",
)) as CreateSendFixture;
const txHex = fixture.response.result.tx_hex;

describe("Dogeparty PSBT transaction handling", () => {
  it("parses input transaction IDs in display byte order and counts outputs", () => {
    const transaction = parseUnsignedTransaction(txHex);

    expect(transaction.inputTxids).toEqual([
      fixture.request.params.custom_inputs[0].txid,
    ]);
    expect(transaction.outputCount).toBe(2);
  });

  it.each([
    ["odd-length hex", txHex.slice(0, -1), "tx_hex must be non-empty even-length hexadecimal"],
    [
      "a segwit marker",
      `${txHex.slice(0, 8)}00${txHex.slice(10)}`,
      "Dogeparty compose returned an unexpected witness transaction",
    ],
    [
      "zero inputs",
      `${txHex.slice(0, 8)}0000${txHex.slice(12)}`,
      "Dogeparty compose transaction has no inputs",
    ],
    ["a truncated output", txHex.slice(0, 182), "Truncated transaction"],
    ["trailing bytes", `${txHex}00`, "tx_hex has trailing data"],
  ])("rejects %s", (_case, malformed, message) => {
    expect(() => parseUnsignedTransaction(malformed)).toThrow(message);
  });

  it("builds a base64 PSBT containing a previous transaction", () => {
    const transaction = parseUnsignedTransaction(txHex);

    expect(psbtFromTransaction(transaction, [hexBytes(txHex, "previous transaction")]))
      .toMatch(/^cHNidP8/);
  });

  it("requires one previous transaction for every input", () => {
    const transaction = parseUnsignedTransaction(txHex);

    expect(() => psbtFromTransaction(transaction, []))
      .toThrow("Every PSBT input requires a previous transaction");
  });
});
