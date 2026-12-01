import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const local = "http://127.0.0.1:24000";

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function coreOnlyFetch(): ReturnType<typeof vi.fn<QueryFetch>> {
  return vi.fn<QueryFetch>(async (url) => {
    const path = new URL(url).pathname;
    if (path.startsWith("/api/")) return json({ error: "not found" }, 404);
    if (path === "/v2/") {
      return json({ result: { network: "regtest", counterparty_height: 321, backend_height: 321 } });
    }
    if (path === "/v2/assets/PWFIXTURE") {
      return json({ result: { asset: "PWFIXTURE", divisible: false } });
    }
    return json({ error: "not found" }, 404);
  });
}

function makeClient(fetch: QueryFetch): CounterpartyQueryClient {
  return new CounterpartyQueryClient({ servers: [local], explorers: [local], fetch });
}

describe("CounterpartyQueryClient Core fallback", () => {
  it("reads the network from Core when the explorer has no route", async () => {
    const client = makeClient(coreOnlyFetch());

    await expect(client.getNetworkInfo()).resolves.toEqual({
      block_height: 321,
      backend_height: 321,
      network: "regtest",
      source: "core",
    });
  });

  it("reads asset divisibility from Core when the explorer has no route", async () => {
    const client = makeClient(coreOnlyFetch());

    const info = await client.getAssetInfo("PWFIXTURE");

    expect(info).toMatchObject({ asset: "PWFIXTURE", divisible: false, source: "core" });
  });

  it("keeps a live explorer answer and never calls Core", async () => {
    const fetch = vi.fn<QueryFetch>(async (url) => {
      const path = new URL(url).pathname;
      if (path === "/api/network") return json({ block_height: 900, source: "explorer" });
      if (path === "/api/asset/PWFIXTURE") return json({ asset: "PWFIXTURE", divisible: true });
      return json({ error: "unexpected" }, 500);
    });
    const client = makeClient(fetch);

    await expect(client.getNetworkInfo()).resolves.toEqual({ block_height: 900, source: "explorer" });
    await expect(client.getAssetInfo("PWFIXTURE")).resolves.toMatchObject({ divisible: true });
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname).some((path) => path.startsWith("/v2/"))).toBe(false);
  });

  it("lists both attempts when Core fails too", async () => {
    const fetch = vi.fn<QueryFetch>(async () => json({ error: "not found" }, 404));
    const client = makeClient(fetch);

    const failure = await client.getNetworkInfo().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("/api/network");
    expect((failure as Error).message).toContain("/v2/");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not fall back when the caller aborts", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = coreOnlyFetch();
    const client = makeClient(fetch);

    await expect(client.getNetworkInfo({ signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
