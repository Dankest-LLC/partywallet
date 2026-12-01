import { describe, expect, it } from "vitest";

import { DogepartyQueryClient } from "../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "nUqKQtZkcDR28K6aAeVuFeFY5pYZtf92ht";
const NODE = "http://127.0.0.1:14000";
const EXPLORER = "http://127.0.0.1:14100";
const NATIVE = "http://127.0.0.1:14200";
const PAGE = 100;

interface Lists {
  readonly history: readonly unknown[];
  readonly balances: readonly unknown[];
  readonly historyTotal?: number;
  readonly balancesTotal?: number;
  readonly unpaged?: boolean;
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function slice(list: readonly unknown[], page: number, limit: number): readonly unknown[] {
  return list.slice((page - 1) * limit, page * limit);
}

function stub(lists: Lists): { client: DogepartyQueryClient; urls: string[] } {
  const urls: string[] = [];
  const fetch = async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    urls.push(url);
    const path = url.slice(EXPLORER.length);
    const history = new RegExp(`^/api/history/${ADDRESS}(?:/(\\d+)/(\\d+))?$`).exec(path);
    if (history) {
      const page = Number(history[1] ?? 1);
      const limit = Number(history[2] ?? PAGE);
      return json({
        data: slice(lists.history, page, limit),
        total: lists.historyTotal ?? lists.history.length,
      });
    }
    const balances = new RegExp(`^/api/balances/${ADDRESS}(?:/(\\d+)/(\\d+))?$`).exec(path);
    if (balances) {
      const page = Number(balances[1] ?? 1);
      const limit = Number(balances[2] ?? PAGE);
      return json({
        address: ADDRESS,
        data: slice(lists.balances, page, limit),
        total: lists.balancesTotal ?? lists.balances.length,
      });
    }
    if (path === `/api/mempool/${ADDRESS}`) return json({ data: [], total: 0 });
    if (url === `${NATIVE}/balance/DOGE/${ADDRESS}`) {
      return json({
        status: "success",
        data: { confirmed: "5.00000000", unconfirmed: "0.00000000" },
      });
    }
    throw new TypeError(`unexpected request ${url}`);
  };
  const client = new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE],
    explorerUrls: [EXPLORER],
    nativeBalanceSources: [{ id: "sochain", baseUrl: NATIVE }],
    fetch,
  });
  return { client, urls };
}

function historyRows(count: number): { tx_hash: string; block_index: number }[] {
  return Array.from({ length: count }, (_, index) => ({
    tx_hash: `tx-${index}`,
    block_index: 1000 + index,
  }));
}

function balanceRows(count: number): { asset: string; quantity: string }[] {
  return Array.from({ length: count }, (_, index) => ({
    asset: `TOKEN${index}`,
    quantity: String(index + 1),
  }));
}

describe("Dogeparty explorer paging", () => {
  it("reads every page of a 250 row history in order", async () => {
    const history = historyRows(250);
    const { client, urls } = stub({ history, balances: [] });

    const result = await client.getHistory({ address: ADDRESS });

    expect(result.data).toEqual(history);
    expect(result.data).toHaveLength(250);
    expect("truncated" in result).toBe(false);
    expect(urls.filter((url) => url.includes("/api/history/"))).toEqual([
      `${EXPLORER}/api/history/${ADDRESS}`,
      `${EXPLORER}/api/history/${ADDRESS}/2/100`,
      `${EXPLORER}/api/history/${ADDRESS}/3/100`,
    ]);
  });

  it("reads a 120 token balance list across two pages and adds the native row", async () => {
    const balances = balanceRows(120);
    const { client, urls } = stub({ history: [], balances });

    const result = await client.getBalances({ address: ADDRESS });

    expect(result.data).toHaveLength(121);
    expect(result.data[0]).toBe(result.native);
    expect(result.data.slice(1)).toEqual(balances);
    expect("truncated" in result).toBe(false);
    expect(urls.filter((url) => url.includes("/api/balances/"))).toEqual([
      `${EXPLORER}/api/balances/${ADDRESS}`,
      `${EXPLORER}/api/balances/${ADDRESS}/2/100`,
    ]);
  });

});

describe("Dogeparty explorer paging shape and cap", () => {
  it("keeps the explorer response fields and asks for no further page when total is met", async () => {
    const { client, urls } = stub({ history: historyRows(40), balances: balanceRows(40) });

    const history = await client.getHistory({ address: ADDRESS });
    const balances = await client.getBalances({ address: ADDRESS });

    expect(history.confirmed).toEqual({ data: historyRows(40), total: 40 });
    expect(balances.tokens).toEqual({ address: ADDRESS, data: balanceRows(40), total: 40 });
    expect(urls.some((url) => /\/\d+\/\d+$/.test(url))).toBe(false);
  });

  it("stops at 20 pages and marks the result truncated when total is larger", async () => {
    const history = historyRows(2500);
    const { client, urls } = stub({ history, balances: [], historyTotal: 3000 });

    const result = await client.getHistory({ address: ADDRESS });

    expect(result.data).toEqual(history.slice(0, 2000));
    expect(result.truncated).toBe(true);
    expect(urls.filter((url) => url.includes("/api/history/"))).toHaveLength(20);
  });

  it("does not mark a list truncated when the twentieth page reaches total", async () => {
    const history = historyRows(2000);
    const { client } = stub({ history, balances: [] });

    const result = await client.getHistory({ address: ADDRESS });

    expect(result.data).toHaveLength(2000);
    expect("truncated" in result).toBe(false);
  });
});
