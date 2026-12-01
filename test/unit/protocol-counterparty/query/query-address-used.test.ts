import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const local = "http://127.0.0.1:24000";
const address = "bcrt1qaddressusedprobe";

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function makeClient(fetch: QueryFetch): CounterpartyQueryClient {
  return new CounterpartyQueryClient({ servers: [local], explorers: [local], fetch });
}

function chainFetch(events: unknown[], utxos: unknown[]): ReturnType<typeof vi.fn<QueryFetch>> {
  return vi.fn<QueryFetch>(async (url) => {
    const path = new URL(url).pathname;
    if (path === "/v2/addresses/events") return json({ result: events });
    if (path === `/v2/bitcoin/addresses/${address}/utxos`) return json({ result: utxos });
    return json({ error: "not found" }, 404);
  });
}

describe("CounterpartyQueryClient address usage probe", () => {
  it("reports an address with an event as used without asking for UTXOs", async () => {
    const fetch = chainFetch([{ event: "CREDIT" }], [{ txid: "aa" }]);
    const client = makeClient(fetch);

    await expect(client.isAddressUsed({ address })).resolves.toEqual({ used: true, source: "events" });

    const urls = fetch.mock.calls.map(([url]) => new URL(url));
    expect(urls).toHaveLength(1);
    expect(urls[0].pathname).toBe("/v2/addresses/events");
    expect(urls[0].searchParams.get("addresses")).toBe(address);
    expect(urls[0].searchParams.get("limit")).toBe("1");
  });

  it("reports an address with no events and one UTXO as used", async () => {
    const fetch = chainFetch([], [{ txid: "aa", vout: 0 }]);
    const client = makeClient(fetch);

    await expect(client.isAddressUsed({ address })).resolves.toEqual({ used: true, source: "utxos" });

    const urls = fetch.mock.calls.map(([url]) => new URL(url));
    expect(urls).toHaveLength(2);
    expect(urls[1].pathname).toBe(`/v2/bitcoin/addresses/${address}/utxos`);
    expect(urls[1].searchParams.get("unconfirmed")).toBe("true");
  });

  it("reports an address with neither events nor UTXOs as unused", async () => {
    const client = makeClient(chainFetch([], []));

    await expect(client.isAddressUsed({ address })).resolves.toEqual({ used: false, source: null });
  });
});

describe("CounterpartyQueryClient address usage probe requests", () => {
  it("sends every request to the configured regtest URL", async () => {
    const fetch = chainFetch([], []);
    const client = makeClient(fetch);

    await client.isAddressUsed({ address });

    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [url] of fetch.mock.calls) expect(url.startsWith(`${local}/`)).toBe(true);
  });

  it("rejects when the only server answers 503", async () => {
    const fetch = vi.fn<QueryFetch>(async () => json({ error: "unavailable" }, 503));
    const client = makeClient(fetch);

    await expect(client.isAddressUsed({ address })).rejects.toMatchObject({ status: 503 });
  });

  it("rejects when the caller signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = chainFetch([], []);
    const client = makeClient(fetch);

    await expect(client.isAddressUsed({ address, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
