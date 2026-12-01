import { describe, expect, it } from "vitest";

import { readAllNodeRows } from "../../../packages/protocol-dogeparty/src/nodeRows";

function stubCaller(total: number) {
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  const table = Array.from({ length: total }, (_, index) => index);
  const call = async (method: string, params: Record<string, unknown>) => {
    calls.push({ method, params });
    const offset = params.offset as number;
    const limit = params.limit as number;
    return table.slice(offset, offset + limit);
  };
  return { call, calls, table };
}

describe("readAllNodeRows", () => {
  it("pages 2500 rows as three calls", async () => {
    const { call, calls, table } = stubCaller(2500);
    const result = await readAllNodeRows(call, "get_balances", { address: "D1" });
    expect(result.rows).toEqual(table);
    expect(result.truncated).toBe(false);
    expect(calls.map((entry) => entry.params.offset)).toEqual([0, 1000, 2000]);
    expect(calls.every((entry) => entry.params.limit === 1000)).toBe(true);
    expect(calls.every((entry) => entry.method === "get_balances")).toBe(true);
    expect(calls.every((entry) => entry.params.address === "D1")).toBe(true);
  });

  it("takes a third call, empty, for exactly 2000 rows", async () => {
    const { call, calls, table } = stubCaller(2000);
    const result = await readAllNodeRows(call, "get_balances", {});
    expect(result.rows).toEqual(table);
    expect(result.truncated).toBe(false);
    expect(calls).toHaveLength(3);
  });

  it("stops after one call for a short first page", async () => {
    const { call, calls } = stubCaller(5);
    const result = await readAllNodeRows(call, "get_balances", {});
    expect(result.rows).toHaveLength(5);
    expect(result.truncated).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("reports truncation when maxPages is reached", async () => {
    const { call, calls } = stubCaller(2500);
    const result = await readAllNodeRows(call, "get_balances", {}, { maxPages: 2 });
    expect(result.rows).toHaveLength(2000);
    expect(result.truncated).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("honours a custom page size", async () => {
    const { call, calls } = stubCaller(250);
    const result = await readAllNodeRows(call, "get_orders", {}, { pageSize: 100 });
    expect(result.rows).toHaveLength(250);
    expect(calls.map((entry) => entry.params.offset)).toEqual([0, 100, 200]);
  });

  it("rejects a non-array result naming the method", async () => {
    const call = async () => ({ error: "nope" });
    const failure = readAllNodeRows(call, "get_issuances", {});
    await expect(failure).rejects.toBeInstanceOf(TypeError);
    await expect(failure).rejects.toThrow("get_issuances");
  });
});
