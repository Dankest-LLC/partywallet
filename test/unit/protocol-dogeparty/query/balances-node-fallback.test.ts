import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";
import balances from "../../../fixtures/dogeparty/get-balances.json";
import unspent from "../../../fixtures/dogeparty/get-unspent-txouts.json";

const NODE_URL = "http://127.0.0.1:14005";
const EXPLORER_URL = "http://127.0.0.1:18080";
const ADDRESS = balances.request.params.filters.value;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeFetch(
  explorer: () => Promise<Response>,
  balanceResult: unknown = balances.response.result,
) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(typeof input === "string" || input instanceof URL ? input : input.url);
    if (url.startsWith(EXPLORER_URL)) return explorer();
    const body = JSON.parse(String(init?.body));
    const result =
      body.method === "get_balances"
        ? balanceResult
        : body.method === "get_unspent_txouts"
          ? unspent.response.result
          : body.method === "getrawtransaction_batch"
            ? Object.fromEntries(body.params.txhash_list.map((txid: string) => {
                const row = unspent.response.result.find((candidate) => candidate.txid === txid)!;
                return [txid, { vout: [{ n: row.vout, scriptPubKey: { addresses: [ADDRESS] } }] }];
              }))
          : null;
    return jsonResponse({ jsonrpc: "2.0", id: body.id, result });
  });
}

function makeClient(fetch: ReturnType<typeof makeFetch>) {
  return new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE_URL],
    explorerUrls: [EXPLORER_URL],
    fetch,
  });
}

function nodeBodies(fetch: ReturnType<typeof makeFetch>) {
  return fetch.mock.calls
    .filter(([input]) => String(input) === NODE_URL)
    .map(([, init]) => JSON.parse(String(init?.body)));
}

describe("getBalances node fallback", () => {
  it("reads token balances from the node when the explorer answers HTTP 503", async () => {
    const fetch = makeFetch(async () => jsonResponse({ error: "down" }, 503));
    const result = await makeClient(fetch).getBalances({ address: ADDRESS });

    const expected = [
      { asset: "XDP", asset_longname: "", quantity: "1.64999996" },
      { asset: "PWFIXTURE", asset_longname: "", quantity: "99878.00000000" },
    ];
    expect(result.tokens).toEqual({ data: expected, total: 2 });
    expect(result.data.slice(1)).toEqual(expected);
    expect(result.data[0]).toBe(result.native);
    expect(result.native.asset).toBe("DOGE");

    const call = nodeBodies(fetch).find((body) => body.method === "get_balances");
    expect(call.params).toEqual({ ...balances.request.params, limit: 1000, offset: 0 });
  });

  it("reads token balances from the node when the explorer fails at the network", async () => {
    const fetch = makeFetch(async () => {
      throw new TypeError("fetch failed");
    });
    const result = await makeClient(fetch).getBalances({ address: ADDRESS });

    expect(result.tokens).toMatchObject({ total: 2 });
  });

  it("keeps a non-divisible quantity as a plain integer and a long name when present", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 503), [
      { address: ADDRESS, asset: "A123", asset_longname: "PARENT.child", quantity: 7, divisible: false },
    ]);
    const result = await makeClient(fetch).getBalances({ address: ADDRESS });

    expect(result.tokens).toEqual({
      data: [{ asset: "A123", asset_longname: "PARENT.child", quantity: "7" }],
      total: 1,
    });
  });

});

describe("getBalances explorer precedence", () => {
  it("uses a healthy explorer first and makes no get_balances call", async () => {
    const explorerTokens = { data: [{ asset: "XDP", asset_longname: "", quantity: "2.00000000" }] };
    const fetch = makeFetch(async () => jsonResponse(explorerTokens));
    const result = await makeClient(fetch).getBalances({ address: ADDRESS });

    expect(result.tokens).toEqual(explorerTokens);
    expect(result.data.slice(1)).toEqual(explorerTokens.data);
    expect(nodeBodies(fetch).some((body) => body.method === "get_balances")).toBe(false);
  });

  it.each([401, 403, 404, 405])(
    "reads token balances from the node when the explorer answers HTTP %i",
    async (status) => {
      const fetch = makeFetch(async () => jsonResponse({}, status));
      const result = await makeClient(fetch).getBalances({ address: ADDRESS });

      expect(result.tokens).toMatchObject({ total: 2 });
      expect(nodeBodies(fetch).some((body) => body.method === "get_balances")).toBe(true);
    },
  );

  it.each([400, 422])(
    "does not fall back on an explorer HTTP %i",
    async (status) => {
      const fetch = makeFetch(async () => jsonResponse({}, status));
      await expect(makeClient(fetch).getBalances({ address: ADDRESS })).rejects.toThrow(
        `HTTP ${status}`,
      );
      expect(nodeBodies(fetch).some((body) => body.method === "get_balances")).toBe(false);
    },
  );

});

describe("getBalances node fallback validation", () => {
  it("rejects a node row whose quantity is not an integer", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 503), [
      { address: ADDRESS, asset: "XDP", quantity: 1.5, divisible: true },
    ]);
    await expect(makeClient(fetch).getBalances({ address: ADDRESS })).rejects.toThrow(
      "unrecognized balance row",
    );
  });

  it("keeps the explorer failure when the node is unreachable too", async () => {
    const healthy = makeFetch(async () => jsonResponse({}, 503));
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) =>
      String(init?.body).includes("get_balances")
        ? jsonResponse({}, 503)
        : healthy(input, init),
    );
    await expect(makeClient(fetch as never).getBalances({ address: ADDRESS })).rejects.toThrow(
      "Dogeparty explorer request failed",
    );
  });
});
