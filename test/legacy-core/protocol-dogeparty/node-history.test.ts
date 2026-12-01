import { describe, expect, it } from "vitest";

import { dogepartyHistoryRows } from "../../../packages/core/src/flows/_dogepartyHistoryRows.js";
import { nodeHistory } from "../../../packages/protocol-dogeparty/src/nodeHistory";

const ADDRESS = "nTestAddress";

interface Tables {
  credits?: Array<Record<string, unknown>>;
  debits?: Array<Record<string, unknown>>;
  mempool?: Array<Record<string, unknown>>;
  assets?: Array<Record<string, unknown>>;
}

function stubCaller(tables: Tables) {
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  const call = async (method: string, params: Record<string, unknown>) => {
    calls.push({ method, params });
    const offset = (params.offset as number | undefined) ?? 0;
    const limit = (params.limit as number | undefined) ?? Infinity;
    const table =
      method === "get_credits"
        ? tables.credits
        : method === "get_debits"
          ? tables.debits
          : method === "get_mempool"
            ? tables.mempool
            : method === "get_asset_info"
              ? tables.assets
              : undefined;
    return (table ?? []).slice(offset, offset + limit);
  };
  return { call, calls };
}

const credit = (over: Record<string, unknown> = {}) => ({
  block_index: 100,
  address: ADDRESS,
  asset: "XDP",
  quantity: 100000000,
  calling_function: "send",
  event: "aa".repeat(32),
  ...over,
});

const debit = (over: Record<string, unknown> = {}) => ({
  block_index: 90,
  address: ADDRESS,
  asset: "XDP",
  quantity: 50000000,
  action: "send",
  event: "bb".repeat(32),
  ...over,
});

describe("nodeHistory", () => {
  it("maps a 100000000 XDP credit to 1.00000000 with tx_hash from event", async () => {
    const { call } = stubCaller({ credits: [credit()] });
    const result = await nodeHistory(call, ADDRESS);
    expect(result.confirmed.data).toEqual([
      {
        tx_hash: "aa".repeat(32),
        tx_type: "send",
        asset: "XDP",
        quantity: "1.00000000",
        block_index: 100,
        direction: "in",
      },
    ]);
    expect(result.truncated).toBe(false);
  });

  it("maps a debit with action as tx_type and direction out", async () => {
    const { call } = stubCaller({ debits: [debit({ asset: "DOGE", quantity: 1 })] });
    const [row] = (await nodeHistory(call, ADDRESS)).confirmed.data;
    expect(row).toMatchObject({
      tx_type: "send",
      direction: "out",
      quantity: "0.00000001",
      tx_hash: "bb".repeat(32),
    });
  });

  it("gives integer text for a non-divisible asset after one asset lookup", async () => {
    const { call, calls } = stubCaller({
      credits: [
        credit({ asset: "RARE", quantity: 7 }),
        credit({ asset: "COIN", quantity: 250, block_index: 99 }),
      ],
      assets: [
        { asset: "RARE", divisible: false },
        { asset: "COIN", divisible: true },
      ],
    });
    const result = await nodeHistory(call, ADDRESS);
    expect(result.confirmed.data.map((row) => row.quantity)).toEqual(["7", "0.00000250"]);
    const lookups = calls.filter((entry) => entry.method === "get_asset_info");
    expect(lookups).toHaveLength(1);
    expect(lookups[0].params.assets).toEqual(["RARE", "COIN"]);
  });

  it("skips the asset lookup when only DOGE and XDP appear", async () => {
    const { call, calls } = stubCaller({
      credits: [credit(), credit({ asset: "DOGE", block_index: 99 })],
    });
    await nodeHistory(call, ADDRESS);
    expect(calls.some((entry) => entry.method === "get_asset_info")).toBe(false);
  });

  it("merges credits and debits newest first", async () => {
    const { call } = stubCaller({
      credits: [credit({ block_index: 300 }), credit({ block_index: 100 })],
      debits: [debit({ block_index: 200 }), debit({ block_index: 50 })],
    });
    const result = await nodeHistory(call, ADDRESS);
    expect(result.confirmed.data.map((row) => row.block_index)).toEqual([300, 200, 100, 50]);
    expect(result.confirmed.data.map((row) => row.direction)).toEqual(["in", "out", "in", "out"]);
  });

  it("maps a mempool row category to tx_type", async () => {
    const { call } = stubCaller({
      mempool: [
        {
          tx_hash: "cc".repeat(32),
          command: "insert",
          category: "sends",
          bindings: `{"source":"${ADDRESS}"}`,
          timestamp: 1700000000,
        },
      ],
    });
    const result = await nodeHistory(call, ADDRESS);
    expect(result.mempool.data).toEqual([
      { tx_hash: "cc".repeat(32), tx_type: "sends", timestamp: 1700000000 },
    ]);
  });

  it("sends the address filters, ordering and mempool pattern", async () => {
    const { call, calls } = stubCaller({});
    await nodeHistory(call, ADDRESS);
    const byMethod = (method: string) => calls.find((entry) => entry.method === method)!.params;
    for (const method of ["get_credits", "get_debits"]) {
      expect(byMethod(method)).toMatchObject({
        filters: { field: "address", op: "==", value: ADDRESS },
        order_by: "block_index",
        order_dir: "DESC",
        limit: 1000,
        offset: 0,
      });
    }
    expect(byMethod("get_mempool").filters).toEqual({
      field: "bindings",
      op: "LIKE",
      value: `%${ADDRESS}%`,
    });
  });

  it("reads past the first page and reports truncation at the page cap", async () => {
    const credits = Array.from({ length: 1500 }, (_, index) =>
      credit({ block_index: 5000 - index }),
    );
    const { call } = stubCaller({ credits });
    const result = await nodeHistory(call, ADDRESS);
    expect(result.confirmed.data).toHaveLength(1500);
    expect(result.truncated).toBe(false);

    const capped = Array.from({ length: 20000 }, (_, index) => credit({ block_index: 30000 - index }));
    const full = await nodeHistory(stubCaller({ credits: capped }).call, ADDRESS);
    expect(full.confirmed.data).toHaveLength(20000);
    expect(full.truncated).toBe(true);
  });

  it("rejects a row with an unusable quantity", async () => {
    const { call } = stubCaller({ credits: [credit({ quantity: "1.5" })] });
    await expect(nodeHistory(call, ADDRESS)).rejects.toThrow(TypeError);
  });

  it("carries no event key and labels the credit SEND in the history model", async () => {
    const { call } = stubCaller({
      credits: [credit()],
      debits: [debit()],
      mempool: [{ tx_hash: "cc".repeat(32), category: "sends", bindings: "{}", timestamp: 1 }],
    });
    const result = await nodeHistory(call, ADDRESS);
    for (const row of [...result.confirmed.data, ...result.mempool.data]) {
      expect(Object.keys(row)).not.toContain("event");
    }
    const rows = dogepartyHistoryRows(result) as Array<Record<string, unknown>>;
    const confirmedCredit = rows.find((row) => row.confirmed === true && row.direction === "in");
    expect(confirmedCredit?.event).toBe("SEND");
  });
});
