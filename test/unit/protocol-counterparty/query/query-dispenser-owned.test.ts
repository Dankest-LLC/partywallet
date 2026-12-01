import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const first = "http://127.0.0.1:24000";
const second = "http://127.0.0.1:24001";
const hash = "ab".repeat(32);
const address = "bcrt1qownedassetsprobe";

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function okFetch(): ReturnType<typeof vi.fn<QueryFetch>> {
  return vi.fn<QueryFetch>(async () => json({ result: {} }));
}

function makeClient(fetch: QueryFetch, servers: readonly string[] = [first]): CounterpartyQueryClient {
  return new CounterpartyQueryClient({ servers, explorers: [first], fetch });
}

function requested(fetch: ReturnType<typeof vi.fn<QueryFetch>>, index = 0): URL {
  return new URL(fetch.mock.calls[index][0]);
}

describe("CounterpartyQueryClient getDispenser", () => {
  it("requests the dispenser route with only verbose", async () => {
    const fetch = okFetch();

    await makeClient(fetch).getDispenser({ hash, limit: 5, cursor: "9" });

    expect(fetch).toHaveBeenCalledTimes(1);
    const url = requested(fetch);
    expect(url.origin).toBe(first);
    expect(url.pathname).toBe(`/v2/dispensers/${hash}`);
    expect(url.search).toBe("?verbose=true");
  });

  it("accepts dispenser_hash and tx_hash as the hash", async () => {
    const fetch = okFetch();
    const client = makeClient(fetch);

    await client.getDispenser({ dispenser_hash: hash });
    await client.getDispenser({ tx_hash: hash });

    expect(requested(fetch, 0).pathname).toBe(`/v2/dispensers/${hash}`);
    expect(requested(fetch, 1).pathname).toBe(`/v2/dispensers/${hash}`);
  });

  it("omits verbose when the caller turns it off", async () => {
    const fetch = okFetch();

    await makeClient(fetch).getDispenser({ hash, verbose: false });

    expect(requested(fetch).search).toBe("");
  });

});

describe("CounterpartyQueryClient getDispenser validation and failover", () => {
  it("throws a TypeError for a 63-character hash before any fetch", () => {
    const fetch = okFetch();

    expect(() => makeClient(fetch).getDispenser({ hash: hash.slice(1) })).toThrow(TypeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("throws a TypeError for a non-hex hash and for a missing hash", () => {
    const fetch = okFetch();
    const client = makeClient(fetch);

    expect(() => client.getDispenser({ hash: "zz".repeat(32) })).toThrow(TypeError);
    expect(() => client.getDispenser({})).toThrow(TypeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("falls over to the second server when the first fails", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) =>
      url.startsWith(first) ? json({ error: "down" }, 503) : json({ result: { source: "second" } }),
    );

    const body = await makeClient(fetch, [first, second]).getDispenser({ hash });

    expect(body).toEqual({ result: { source: "second" } });
    expect(fetch.mock.calls.map(([url]) => new URL(url).origin)).toEqual([first, second]);
  });

  it("rejects when the caller signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = okFetch();

    await expect(makeClient(fetch).getDispenser({ hash, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("CounterpartyQueryClient getOwnedAssets", () => {
  it("requests the owned-assets route with the allowed arguments", async () => {
    const fetch = okFetch();

    await makeClient(fetch).getOwnedAssets({
      address,
      named: true,
      cursor: "42",
      limit: 25,
      offset: 50,
      sort: "asset:asc",
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const url = requested(fetch);
    expect(url.origin).toBe(first);
    expect(url.pathname).toBe(`/v2/addresses/${address}/assets/owned`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      named: "true",
      cursor: "42",
      limit: "25",
      offset: "50",
      verbose: "true",
    });
  });

});

describe("CounterpartyQueryClient getOwnedAssets defaults and failover", () => {
  it("sends only verbose when no other argument is given", async () => {
    const fetch = okFetch();

    await makeClient(fetch).getOwnedAssets({ address });

    expect(requested(fetch).search).toBe("?verbose=true");
  });

  it("throws a TypeError for a missing address before any fetch", () => {
    const fetch = okFetch();

    expect(() => makeClient(fetch).getOwnedAssets({})).toThrow(TypeError);
    expect(() => makeClient(fetch).getOwnedAssets({ address: "" })).toThrow(TypeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("falls over to the second server when the first fails", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      if (url.startsWith(first)) throw new Error("connection refused");
      return json({ result: [{ asset: "A1" }] });
    });

    const body = await makeClient(fetch, [first, second]).getOwnedAssets({ address });

    expect(body).toEqual({ result: [{ asset: "A1" }] });
    expect(fetch.mock.calls.map(([url]) => new URL(url).origin)).toEqual([first, second]);
  });

  it("rejects when the caller signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = okFetch();

    await expect(makeClient(fetch).getOwnedAssets({ address, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
