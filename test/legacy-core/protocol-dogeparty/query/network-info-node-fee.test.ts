import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { feeRatesFromNetworkInfo } from "../../../../packages/core/src/fees/rates.js";
import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";

function fixture(name: string): { response: { result: unknown } } {
  return JSON.parse(
    readFileSync(new URL(`../../../fixtures/dogeparty/${name}.json`, import.meta.url), "utf8"),
  );
}

const runningInfo = fixture("get-running-info").response.result;
const feePerKb = fixture("fee-per-kb").response.result;

const NODE = "https://node.example";
const EXPLORER = "https://explorer.example";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

interface StubOptions {
  readonly feeAnswer?: unknown;
  readonly feeError?: unknown;
  readonly explorerBody?: unknown;
}

function stub(options: StubOptions = {}) {
  const methods: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(EXPLORER)) return jsonResponse(options.explorerBody);
    const body = JSON.parse(String(init?.body)) as { method: string; params: unknown };
    methods.push(body.method);
    if (body.method === "get_running_info") {
      return jsonResponse({ jsonrpc: "2.0", id: "1", result: runningInfo });
    }
    if (body.method === "fee_per_kb") {
      expect(body.params).toEqual({});
      if (options.feeError !== undefined) {
        return jsonResponse({ jsonrpc: "2.0", id: "1", error: options.feeError });
      }
      return jsonResponse({
        jsonrpc: "2.0",
        id: "1",
        result: "feeAnswer" in options ? options.feeAnswer : feePerKb,
      });
    }
    throw new Error(`unexpected method ${body.method}`);
  });
  const client = new DogepartyQueryClient({
    network: "regtest",
    nodeUrls: [NODE],
    explorerUrls: options.explorerBody === undefined ? [] : [EXPLORER],
    fetch,
  });
  return { client, methods };
}

describe("Dogeparty network info fee rate from the node", () => {
  it("adds fee_info in koinu per byte that the fee module accepts", async () => {
    const { client, methods } = stub();

    const info = (await client.getNetworkInfo()) as { fee_info?: unknown };

    expect(info.fee_info).toEqual({ optimal: "1000", low_priority: "1000" });
    expect(methods).toEqual(["get_running_info", "fee_per_kb"]);
    const rates = feeRatesFromNetworkInfo(info);
    expect(rates.low).toBe(rates.medium);
    expect(rates.medium).toBe(rates.high);
    expect(Number(rates.low)).toBe(1000);
  });

  it("rounds a fractional per-byte rate up", async () => {
    const { client } = stub({ feeAnswer: 1_000_001 });

    const info = (await client.getNetworkInfo()) as { fee_info?: unknown };

    expect(info.fee_info).toEqual({ optimal: "1001", low_priority: "1001" });
  });

  it("adds fee_info to an explorer body that carries none", async () => {
    const { client } = stub({
      explorerBody: { network_info: { regtest: { block_height: 1 } } },
    });

    const info = (await client.getNetworkInfo()) as { fee_info?: unknown };

    expect(info.fee_info).toEqual({ optimal: "1000", low_priority: "1000" });
  });

  it.each([
    ["null", null],
    ["zero", 0],
    ["negative", -5],
    ["fractional", 1.5],
    ["text", "1000000"],
    ["unsafe", Number.MAX_SAFE_INTEGER + 1],
  ])("leaves fee_info out when fee_per_kb is %s", async (_label, feeAnswer) => {
    const { client } = stub({ feeAnswer });

    const info = await client.getNetworkInfo();

    expect(info).not.toHaveProperty("fee_info");
  });

  it("resolves without fee_info when fee_per_kb answers a JSON-RPC error", async () => {
    const { client } = stub({ feeError: { code: -32000, message: "cannot estimate" } });

    const info = (await client.getNetworkInfo()) as { block_height: number };

    expect(info).not.toHaveProperty("fee_info");
    expect(info.block_height).toBe(116);
  });

  it("keeps explorer fee_info and sends no fee_per_kb", async () => {
    const feeInfo = { optimal: "7", low_priority: "3" };
    const { client, methods } = stub({
      explorerBody: { network_info: { regtest: { block_height: 1 } }, fee_info: feeInfo },
    });

    const info = (await client.getNetworkInfo()) as { fee_info?: unknown };

    expect(info.fee_info).toEqual(feeInfo);
    expect(methods).toEqual(["get_running_info"]);
  });
});
