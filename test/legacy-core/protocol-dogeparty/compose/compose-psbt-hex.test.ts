import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { parsePsbt } from "../../../../packages/core/src/psbt/index.js";
import {
  parseTransaction,
  transactionId,
} from "../../../../packages/core/src/psbt/transaction.js";
import { DogepartyComposeClient } from "../../../../packages/protocol-dogeparty/src/compose";
import { hexBytes } from "../../../../packages/protocol-dogeparty/src/psbt";
import type { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";

function fixtureResult<Result>(name: string): Result {
  const url = new URL(`../../../fixtures/dogeparty/${name}.json`, import.meta.url);
  return (JSON.parse(readFileSync(url, "utf8")) as { response: { result: Result } }).response.result;
}

const issuance = fixtureResult<Record<string, unknown> & { tx_hex: string }>("create-issuance");
const previousHex = fixtureResult<{ hex: string }>("getrawtransaction-issuance").hex;
const previousTxid = transactionId(parseTransaction(hexBytes(previousHex, "previous")));
const wireHash = previousTxid.match(/../g)!.reverse().join("");
const inputStart = 10;
const scriptLengthOffset = inputStart + 64 + 8;
const scriptLength = Number.parseInt(issuance.tx_hex.slice(scriptLengthOffset, scriptLengthOffset + 2), 16);
const txHex = [
  issuance.tx_hex.slice(0, inputStart),
  wireHash,
  "00000000",
  "00",
  issuance.tx_hex.slice(scriptLengthOffset + 2 + scriptLength * 2),
].join("");

describe("DogepartyComposeClient hex PSBT", () => {
  it("returns a hex PSBT the signer parser accepts", async () => {
    const call = vi.fn(async (method: string) => {
      if (method === "create_issuance") return { ...issuance, tx_hex: txHex };
      if (method === "getrawtransaction") return { hex: previousHex };
      throw new Error(`unexpected ${method}`);
    });
    const client = new DogepartyComposeClient({ rpc: { call } as unknown as DogepartyRpcClient });

    const result = await client.issuance({ source: "source-address", asset: "PARTYTEST", quantity: 1 });

    expect(result.psbt).toMatch(/^(?:[0-9a-f]{2})+$/);
    expect(result.psbt.startsWith("70736274ff")).toBe(true);
    expect(parsePsbt(result.psbt).unsignedTxHex).toBe(txHex);
  });
});
