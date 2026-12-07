import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { legacyJsonToCip25 } from "../../../../packages/protocol-counterparty/src/cip25";
import {
  CounterpartyQueryClient,
  QueryHttpError,
} from "../../../../packages/protocol-counterparty/src/query";

const fixtureRoot = new URL("../../../fixtures/counterparty/query/", import.meta.url);

function fixture(name: string): string {
  return readFileSync(new URL(name, fixtureRoot), "utf8");
}

function jsonFixture(name: string, status = 200): Response {
  return new Response(fixture(name), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function replay(urlValue: string): Response {
  const url = new URL(urlValue);
  const { pathname, searchParams } = url;
  if (pathname === "/v2/addresses/bc1qwallet1/balances/XCP") return jsonFixture("balances.json");
  if (pathname === "/v2/bitcoin/addresses/utxos") return jsonFixture("utxos.json");
  if (pathname === "/v2/addresses/events") {
    return jsonFixture(searchParams.get("cursor") === "90" ? "history-page-2.json" : "history-page-1.json");
  }
  if (pathname === "/v2/addresses/bc1qwallet1/orders") return jsonFixture("orders.json");
  if (pathname === "/v2/order_matches") return jsonFixture("matches.json");
  if (pathname === "/v2/addresses/bc1qwallet1/dispensers") return jsonFixture("dispensers-address.json");
  if (pathname === "/v2/assets/RAREPEPE/dispensers") return jsonFixture("dispensers-asset.json");
  if (pathname === "/api/asset/RAREPEPE") return jsonFixture("asset-info.json");
  if (pathname === "/icon/RAREPEPE.png") {
    return new Response(fixture("icon.png"), { headers: { "content-type": "image/png" } });
  }
  if (pathname === "/api/asset/xcp/RAREPEPE") return jsonFixture("reputation.json");
  if (pathname === "/api/network") return jsonFixture("network.json");
  if (pathname === "/v2/addresses/mempool") return jsonFixture("mempool.json");
  return new Response(JSON.stringify({ error: `No fixture for ${urlValue}` }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });
}

function makeClient(fetch = vi.fn(async (url: string) => replay(url))) {
  return {
    client: new CounterpartyQueryClient({
      servers: ["https://primary.core.test", "https://backup.core.test"],
      explorers: ["https://primary.explorer.test", "https://backup.explorer.test"],
      reputationUrl: "https://reputation.test",
      fetch,
    }),
    fetch,
  };
}

describe("CounterpartyQueryClient", () => {
  it("queries an asset balance through the address route", async () => {
    const { client, fetch } = makeClient();

    await expect(client.getBalances({ address: "bc1qwallet1", asset: "XCP", limit: 20 })).resolves.toEqual(
      JSON.parse(fixture("balances.json")),
    );
    expect(fetch).toHaveBeenCalledWith(
      "https://primary.core.test/v2/addresses/bc1qwallet1/balances/XCP?limit=20",
      { cache: "no-store", headers: { accept: "application/json" } },
    );
  });

  it("bypasses browser caches only for reads that change when a block lands", async () => {
    const txid = "a".repeat(64);
    const fetch = vi.fn(async (urlValue: string) => {
      const url = new URL(urlValue);
      if (url.pathname.startsWith("/v2/bitcoin/transactions/")) {
        return Response.json({ result: { confirmations: 1 } });
      }
      return Response.json({ result: [] });
    });
    const { client } = makeClient(fetch);

    await client.getTransaction({ txid });
    await client.getTransactionStatus({ txid });
    await client.getDispensers({ address: "bc1qwallet1" });
    await client.getDispenser({ hash: txid });
    await client.getBalances({ address: "bc1qwallet1" });
    await client.getBalances({ addresses: ["bc1qwallet1", "bc1qwallet2"] });
    await client.getUtxos({ address: "bc1qwallet1", unconfirmed: true });
    await client.getAssetInfo("RAREPEPE");

    const calls = fetch.mock.calls.map(([url, init]) => ({ url: new URL(url), init }));
    const mutablePaths = [
      `/v2/transactions/${txid}`,
      `/v2/bitcoin/transactions/${txid}`,
      "/v2/addresses/bc1qwallet1/dispensers",
      `/v2/dispensers/${txid}`,
      "/v2/addresses/bc1qwallet1/balances",
      "/v2/addresses/balances",
      "/v2/bitcoin/addresses/bc1qwallet1/utxos",
    ];
    for (const path of mutablePaths) {
      const call = calls.find(({ url }) => url.pathname === path);
      expect(call, path).toBeDefined();
      expect(call?.init, path).toMatchObject({ cache: "no-store" });
    }
    const assetInfo = calls.find(({ url }) => url.pathname === "/api/asset/RAREPEPE");
    expect(assetInfo).toBeDefined();
    expect(assetInfo?.init).not.toHaveProperty("cache");
  });

  it("queries UTXOs for all wallet addresses", async () => {
    const { client, fetch } = makeClient();

    await expect(client.getUtxos({ addresses: ["bc1qwallet1", "bc1qwallet2"], unconfirmed: true })).resolves.toEqual(
      JSON.parse(fixture("utxos.json")),
    );
    const called = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(called.pathname).toBe("/v2/bitcoin/addresses/utxos");
    expect(called.searchParams.get("addresses")).toBe("bc1qwallet1,bc1qwallet2");
    expect(called.searchParams.get("unconfirmed")).toBe("true");
  });

  it("preserves cursors while paging address events for history", async () => {
    const { client, fetch } = makeClient();

    const first = await client.getHistory({ addresses: ["bc1qwallet1", "bc1qwallet2"], limit: 1 });
    const second = await client.getHistoryPage({ addresses: ["bc1qwallet1", "bc1qwallet2"], limit: 1, cursor: 90 });

    expect(first).toEqual(JSON.parse(fixture("history-page-1.json")));
    expect(second).toEqual(JSON.parse(fixture("history-page-2.json")));
    expect(new URL(String(fetch.mock.calls[1]?.[0])).searchParams.get("cursor")).toBe("90");
  });

  it("queries address orders and order matches", async () => {
    const { client } = makeClient();

    await expect(client.getOrders({ address: "bc1qwallet1", status: "open" })).resolves.toEqual(
      JSON.parse(fixture("orders.json")),
    );
    await expect(client.getMatches({ status: "pending" })).resolves.toEqual(
      JSON.parse(fixture("matches.json")),
    );
  });

  it("queries dispensers independently by address and asset", async () => {
    const { client } = makeClient();

    await expect(client.getDispensersByAddress("bc1qwallet1", { status: "open" })).resolves.toEqual(
      JSON.parse(fixture("dispensers-address.json")),
    );
    await expect(client.getDispensersByAsset("RAREPEPE", { status: "open" })).resolves.toEqual(
      JSON.parse(fixture("dispensers-asset.json")),
    );
  });

  it("converts explorer asset metadata to CIP-25 without dropping market fields", async () => {
    const { client } = makeClient();

    const info = await client.getAssetInfo("RAREPEPE") as Record<string, unknown>;

    expect(info.supply).toBe("1");
    expect(info.description).toBe("Collectible frog https://cdn.example.test/demo.mp4 https://cdn.example.test/theme.mp3");
    expect(info.image).toBe("https://ipfsc.crystalsuite.com/bafyicon/icon.png");
    expect(info.images).toEqual([
      { type: "hires", data: "https://ipfsc.crystalsuite.com/bafyhires/art.png" },
      { type: "icon", data: "https://ipfsc.crystalsuite.com/bafyicon/icon.png" },
      { type: "large", name: undefined, data: "https://arweave.net/large-image" },
    ]);
    expect(info.audio).toEqual([
      { type: "ogg", data: "https://arweave.net/audio-file" },
      { type: "mp3", data: "https://cdn.example.test/theme.mp3" },
    ]);
    expect(info.video).toEqual([
      { type: "mp4", data: "https://ipfsc.crystalsuite.com/bafyvideo/clip.mp4" },
      { type: "mp4", data: "https://cdn.example.test/demo.mp4" },
    ]);
    expect(info.files).toEqual([{ type: "document", data: "https://arweave.net/file-id" }]);
  });

  it("loads icon bytes and reputation fixtures", async () => {
    const { client } = makeClient();

    const icon = await client.getIcon("rarepepe");
    expect(new TextDecoder().decode(icon.data)).toBe(fixture("icon.png"));
    expect(icon.contentType).toBe("image/png");
    await expect(client.getReputation("RAREPEPE")).resolves.toEqual(JSON.parse(fixture("reputation.json")));
  });

  it("returns fee information and the XCP price from network info", async () => {
    const { client } = makeClient();

    const network = await client.getNetworkInfo() as {
      fee_info: { optimal: number; low_priority: number };
      currency_info: Array<{ symbol: string; price_usd: number }>;
    };
    expect(network.fee_info).toEqual({ optimal: 8, low_priority: 2 });
    expect(network.currency_info.find(({ symbol }) => symbol === "XCP")?.price_usd).toBe(12.34);
  });

  it("queries mempool events for all wallet addresses", async () => {
    const { client, fetch } = makeClient();

    await expect(client.getMempool({ addresses: ["bc1qwallet1", "bc1qwallet2"] })).resolves.toEqual(
      JSON.parse(fixture("mempool.json")),
    );
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get("addresses")).toBe("bc1qwallet1,bc1qwallet2");
  });

  it("fails over on network errors and 5xx responses", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.startsWith("https://primary.core.test")) {
        if (fetch.mock.calls.length === 1) throw new TypeError("network unavailable");
        return jsonFixture("network.json", 503);
      }
      return replay(url);
    });
    const { client } = makeClient(fetch);

    await expect(client.getOrders({ address: "bc1qwallet1" })).resolves.toEqual(JSON.parse(fixture("orders.json")));
    await expect(client.getMatches()).resolves.toEqual(JSON.parse(fixture("matches.json")));
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith("https://backup.core.test"))).toBe(true);
  });

  it("does not fail over on a caller error", async () => {
    const fetch = vi.fn(async () => jsonFixture("balances.json", 400));
    const { client } = makeClient(fetch);

    await expect(client.getBalances({ address: "bc1qwallet1" })).rejects.toBeInstanceOf(QueryHttpError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("requires wallet-scoped arguments before issuing a request", () => {
    const { client, fetch } = makeClient();

    expect(() => client.getBalances({})).toThrow("address or addresses is required");
    expect(() => client.getUtxos({})).toThrow("address or addresses is required");
    expect(() => client.getHistory({})).toThrow("address or addresses is required");
    expect(() => client.getMempool({})).toThrow("address or addresses is required");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("legacyJsonToCip25", () => {
  it("does not mutate caller-owned metadata", () => {
    const input = {
      icon: "ipfs://icon",
      images: [{ type: "standard", data: "ar:image" }],
      description: "<script>alert(1)</script><b>Safe</b>",
    };
    const original = structuredClone(input);

    const output = legacyJsonToCip25(input);

    expect(input).toEqual(original);
    expect(output.image).toBe("https://ipfsc.crystalsuite.com/icon");
    expect(output.images[0]?.data).toBe("https://arweave.net/image");
    expect(output.html).toBe(input.description);
    expect(output.description).toBe("Safe");
  });
});
