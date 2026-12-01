import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";
import fixture from "../../../fixtures/dogeparty/get-asset-info.json";

const NODE_URL = "https://node.example/rpc/";
const EXPLORER_URL = "https://explorer.example";
const PWFIXTURE = fixture.response.result.find((row) => row.asset === "PWFIXTURE");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeFetch(explorer: () => Promise<Response>, nodeResult: unknown = fixture.response.result) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(typeof input === "string" || input instanceof URL ? input : input.url);
    if (url.startsWith(EXPLORER_URL)) return explorer();
    const body = JSON.parse(String(init?.body));
    return jsonResponse({ jsonrpc: "2.0", id: body.id, result: nodeResult });
  });
}

function makeClient(fetch: ReturnType<typeof makeFetch>) {
  return new DogepartyQueryClient({
    nodeUrls: [NODE_URL],
    explorerUrls: [EXPLORER_URL],
    nativeBalanceSources: [{ id: "sochain", baseUrl: "https://sochain.example/api/v3" }],
    fetch,
  });
}

function nodeCalls(fetch: ReturnType<typeof makeFetch>) {
  return fetch.mock.calls.filter(([input]) => String(input) === NODE_URL);
}

describe("getAssetInfo node fallback", () => {
  it("reads the node when the explorer answers HTTP 503", async () => {
    const fetch = makeFetch(async () => jsonResponse({ error: "down" }, 503));
    const info = await makeClient(fetch).getAssetInfo({ asset: "PWFIXTURE" });

    expect(PWFIXTURE?.divisible).toBe(true);
    expect(info).toEqual({
      ...PWFIXTURE,
      iconUrl: `${EXPLORER_URL}/icon/PWFIXTURE.png`,
    });
    const calls = nodeCalls(fetch);
    expect(calls).toHaveLength(1);
    const body = JSON.parse(String(calls[0][1]?.body));
    expect(body.method).toBe("get_asset_info");
    expect(body.params).toEqual({ assets: ["PWFIXTURE"] });
  });

  it("reads the node when the explorer request fails at the network", async () => {
    const fetch = makeFetch(async () => {
      throw new TypeError("fetch failed");
    });
    const info = await makeClient(fetch).getAssetInfo({ asset: "PWFIXTURE" });

    expect(info).toMatchObject({ asset: "PWFIXTURE", divisible: true });
  });

  it("returns null when the node result has no matching row", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 503), []);
    await expect(makeClient(fetch).getAssetInfo({ asset: "NOSUCHASSET" })).resolves.toBeNull();
  });

  it("uses a healthy explorer first and makes no node call", async () => {
    const fetch = makeFetch(async () => jsonResponse({ asset: "PWFIXTURE", divisible: false }));
    const info = await makeClient(fetch).getAssetInfo({ asset: "PWFIXTURE" });

    expect(info).toEqual({
      asset: "PWFIXTURE",
      divisible: false,
      iconUrl: `${EXPLORER_URL}/icon/PWFIXTURE.png`,
    });
    expect(nodeCalls(fetch)).toHaveLength(0);
  });

  it("does not fall back on an explorer HTTP 422", async () => {
    const fetch = makeFetch(async () => jsonResponse({ error: "bad request" }, 422));
    await expect(makeClient(fetch).getAssetInfo({ asset: "PWFIXTURE" })).rejects.toThrow(
      "HTTP 422",
    );
    expect(nodeCalls(fetch)).toHaveLength(0);
  });
});
