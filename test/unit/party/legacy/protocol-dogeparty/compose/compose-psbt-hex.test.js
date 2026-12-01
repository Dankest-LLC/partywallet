// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { describe, expect, it, vi } from "vitest";

import { DogepartyComposeClient } from "../../../../../../packages/protocol-dogeparty/src/compose";
import {
  hexBytes,
  parseUnsignedTransaction,
} from "../../../../../../packages/protocol-dogeparty/src/psbt";

const require = createRequire(import.meta.url);
const bitcoin = require("bitcoinjs-lib");

function fixtureResult(name) {
  return JSON.parse(
    readFileSync(`test/fixtures/dogeparty/${name}.json`, "utf8"),
  ).response.result;
}

const issuance = fixtureResult("create-issuance");
const previousHex = fixtureResult("getrawtransaction-issuance").hex;
const previousTxid = bitcoin.Transaction.fromHex(previousHex).getId();
const wireHash = previousTxid.match(/../g).reverse().join("");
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
    const call = vi.fn(async (method) => {
      if (method === "create_issuance") return { ...issuance, tx_hex: txHex };
      if (method === "getrawtransaction") return { hex: previousHex };
      throw new Error(`unexpected ${method}`);
    });
    const client = new DogepartyComposeClient({ rpc: { call } });

    const result = await client.issuance({ source: "source-address", asset: "PARTYTEST", quantity: 1 });

    expect(result.psbt).toMatch(/^(?:[0-9a-f]{2})+$/);
    expect(result.psbt.startsWith("70736274ff")).toBe(true);
    const parsed = bitcoin.Psbt.fromHex(result.psbt);
    expect(parsed.data.globalMap.unsignedTx.toBuffer().toString("hex"))
      .toBe(Buffer.from(parseUnsignedTransaction(txHex).unsigned).toString("hex"));
  });
});
