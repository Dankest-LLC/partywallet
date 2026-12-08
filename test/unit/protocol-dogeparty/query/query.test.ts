import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  DogepartyQueryError,
} from "../../../../packages/protocol-dogeparty/src/query";

type ReplayExchange = {
  method: string;
  path?: string;
  rpcMethod?: string;
  response?: unknown;
  responseBase64?: string;
};

type ReplayFixture = {
  address: string;
  asset: string;
  issuer: string;
  exchanges: ReplayExchange[];
};

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../fixtures/dogeparty/query/replay.json", import.meta.url),
    "utf8",
  ),
) as ReplayFixture;

const EXPLORERS = ["https://explorer-a.example", "https://explorer-b.example"];
const NODES = ["https://node-a.example/rpc/", "https://node-b.example/rpc/"];
const NATIVE_SOURCES = [
  { id: "sochain" as const, baseUrl: "https://sochain.example/api/v3" },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function replayFetch() {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const method = init?.method ?? "GET";
    if (url.hostname === "explorer-a.example" || url.hostname === "node-a.example") {
      return jsonResponse({ error: "fixture primary unavailable" }, 503);
    }
    if (url.hostname === "blockbook.example") {
      throw new TypeError("fixture connection failure");
    }
    let exchange: ReplayExchange | undefined;
    if (method === "POST") {
      const body = JSON.parse(String(init?.body)) as { method: string };
      exchange = fixture.exchanges.find(
        (candidate) => candidate.method === method && candidate.rpcMethod === body.method,
      );
    } else {
      exchange = fixture.exchanges.find(
        (candidate) => candidate.method === method && candidate.path === url.pathname,
      );
    }
    if (!exchange) return jsonResponse({ error: `no replay for ${method} ${url.pathname}` }, 404);
    if (exchange.responseBase64) {
      return new Response(Buffer.from(exchange.responseBase64, "base64"), { status: 200 });
    }
    return jsonResponse(exchange.response);
  });
}

function client(fetch = replayFetch()) {
  return {
    client: new DogepartyQueryClient({
      nodeUrls: NODES,
      explorerUrls: EXPLORERS,
      nativeBalanceSources: NATIVE_SOURCES,
      fetch,
    }),
    fetch,
  };
}

