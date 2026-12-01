import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { decodeDogepartyTransaction } from "../../../../packages/protocol-dogeparty/src/decoder";

const fixture = JSON.parse(readFileSync(new URL("../../../fixtures/dogeparty/create-burn.json", import.meta.url), "utf8"));
const BURN_HEX: string = fixture.response.result.tx_hex;
const ORDINARY_PAYMENT_HEX = BURN_HEX.replace("69710ed95abc9d89d3e9632b0ddf0fbacb5dbc9a", "11".repeat(20));

describe("Dogeparty testnet burn recognition", () => {
  it("decodes the recorded regtest burn with no context", () => {
    expect(decodeDogepartyTransaction(BURN_HEX)).toMatchObject({ type: "burn", burned: 100000000n });
  });

  it("decodes the recorded regtest burn on testnet", () => {
    expect(decodeDogepartyTransaction(BURN_HEX, { network: "testnet" })).toMatchObject({ type: "burn", burned: 100000000n });
  });

  it("decodes the recorded regtest burn on regtest", () => {
    expect(decodeDogepartyTransaction(BURN_HEX, { network: "regtest" })).toMatchObject({ type: "burn", burned: 100000000n });
  });

  it("leaves a payment to an ordinary address unknown", () => {
    expect(ORDINARY_PAYMENT_HEX).not.toBe(BURN_HEX);
    expect(decodeDogepartyTransaction(ORDINARY_PAYMENT_HEX)).toMatchObject({ type: "unknown" });
    expect(decodeDogepartyTransaction(ORDINARY_PAYMENT_HEX, { network: "testnet" })).toMatchObject({ type: "unknown" });
  });
});
