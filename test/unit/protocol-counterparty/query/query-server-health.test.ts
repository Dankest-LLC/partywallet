import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  QueryHttpError,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const nodeA = "https://node-a.test";
const nodeB = "https://node-b.test";
const explorerA = "https://explorer-a.test";
const explorerB = "https://explorer-b.test";
const cooldownMs = 500;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function makeClient(fetch: QueryFetch, now: () => number) {
  return new CounterpartyQueryClient({
    servers: [nodeA, nodeB],
    explorers: [explorerA, explorerB],
    fetch,
    serverHealth: { cooldownMs, now },
  });
}

describe("CounterpartyQueryClient server health", () => {
  it("asks the healthy node first after a 5xx response", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (url.startsWith(nodeA) && url.includes("/balances")) return json({ error: "unavailable" }, 503);
      return json({ source: new URL(url).host });
    });
    const client = makeClient(fetch, () => 1_000);

    await client.getBalances({ address: "bc1qwallet" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${nodeA}/v2/addresses/bc1qwallet/balances`,
      `${nodeB}/v2/addresses/bc1qwallet/balances`,
    ]);
    fetch.mockClear();
    await client.getUtxos({ address: "bc1qwallet" });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${nodeB}/v2/bitcoin/addresses/bc1qwallet/utxos`,
    ]);
  });

  it("asks the healthy explorer first after a network error", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (url.startsWith(explorerA) && url.includes("/api/asset/")) {
        throw new TypeError("network unavailable");
      }
      return json({ source: new URL(url).host });
    });
    const client = makeClient(fetch, () => 1_000);

    await client.getAssetInfo("RAREPEPE");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${explorerA}/api/asset/RAREPEPE`,
      `${explorerB}/api/asset/RAREPEPE`,
    ]);
    fetch.mockClear();
    await client.getNetworkInfo();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${explorerB}/api/network`,
    ]);
  });

  it("does not demote a node that answers with a 404", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (url.startsWith(nodeA) && url.includes("/balances")) return json({ error: "missing" }, 404);
      return json({ source: new URL(url).host });
    });
    const client = makeClient(fetch, () => 1_000);

    await expect(client.getBalances({ address: "bc1qwallet" })).rejects.toBeInstanceOf(QueryHttpError);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${nodeA}/v2/addresses/bc1qwallet/balances`,
    ]);
    fetch.mockClear();
    await client.getUtxos({ address: "bc1qwallet" });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${nodeA}/v2/bitcoin/addresses/bc1qwallet/utxos`,
    ]);
  });

  it("restores node and explorer configured order after the cooldown", async () => {
    let currentTime = 1_000;
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (currentTime === 1_000 && url.startsWith(nodeA) && url.includes("/balances")) {
        return json({ error: "unavailable" }, 503);
      }
      if (currentTime === 1_000 && url.startsWith(explorerA) && url.includes("/api/asset/")) {
        throw new TypeError("network unavailable");
      }
      return json({ source: new URL(url).host });
    });
    const client = makeClient(fetch, () => currentTime);

    await client.getBalances({ address: "bc1qwallet" });
    await client.getAssetInfo("RAREPEPE");
    currentTime += cooldownMs;
    fetch.mockClear();

    await client.getUtxos({ address: "bc1qwallet" });
    await client.getNetworkInfo();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${nodeA}/v2/bitcoin/addresses/bc1qwallet/utxos`,
      `${explorerA}/api/network`,
    ]);
  });
});
