import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const nodeA = "https://node-a.test";
const nodeB = "https://node-b.test";
const explorer = "https://explorer.test";

function abortError(): DOMException {
  return new DOMException("The operation was aborted", "AbortError");
}

function waitForAbort(signal: AbortSignal | null | undefined): Promise<Response> {
  return new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(abortError()), { once: true });
  });
}

function makeClient(fetch: QueryFetch): CounterpartyQueryClient {
  return new CounterpartyQueryClient({
    servers: [nodeA, nodeB],
    explorers: [explorer],
    fetch,
  });
}

describe("CounterpartyQueryClient cancellation", () => {
  it("aborts an in-flight request without trying another server", async () => {
    const fetch = vi.fn<QueryFetch>((url, init) => waitForAbort(init?.signal));
    const client = makeClient(fetch);
    const controller = new AbortController();

    const balances = client.getBalances({ address: "bc1qwallet", signal: controller.signal });
    controller.abort();

    await expect(balances).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(`${nodeA}/v2/addresses/bc1qwallet/balances`);
  });

  it("does not fetch when the caller signal is already aborted", async () => {
    const fetch = vi.fn<QueryFetch>((url, init) => waitForAbort(init?.signal));
    const client = makeClient(fetch);
    const controller = new AbortController();
    controller.abort();

    await expect(client.getNetworkInfo({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the first server healthy after a caller abort", async () => {
    const fetch = vi.fn<QueryFetch>((url, init) => {
      if (fetch.mock.calls.length === 1) return waitForAbort(init?.signal);
      return Promise.resolve(Response.json({ source: "node-a" }));
    });
    const client = makeClient(fetch);
    const controller = new AbortController();

    const balances = client.getBalances({ address: "bc1qwallet", signal: controller.signal });
    controller.abort();
    await expect(balances).rejects.toMatchObject({ name: "AbortError" });
    await expect(client.getUtxos({ address: "bc1qwallet" })).resolves.toEqual({ source: "node-a" });

    expect(fetch.mock.calls.map(([url]) => new URL(url).host)).toEqual([
      "node-a.test",
      "node-a.test",
    ]);
  });

  it("never serializes the caller signal into the request URL", async () => {
    const fetch = vi.fn<QueryFetch>((url, init) => waitForAbort(init?.signal));
    const client = makeClient(fetch);
    const controller = new AbortController();

    const orders = client.getOrders({ status: "open", signal: controller.signal });
    controller.abort();
    await expect(orders).rejects.toMatchObject({ name: "AbortError" });

    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.searchParams.get("status")).toBe("open");
    expect(url.searchParams.has("signal")).toBe(false);
  });
});
