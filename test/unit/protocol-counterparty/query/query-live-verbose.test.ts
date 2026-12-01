import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const local = "http://127.0.0.1:24000";
const address = "bcrt1qgnd6k54hmcvkkq8ng89tm22q9csl5eeflwp7fz";

const verboseCredit = {
  event_index: 26,
  event: "CREDIT",
  params: {
    address,
    asset: "XCP",
    quantity: 74999998000,
    utxo: null,
    utxo_address: null,
    asset_info: { divisible: true },
    quantity_normalized: "749.99998000",
  },
  tx_hash: "7a3799cb",
  block_index: 113,
  block_time: 1790577696,
};

const plainXcp = {
  asset: "XCP",
  divisible: true,
  locked: true,
  supply: 74999998000,
  description: "The Counterparty protocol native currency",
  mime_type: "text/plain",
};

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function liveFetch(): ReturnType<typeof vi.fn<QueryFetch>> {
  return vi.fn<QueryFetch>(async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    if (parsed.pathname === "/v2/assets/XCP") {
      const result = parsed.searchParams.get("verbose") === "true"
        ? { ...plainXcp, supply_normalized: "749.99998000" }
        : plainXcp;
      return json({ result });
    }
    return json({ result: [verboseCredit], next_cursor: null, result_count: 1 });
  });
}

function makeClient(fetch: QueryFetch): CounterpartyQueryClient {
  return new CounterpartyQueryClient({ servers: [local], explorers: [local], fetch });
}

function lastUrl(fetch: ReturnType<typeof vi.fn<QueryFetch>>): URL {
  const calls = fetch.mock.calls;
  return new URL(calls[calls.length - 1][0]);
}

type Read = (client: CounterpartyQueryClient, extra: Record<string, unknown>) => Promise<unknown>;

const reads: ReadonlyArray<readonly [string, string, Read]> = [
  ["getHistory", "/v2/addresses/events", (client, extra) => client.getHistory({ address, ...extra })],
  ["getMempool", "/v2/addresses/mempool", (client, extra) => client.getMempool({ address, ...extra })],
  ["getDispensers", `/v2/addresses/${address}/dispensers`, (client, extra) => client.getDispensers({ address, ...extra })],
  ["getOrders", `/v2/addresses/${address}/orders`, (client, extra) => client.getOrders({ address, ...extra })],
  ["getMatches", "/v2/order_matches", (client, extra) => client.getMatches({ ...extra })],
];

describe("CounterpartyQueryClient verbose reads", () => {
  for (const [name, path, read] of reads) {
    it(`${name} asks Core for verbose rows`, async () => {
      const fetch = liveFetch();

      await read(makeClient(fetch), {});

      const url = lastUrl(fetch);
      expect(url.pathname).toBe(path);
      expect(url.searchParams.get("verbose")).toBe("true");
    });

    it(`${name} leaves verbose off when the caller passes false`, async () => {
      const fetch = liveFetch();

      await read(makeClient(fetch), { verbose: false });

      const url = lastUrl(fetch);
      expect(url.pathname).toBe(path);
      expect(url.searchParams.has("verbose")).toBe(false);
    });
  }

  it("returns the verbose event row with its block time and normalized quantity", async () => {
    const client = makeClient(liveFetch());

    const body = await client.getHistory({ address }) as { result: Array<typeof verboseCredit> };

    expect(body.result[0].block_time).toBe(1790577696);
    expect(body.result[0].params.quantity_normalized).toBe("749.99998000");
  });

  it("checks address use without asking for verbose rows", async () => {
    const fetch = liveFetch();

    await expect(makeClient(fetch).isAddressUsed({ address })).resolves.toEqual({ used: true, source: "events" });

    expect(lastUrl(fetch).searchParams.has("verbose")).toBe(false);
  });

  it("leaves balances to the caller", async () => {
    const fetch = liveFetch();

    await makeClient(fetch).getBalances({ address });

    expect(lastUrl(fetch).searchParams.has("verbose")).toBe(false);
  });
});

describe("CounterpartyQueryClient Core asset supply", () => {
  it("requests the verbose asset and returns the supply as a decimal", async () => {
    const fetch = liveFetch();

    const info = await makeClient(fetch).getAssetInfo("XCP");

    const url = lastUrl(fetch);
    expect(url.pathname).toBe("/v2/assets/XCP");
    expect(url.searchParams.get("verbose")).toBe("true");
    expect(info).toMatchObject({
      asset: "XCP",
      divisible: true,
      source: "core",
      supply: "749.99998000",
      supply_atomic: 74999998000,
    });
    expect(info).not.toHaveProperty("supply_normalized");
  });

  it("keeps the plain supply when Core sends no normalized value", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (new URL(url).pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
      return json({ result: plainXcp });
    });

    const info = await makeClient(fetch).getAssetInfo("XCP");

    expect(info).toMatchObject({ supply: 74999998000 });
    expect(info).not.toHaveProperty("supply_atomic");
  });
});
