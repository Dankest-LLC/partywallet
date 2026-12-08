import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi";
const EXPLORERS = ["https://explorer-a.example", "https://explorer-b.example"];
const NODES = ["https://node-a.example", "https://node-b.example"];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("DogepartyQueryClient server health", () => {
  it("cools a failing native source for five minutes", async () => {
    let currentTime = 1_000;
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      if (url.hostname.startsWith("node-")) throw new TypeError("node offline");
      if (currentTime < 301_000) {
        throw new TypeError("native source offline");
      }
      return jsonResponse({
        status: "success",
        data: { confirmed: "2.00000000", unconfirmed: "0.00000000" },
      });
    });
    const client = new DogepartyQueryClient({
      nodeUrls: NODES,
      explorerUrls: EXPLORERS,
      nativeBalanceSources: [
        { id: "sochain", baseUrl: "https://sochain.example/api/v3" },
      ],
      fetch,
      serverHealth: { now: () => currentTime },
    });

    await expect(client.getNativeBalance({ address: ADDRESS })).rejects.toBeInstanceOf(Error);
    currentTime += 299_999;
    await expect(client.getNativeBalance({ address: ADDRESS })).rejects.toBeInstanceOf(Error);
    currentTime += 1;
    await expect(client.getNativeBalance({ address: ADDRESS })).resolves.toMatchObject({
      source: "sochain",
    });

    const nativeCalls = fetch.mock.calls
      .map(([input]) => new URL(String(input)).hostname)
      .filter((host) => host === "sochain.example");
    expect(nativeCalls).toEqual(["sochain.example", "sochain.example"]);
  });

  it("puts a node returning 503 last until its cooldown expires", async () => {
    let currentTime = 1_000;
    let nodeAFailed = false;
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      if (url.hostname.startsWith("explorer-")) {
        return jsonResponse({ network_info: { mainnet: { block_height: 100 } } });
      }
      const body = JSON.parse(String(init?.body)) as { method: string; params: Record<string, unknown> };
      if (url.hostname === "node-a.example" && !nodeAFailed) {
        nodeAFailed = true;
        return jsonResponse({ error: "unavailable" }, 503);
      }
      const txid = "ab".repeat(32);
      const result = body.method === "get_running_info"
        ? { last_block: { block_index: 100 } }
        : body.method === "getrawtransaction_batch"
          ? { [txid]: { vout: [{ n: 0, scriptPubKey: { addresses: [ADDRESS] } }] } }
          : [{ txid, vout: 0 }];
      return jsonResponse({ jsonrpc: "2.0", id: "health", result });
    });
    const client = new DogepartyQueryClient({
      nodeUrls: NODES,
      explorerUrls: EXPLORERS,
      fetch,
      serverHealth: { cooldownMs: 60_000, now: () => currentTime },
    });

    await client.getNetworkInfo();
    await client.getUtxos({ address: ADDRESS });
    currentTime += 60_000;
    await client.getUtxos({ address: ADDRESS });

    const nodeCalls = fetch.mock.calls
      .map(([input, init]) => ({
        host: new URL(String(input)).hostname,
        method: init?.body
          ? (JSON.parse(String(init.body)) as { method: string }).method
          : undefined,
      }))
      .filter(({ host }) => host.startsWith("node-"));
    expect(nodeCalls).toEqual([
      { host: "node-a.example", method: "get_running_info" },
      { host: "node-b.example", method: "get_running_info" },
      { host: "node-b.example", method: "fee_per_kb" },
      { host: "node-b.example", method: "get_unspent_txouts" },
      { host: "node-b.example", method: "getrawtransaction_batch" },
      { host: "node-a.example", method: "get_unspent_txouts" },
      { host: "node-a.example", method: "getrawtransaction_batch" },
    ]);
  });

  it("puts a failing explorer last until its cooldown expires", async () => {
    let currentTime = 1_000;
    let explorerAFailed = false;
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      if (url.hostname === "sochain.example") {
        return jsonResponse({
          status: "success",
          data: { confirmed: "1.00000000", unconfirmed: "0.00000000" },
        });
      }
      if (url.hostname === "explorer-a.example" && !explorerAFailed) {
        explorerAFailed = true;
        throw new TypeError("offline");
      }
      return jsonResponse({ data: [{ asset: "XDP", source: url.hostname }] });
    });
    const client = new DogepartyQueryClient({
      nodeUrls: NODES,
      explorerUrls: EXPLORERS,
      nativeBalanceSources: [
        { id: "sochain", baseUrl: "https://sochain.example/api/v3" },
      ],
      fetch,
      serverHealth: { cooldownMs: 60_000, now: () => currentTime },
    });

    await client.getBalances({ address: ADDRESS });
    await client.getBalances({ address: ADDRESS });
    currentTime += 60_000;
    await client.getBalances({ address: ADDRESS });

    const explorerCalls = fetch.mock.calls
      .map(([input]) => new URL(String(input)).hostname)
      .filter((host) => host.startsWith("explorer-"));
    expect(explorerCalls).toEqual([
      "explorer-a.example",
      "explorer-b.example",
      "explorer-b.example",
      "explorer-a.example",
    ]);
  });

  it("cools a missing explorer for a configured five minutes", async () => {
    let currentTime = 1_000;
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      if (url.hostname === "explorer-a.example") {
        return jsonResponse({ error: "missing" }, 404);
      }
      return jsonResponse({ asset: "XDP" });
    });
    const client = new DogepartyQueryClient({
      nodeUrls: NODES,
      explorerUrls: EXPLORERS,
      fetch,
      serverHealth: { cooldownMs: 300_000, now: () => currentTime },
    });

    await client.getAssetInfo({ asset: "XDP" });
    currentTime += 299_999;
    await client.getAssetInfo({ asset: "XDP" });
    currentTime += 1;
    await client.getAssetInfo({ asset: "XDP" });

    expect(fetch.mock.calls.map(([input]) => new URL(String(input)).hostname)).toEqual([
      "explorer-a.example",
      "explorer-b.example",
      "explorer-b.example",
      "explorer-a.example",
      "explorer-b.example",
    ]);
  });
});
