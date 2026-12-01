import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { decodeCounterpartyTransaction } from "../../../packages/protocol-counterparty/src/decoder";

const fixtures = fileURLToPath(new URL("../../fixtures/counterparty/", import.meta.url));

function rawTransaction(path: string): string {
  const fixture = JSON.parse(readFileSync(`${fixtures}${path}`, "utf8")) as { rawHex?: string; response?: { result: { rawtransaction: string } } };
  return fixture.rawHex ?? fixture.response!.result.rawtransaction;
}

describe("burn decoding across networks", () => {
  const burn = rawTransaction("compose/burn.json");

  it("decodes a testnet4 burn with no network context", () => {
    const action = decodeCounterpartyTransaction(burn);
    expect(action.type).toBe("burn");
    expect(action.type === "burn" && action.burned).toBe(1n);
  });

  it("decodes a testnet4 burn with the testnet4 network", () => {
    const action = decodeCounterpartyTransaction(burn, { network: "testnet4" });
    expect(action.type).toBe("burn");
    expect(action.type === "burn" && action.burned).toBe(1n);
  });

  it("decodes the mainnet burn fixture", () => {
    const action = decodeCounterpartyTransaction(rawTransaction("txs/burn.json"));
    expect(action.type).toBe("burn");
  });

  it("still decodes a send as an enhanced send", () => {
    expect(decodeCounterpartyTransaction(rawTransaction("txs/enhanced-send.json")).type).toBe("enhancedSend");
  });
});