describe("DogepartyQueryClient replay", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("combines CIP25 balances with DogeWallet native balance failover", async () => {
    const replay = replayFetch();
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const body = init?.body
        ? (JSON.parse(String(init.body)) as { method?: string })
        : undefined;
      if (body?.method === "get_unspent_txouts") {
        return jsonResponse({ error: "fixture node balance unavailable" }, 503);
      }
      return replay(input, init);
    });
    const harness = client(fetch);

    const result = await harness.client.getBalances({ address: fixture.address });

    expect(result.native).toEqual({
      asset: "DOGE",
      asset_longname: "",
      confirmedKoinu: "1250000000",
      quantity: "12.75000000",
      quantityKoinu: "1275000000",
      source: "sochain",
      unconfirmedKoinu: "25000000",
    });
    expect(result.data).toEqual([
      result.native,
      expect.objectContaining({ asset: "XDP", quantity: "2.50000000" }),
      expect.objectContaining({ asset: "PWFIXTURE", quantity: "12.00000000" }),
    ]);
    const requestUrls = harness.fetch.mock.calls.map(([url]) => String(url));
    expect(requestUrls).toEqual(
      expect.arrayContaining([
        `${EXPLORERS[0]}/api/balances/${fixture.address}`,
        `${EXPLORERS[1]}/api/balances/${fixture.address}`,
        NODES[0],
        NODES[1],
        `https://sochain.example/api/v3/balance/DOGE/${fixture.address}`,
      ]),
    );
    expect(requestUrls.join(" ")).not.toMatch(/blockbook|trezor/);
  });

  it("replays confirmed and mempool history through explorer failover", async () => {
    const harness = client();

    const result = await harness.client.getHistory({ address: fixture.address });

    expect(result.data).toEqual([
      expect.objectContaining({ tx_hash: "mempool-fixture" }),
      expect.objectContaining({ tx_hash: "confirmed-fixture" }),
    ]);
    expect(result.confirmed).toEqual({
      data: [expect.objectContaining({ tx_hash: "confirmed-fixture" })],
    });
    expect(result.mempool).toEqual({
      data: [expect.objectContaining({ tx_hash: "mempool-fixture" })],
    });
  });

  it("replays CIP25 asset metadata and icon bytes", async () => {
    const harness = client();

    await expect(harness.client.getAssetInfo({ asset: fixture.asset })).resolves.toEqual({
      asset: fixture.asset,
      asset_longname: "PWFIXTURE.TEST",
      description: "PartyWallet Dogeparty fixture",
      divisible: true,
      icon: "PWFIXTURE",
      issuer: fixture.issuer,
      iconUrl: `${EXPLORERS[0]}/icon/${fixture.asset}.png`,
    });
    const icon = await harness.client.getAssetIcon({ asset: fixture.asset });
    expect(Array.from(icon.data)).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(harness.fetch).toHaveBeenCalledWith(
      `${EXPLORERS[1]}/icon/${fixture.asset}.png`,
      { signal: expect.any(AbortSignal) },
    );
  });

  it("keeps explorer DOGE and XDP prices but replaces its stale tip with the node tip", async () => {
    const harness = client();

    const result = (await harness.client.getNetworkInfo()) as {
      block_height: number;
      tipHeight: number;
      network_info: { mainnet: { block_height: number } };
      currency_info: Array<{ id: string; price_usd: string }>;
    };

    expect(result.tipHeight).toBe(6_386_712);
    expect(result.block_height).toBe(6_386_712);
    expect(result.network_info.mainnet.block_height).toBe(6_386_712);
    expect(result.currency_info).toEqual([
      expect.objectContaining({ id: "DOGE", price_usd: "0.12500000" }),
      expect.objectContaining({ id: "XDP", price_usd: "1.25000000" }),
    ]);
    const explorerNetworkCalls = harness.fetch.mock.calls.filter(([url]) =>
      String(url).includes("/api/network"),
    );
    expect(explorerNetworkCalls).toHaveLength(2);
    const rpcBodies = harness.fetch.mock.calls
      .map(([, init]) => init?.body)
      .filter(Boolean)
      .map((body) => JSON.parse(String(body)) as { method: string });
    expect(rpcBodies).toEqual([
      expect.objectContaining({ method: "get_running_info" }),
      expect.objectContaining({ method: "get_running_info" }),
      expect.objectContaining({ method: "fee_per_kb" }),
      expect.objectContaining({ method: "fee_per_kb" }),
    ]);
  });

  it("reads UTXOs, dispensers, and orders from node RPC with exact filters", async () => {
    const harness = client();

    await expect(harness.client.getUtxos({ address: fixture.address })).resolves.toEqual([
      expect.objectContaining({ txid: "11".repeat(32), value: 1_275_000_000 }),
    ]);
    await expect(harness.client.getDispensers({ address: fixture.address })).resolves.toEqual([
      expect.objectContaining({ asset: fixture.asset, status: 0 }),
    ]);
    await expect(harness.client.getOrders({ address: fixture.address })).resolves.toEqual([
      expect.objectContaining({ give_asset: "XDP", status: "open" }),
    ]);

    const bodies = harness.fetch.mock.calls
      .map(([, init]) => init?.body)
      .filter(Boolean)
      .map((body) => JSON.parse(String(body)) as { method: string; params: unknown });
    expect(bodies.filter(({ method }) => method === "get_unspent_txouts")).toEqual([
      {
        jsonrpc: "2.0",
        id: expect.any(String),
        method: "get_unspent_txouts",
        params: { address: fixture.address, unconfirmed: true },
      },
      {
        jsonrpc: "2.0",
        id: expect.any(String),
        method: "get_unspent_txouts",
        params: { address: fixture.address, unconfirmed: true },
      },
    ]);
    expect(bodies.find(({ method }) => method === "get_dispensers")?.params).toEqual({
      filters: { field: "source", op: "==", value: fixture.address },
      limit: 1000,
      offset: 0,
    });
    expect(bodies.find(({ method }) => method === "get_orders")?.params).toEqual({
      filters: { field: "source", op: "==", value: fixture.address },
      limit: 1000,
      offset: 0,
    });
  });

  it("does not fail over bad-request HTTP errors or JSON-RPC errors", async () => {
    const httpFetch = vi.fn(async () => jsonResponse({ error: "bad request" }, 400));
    const httpClient = client(httpFetch).client;

    await expect(httpClient.getAssetInfo({ asset: fixture.asset })).rejects.toThrow(
      "returned HTTP 400",
    );
    expect(httpFetch).toHaveBeenCalledTimes(1);

    const rpcFetch = vi.fn(async () =>
      jsonResponse({ jsonrpc: "2.0", id: "fixture", error: { code: -32602 } }),
    );
    const rpcClient = client(rpcFetch).client;
    await expect(rpcClient.getUtxos({ address: fixture.address })).rejects.toThrow(
      "JSON-RPC error",
    );
    expect(rpcFetch).toHaveBeenCalledTimes(1);
  });

  it("reports every native balance attempt once and cools failed sources", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("offline");
    });
    const harness = client(fetch);

    const error = await harness.client
      .getNativeBalance({ address: fixture.address })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DogepartyQueryError);
    expect(error.attempts).toHaveLength(2);
    expect(new Set(error.attempts).size).toBe(2);
    expect(error.attempts[0]).toMatch(/^dogeparty-node:/);
    expect(error.attempts[1]).toMatch(/^https:\/\/sochain\.example\/api\/v3\/balance\/DOGE\//);
    const secondError = await harness.client
      .getNativeBalance({ address: fixture.address })
      .catch((caught: unknown) => caught);
    expect(secondError).toBeInstanceOf(DogepartyQueryError);
    expect(secondError.attempts).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(
      fetch.mock.calls.filter(([input]) => new URL(String(input)).hostname === "sochain.example"),
    ).toHaveLength(1);
  });
});
