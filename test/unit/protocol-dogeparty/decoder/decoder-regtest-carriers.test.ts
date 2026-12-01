// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  decodeDogepartyTransaction,
  dogepartyPrefix,
  extractDogepartyData,
} from "../../../../packages/protocol-dogeparty/src/decoder";

interface CarrierFixture {
  source: string;
  network: "regtest";
  prefix: "XX";
  transactions: Array<{
    carrier: "multisig" | "opreturn";
    expectedType: "mpma" | "enhancedSend";
    rawTransaction: string;
  }>;
}

const fixturePath = fileURLToPath(new URL("../../../fixtures/dogeparty/regtest-carriers.json", import.meta.url));
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as CarrierFixture;

describe("Dogeparty regtest carriers", () => {
  it("uses the recorded test-chain prefix without changing mainnet selection", () => {
    expect(fixture.source).toBe("tmp/lane-scratch/actions-proof6/driver-net.log");
    expect(dogepartyPrefix(undefined, "regtest")).toBe("XX");
    expect(dogepartyPrefix(undefined, "testnet")).toBe("XX");
    expect(dogepartyPrefix(undefined, "mainnet")).toBe("DOGEPRTY");
    expect(extractDogepartyData(fixture.transactions[1].rawTransaction, 1, "testnet")).toMatchObject({ prefix: "XX" });
  });

  it.each(fixture.transactions)("decodes a recorded regtest $carrier transaction", ({ carrier, expectedType, rawTransaction }) => {
    expect(extractDogepartyData(rawTransaction, 1, "regtest")).toMatchObject({
      encoding: carrier,
      prefix: fixture.prefix,
    });
    expect(decodeDogepartyTransaction(rawTransaction, { blockIndex: 1, network: fixture.network })).toMatchObject({
      type: expectedType,
      encoding: carrier,
    });
    expect(extractDogepartyData(rawTransaction, 1, "mainnet")).toBeNull();
  });
});
