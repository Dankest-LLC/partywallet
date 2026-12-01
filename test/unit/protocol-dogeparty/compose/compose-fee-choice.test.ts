import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { DogepartyComposeClient } from "../../../../packages/protocol-dogeparty/src/compose";
import type { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";

const fixtureDirectory = new URL("../../../fixtures/dogeparty/", import.meta.url);

function fixtureResult(name: string): unknown {
  const fixture = JSON.parse(readFileSync(new URL(`${name}.json`, fixtureDirectory), "utf8")) as {
    response: { result: unknown };
  };
  return fixture.response.result;
}

const createResult = fixtureResult("create-send") as { doge_fee: number };
const previousTransaction = (fixtureResult("getrawtransaction-order") as { hex: string }).hex;

const sendParams = {
  source: "nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi",
  destination: "neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ",
  asset: "XDP",
  quantity: 100000000,
};

function recordingRpc(): {
  rpc: DogepartyRpcClient;
  createParams: () => Record<string, unknown>;
} {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const rpc = {
    call: vi.fn(async (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params });
      return method === "getrawtransaction" ? { hex: previousTransaction } : createResult;
    }),
  } as unknown as DogepartyRpcClient;
  return {
    rpc,
    createParams: () => calls.find(({ method }) => method === "create_send")!.params,
  };
}

describe("DogepartyComposeClient fee choice", () => {
  it("sends the exact fee as fee", async () => {
    const { rpc, createParams } = recordingRpc();
    const result = await new DogepartyComposeClient({ rpc }).send({
      ...sendParams,
      exact_fee: 2500000n,
    });

    expect(createParams()).toMatchObject({ fee: 2500000 });
    expect(createParams()).not.toHaveProperty("fee_per_kb");
    expect(createParams()).not.toHaveProperty("exact_fee");
    expect(result.feeQuote).toEqual({ amount: 2500000, unit: "koinu", source: "exact_fee" });
  });

  it("sends a rate above the floor as fee_per_kb with no flat fee", async () => {
    const { rpc, createParams } = recordingRpc();
    const result = await new DogepartyComposeClient({ rpc }).send({
      ...sendParams,
      sat_per_vbyte: "2000",
    });

    expect(createParams()).toMatchObject({ fee_per_kb: 2000000 });
    expect(createParams()).not.toHaveProperty("fee");
    expect(createParams()).not.toHaveProperty("sat_per_vbyte");
    expect(result.feeQuote).toEqual({
      amount: createResult.doge_fee,
      unit: "koinu",
      source: "sat_per_vbyte",
    });
  });

  it("raises a rate below the floor to the default fee_per_kb", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).send({ ...sendParams, sat_per_vbyte: "10" });

    expect(createParams()).toMatchObject({ fee_per_kb: 1000000 });
    expect(createParams()).not.toHaveProperty("fee");
  });

  it("rounds a fractional rate up to a whole koinu per kilobyte", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).send({
      ...sendParams,
      sat_per_vbyte: 1500.0004,
    });

    expect(createParams()).toMatchObject({ fee_per_kb: 1500001 });
  });

  it("rejects a malformed rate", async () => {
    const { rpc } = recordingRpc();
    await expect(
      new DogepartyComposeClient({ rpc }).send({ ...sendParams, sat_per_vbyte: "fast" }),
    ).rejects.toThrow(TypeError);
  });

  it("sends the flat fee when no fee key is given", async () => {
    const { rpc, createParams } = recordingRpc();
    const result = await new DogepartyComposeClient({ rpc }).send(sendParams);

    expect(createParams()).toMatchObject({ fee: 1000000 });
    expect(createParams()).not.toHaveProperty("fee_per_kb");
    expect(result.feeQuote.amount).toBe(1000000);
  });

  it("keeps an explicit fee param over the host choice", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).send({
      ...sendParams,
      fee: 3000000,
      exact_fee: 2500000n,
      sat_per_vbyte: "2000",
    });

    expect(createParams()).toMatchObject({ fee: 3000000 });
    expect(createParams()).not.toHaveProperty("fee_per_kb");
  });

  it("keeps the client fee option over the host choice", async () => {
    const { rpc, createParams } = recordingRpc();
    const result = await new DogepartyComposeClient({ rpc, fee: 4000000, feeSource: "operator" }).send({
      ...sendParams,
      sat_per_vbyte: "2000",
    });

    expect(createParams()).toMatchObject({ fee: 4000000 });
    expect(createParams()).not.toHaveProperty("fee_per_kb");
    expect(result.feeQuote).toEqual({ amount: 4000000, unit: "koinu", source: "operator" });
  });
});
