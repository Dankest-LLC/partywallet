import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  QueryTimeoutError,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const timeoutMs = 100;

function abortError(): Error {
  return new DOMException("The operation was aborted", "AbortError");
}

function waitForAbort(signal: AbortSignal | null | undefined): Promise<Response> {
  return new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(abortError()), { once: true });
  });
}

describe("CounterpartyQueryClient timeouts", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails over when the first node times out", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<QueryFetch>((url, init) => {
      if (url.startsWith("https://node-a.test")) return waitForAbort(init?.signal);
      return Promise.resolve(Response.json({ source: "node-b" }));
    });
    const client = new CounterpartyQueryClient({
      servers: ["https://node-a.test", "https://node-b.test"],
      explorers: ["https://explorer.test"],
      fetch,
      timeoutMs,
    });

    const balances = client.getBalances({ address: "bc1qwallet" });
    await vi.advanceTimersByTimeAsync(timeoutMs);

    await expect(balances).resolves.toEqual({ source: "node-b" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects with the explorer URL when the only explorer times out", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<QueryFetch>((_, init) => waitForAbort(init?.signal));
    const client = new CounterpartyQueryClient({
      servers: ["https://node.test"],
      explorers: ["https://explorer.test"],
      fetch,
      timeoutMs,
    });

    const networkInfo = client.getNetworkInfo().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(timeoutMs);

    const expectedUrl = "https://explorer.test/api/network";
    const error = await networkInfo;
    expect(error).toBeInstanceOf(QueryTimeoutError);
    expect(error).toMatchObject({
      name: "QueryTimeoutError",
      message: `${expectedUrl}: timed out after ${timeoutMs} ms`,
      url: expectedUrl,
      timeoutMs,
    });
  });

  it("keeps the last timeout when every node times out", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<QueryFetch>((_, init) => waitForAbort(init?.signal));
    const client = new CounterpartyQueryClient({
      servers: ["https://node-a.test", "https://node-b.test"],
      explorers: ["https://explorer.test"],
      fetch,
      timeoutMs,
    });

    const utxos = client.getUtxos({ address: "bc1qwallet" }).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(timeoutMs);
    await vi.advanceTimersByTimeAsync(timeoutMs);

    const error = await utxos;
    expect(error).toBeInstanceOf(QueryTimeoutError);
    expect(error).toMatchObject({
      url: "https://node-b.test/v2/bitcoin/addresses/bc1qwallet/utxos",
      timeoutMs,
    });
  });

  it("rejects a non-positive timeout", () => {
    expect(() => new CounterpartyQueryClient({ timeoutMs: 0 })).toThrow(TypeError);
  });
});
