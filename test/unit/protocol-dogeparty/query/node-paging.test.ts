import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";
import balances from "../../../fixtures/dogeparty/get-balances.json";
import dispensers from "../../../fixtures/dogeparty/get-dispensers.json";
import orders from "../../../fixtures/dogeparty/get-orders.json";
import unspent from "../../../fixtures/dogeparty/get-unspent-txouts.json";

const NODE_URL = "http://127.0.0.1:14005";
const ADDRESS = orders.request.params.filters.value;

interface NodeBody {
  method: string;
  params: { limit?: number; offset?: number; filters?: unknown };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function stubNode(tables: Record<string, unknown[]>) {
  return vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as NodeBody & { id: string };
    const table = tables[body.method];
    let result: unknown = body.method === "get_unspent_txouts" ? unspent.response.result : null;
    if (body.method === "getrawtransaction_batch") {
      const txids = (body.params as { txhash_list: string[] }).txhash_list;
      result = Object.fromEntries(txids.map((txid) => {
        const row = unspent.response.result.find((candidate) => candidate.txid === txid)!;
        return [txid, { vout: [{ n: row.vout, scriptPubKey: { addresses: [ADDRESS] } }] }];
      }));
    }
    if (table) {
      const { limit = table.length, offset = 0 } = body.params;
      result = table.slice(offset, offset + limit);
    }
    return jsonResponse({ jsonrpc: "2.0", id: body.id, result });
  });
}

function makeClient(fetch: ReturnType<typeof stubNode>) {
  return new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE_URL],
    explorerUrls: [],
    fetch,
  });
}

function bodiesFor(fetch: ReturnType<typeof stubNode>, method: string): NodeBody[] {
  return fetch.mock.calls
    .map(([, init]) => JSON.parse(String(init?.body)) as NodeBody)
    .filter((body) => body.method === method);
}

function expectPaged(bodies: NodeBody[], pages: number, field = "source") {
  expect(bodies.map((body) => body.params.offset)).toEqual(
    Array.from({ length: pages }, (_, page) => page * 1000),
  );
  for (const body of bodies) {
    expect(body.params.limit).toBe(1000);
    expect(body.params.filters).toEqual({ field, op: "==", value: ADDRESS });
  }
}

function numbered<Row extends object>(template: Row, count: number) {
  return Array.from({ length: count }, (_, index) => ({ ...template, tx_index: index }));
}

describe("node row paging", () => {
  it("returns all 1500 orders as a plain array", async () => {
    const fetch = stubNode({ get_orders: numbered(orders.response.result[0], 1500) });
    const result = await makeClient(fetch).getOrders({ address: ADDRESS });

    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1500);
    expect(result.map((row) => (row as { tx_index: number }).tx_index)).toEqual(
      Array.from({ length: 1500 }, (_, index) => index),
    );
    expectPaged(bodiesFor(fetch, "get_orders"), 2);
  });

  it("returns all 1001 dispensers as a plain array", async () => {
    const fetch = stubNode({ get_dispensers: numbered(dispensers.response.result[0], 1001) });
    const result = await makeClient(fetch).getDispensers({ address: ADDRESS });

    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1001);
    expectPaged(bodiesFor(fetch, "get_dispensers"), 2);
  });

  it("returns all 1200 node balances with the full total and no truncated key", async () => {
    const template = balances.response.result[0];
    const table = Array.from({ length: 1200 }, (_, index) => ({
      ...template,
      asset: `A${index}`,
    }));
    const fetch = stubNode({ get_balances: table });
    const result = await makeClient(fetch).getBalances({ address: ADDRESS });

    const tokens = result.tokens as { data: unknown[]; total: number };
    expect(tokens.data).toHaveLength(1200);
    expect(tokens.total).toBe(1200);
    expect("truncated" in tokens).toBe(false);
    expect("truncated" in result).toBe(false);
    expectPaged(bodiesFor(fetch, "get_balances"), 2, "address");
  });

  it("marks balances truncated when the page cap stops the read", async () => {
    const template = balances.response.result[0];
    const fetch = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as NodeBody & { id: string };
      const result =
        body.method === "get_balances"
          ? Array.from({ length: 1000 }, (_, index) => ({
              ...template,
              asset: `A${body.params.offset}x${index}`,
            }))
          : body.method === "get_unspent_txouts"
            ? unspent.response.result
            : Object.fromEntries(
                (body.params as { txhash_list: string[] }).txhash_list.map((txid) => {
                  const row = unspent.response.result.find((candidate) => candidate.txid === txid)!;
                  return [txid, { vout: [{ n: row.vout, scriptPubKey: { addresses: [ADDRESS] } }] }];
                }),
              );
      return jsonResponse({ jsonrpc: "2.0", id: body.id, result });
    });
    const result = await makeClient(fetch as ReturnType<typeof stubNode>).getBalances({
      address: ADDRESS,
    });

    const tokens = result.tokens as { data: unknown[]; total: number; truncated?: true };
    expect(tokens.data).toHaveLength(20000);
    expect(tokens.total).toBe(20000);
    expect(tokens.truncated).toBe(true);
    expect(result.truncated).toBe(true);
  });

  it("returns a single short page in one request", async () => {
    const fetch = stubNode({ get_orders: orders.response.result });
    const result = await makeClient(fetch).getOrders({ address: ADDRESS });

    expect(result).toEqual(orders.response.result);
    expect(bodiesFor(fetch, "get_orders")).toHaveLength(1);
  });
});
