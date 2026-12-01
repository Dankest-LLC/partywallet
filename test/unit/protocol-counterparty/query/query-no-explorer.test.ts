import { describe, expect, it, vi } from "vitest";

import { counterpartyDescriptor } from "../../../../packages/protocol-counterparty/src/descriptor";
import {
  CounterpartyQueryClient,
  type QueryFetch,
} from "../../../../packages/protocol-counterparty/src/query";

const core = "http://127.0.0.1:24000";

function stubFetch(): ReturnType<typeof vi.fn<QueryFetch>> {
  return vi.fn<QueryFetch>(async (url) => {
    const path = new URL(url).pathname;
    if (path === "/v2/") {
      return Response.json({ result: { network: "regtest", counterparty_height: 7, backend_height: 7 } });
    }
    if (path.startsWith("/v2/assets/")) return Response.json({ result: { asset: "XCP", divisible: true } });
    return Response.json({ error: "unexpected" }, { status: 500 });
  });
}

function makeClient(fetch: QueryFetch): CounterpartyQueryClient {
  return new CounterpartyQueryClient({ servers: [core], explorers: [], fetch });
}

describe("CounterpartyQueryClient with no explorer", () => {
  it("reads the network from Core only", async () => {
    const fetch = stubFetch();

    await expect(makeClient(fetch).getNetworkInfo()).resolves.toEqual({
      block_height: 7,
      backend_height: 7,
      network: "regtest",
      source: "core",
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${core}/v2/`]);
  });

  it("reads asset info from a Core assets path only", async () => {
    const fetch = stubFetch();

    await expect(makeClient(fetch).getAssetInfo("XCP")).resolves.toMatchObject({ asset: "XCP", source: "core" });
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(1);
    expect(urls[0].startsWith(`${core}/v2/assets/`)).toBe(true);
  });

  it("rejects the icon without a request", async () => {
    const fetch = stubFetch();

    const failure = await makeClient(fetch).getAssetIcon("XCP").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe("no explorer configured");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not fall back when the caller already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = stubFetch();

    await expect(makeClient(fetch).getNetworkInfo({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the descriptor explorer when the option is absent", () => {
    const client = new CounterpartyQueryClient({ servers: [core], fetch: stubFetch() });

    expect(client.explorers).toEqual([String(counterpartyDescriptor.explorer).replace(/\/+$/, "")]);
  });
});
