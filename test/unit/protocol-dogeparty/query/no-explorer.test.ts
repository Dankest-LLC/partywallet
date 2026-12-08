import { describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  DogepartyQueryError,
} from "../../../../packages/protocol-dogeparty/src/query";
import assetInfo from "../../../fixtures/dogeparty/get-asset-info.json";
import balances from "../../../fixtures/dogeparty/get-balances.json";
import runningInfo from "../../../fixtures/dogeparty/get-running-info.json";
import unspent from "../../../fixtures/dogeparty/get-unspent-txouts.json";

const NODE_URL = "http://127.0.0.1:24005";
const ADDRESS = balances.request.params.filters.value;
const RESULTS: Record<string, unknown> = {
  get_balances: balances.response.result,
  get_asset_info: assetInfo.response.result,
  get_unspent_txouts: unspent.response.result,
  get_running_info: runningInfo.response.result,
  get_credits: [],
  get_debits: [],
  get_mempool: [],
};

function makeClient() {
  const fetch = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const result = body.method === "getrawtransaction_batch"
      ? Object.fromEntries(body.params.txhash_list.map((txid: string) => {
          const row = unspent.response.result.find((candidate) => candidate.txid === txid)!;
          return [txid, { vout: [{ n: row.vout, scriptPubKey: { addresses: [ADDRESS] } }] }];
        }))
      : RESULTS[body.method] ?? null;
    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id: body.id, result }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  const client = new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE_URL],
    explorerUrls: [],
    fetch,
  });
  return { client, fetch };
}

function methods(fetch: ReturnType<typeof makeClient>["fetch"]): string[] {
  return fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).method);
}

describe("Dogeparty query client without an explorer", () => {
  it("accepts an empty explorer list", () => {
    expect(makeClient().client.explorerUrls).toEqual([]);
  });

  it("reads token balances from the node", async () => {
    const { client, fetch } = makeClient();
    const result = await client.getBalances({ address: ADDRESS });

    const expected = [
      { asset: "XDP", asset_longname: "", quantity: "1.64999996" },
      { asset: "PWFIXTURE", asset_longname: "", quantity: "99878.00000000" },
    ];
    expect(result.tokens).toEqual({ data: expected, total: 2 });
    expect(result.data.slice(1)).toEqual(expected);
    expect(methods(fetch)).toContain("get_balances");
  });

  it("rejects with the node error when the node cannot answer", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 503 }));
    const client = new DogepartyQueryClient({
      network: "testnet",
      nodeUrls: [NODE_URL],
      explorerUrls: [],
      fetch: fetch as never,
    });
    await expect(client.getBalances({ address: ADDRESS })).rejects.toThrow(
      "Dogeparty RPC get_balances failed",
    );
  });

  it("reads asset info from the node and omits iconUrl", async () => {
    const { client, fetch } = makeClient();
    const result = await client.getAssetInfo({ asset: "PWFIXTURE" });

    expect(result).toEqual(assetInfo.response.result[2]);
    expect(result).not.toHaveProperty("iconUrl");
    expect(methods(fetch)).toEqual(["get_asset_info"]);
  });

  it("reports address use from the node", async () => {
    const { client, fetch } = makeClient();

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: true,
      source: "node",
    });
    expect(methods(fetch)).toEqual(["get_unspent_txouts", "getrawtransaction_batch"]);
  });

  it("reads network info from get_running_info alone", async () => {
    const { client, fetch } = makeClient();
    const tip = runningInfo.response.result.last_block.block_index;

    await expect(client.getNetworkInfo()).resolves.toEqual({
      explorer: null,
      block_height: tip,
      tipHeight: tip,
      explorerHeight: null,
      explorerLagBlocks: null,
      explorerStale: false,
    });
    expect(methods(fetch)).toEqual(["get_running_info", "fee_per_kb"]);
  });

  it("returns no icon URL", () => {
    expect(makeClient().client.getAssetIconUrl("PWFIXTURE")).toBeNull();
  });

  it("reads history and mempool from the node", async () => {
    const { client, fetch } = makeClient();

    await expect(client.getHistory({ address: ADDRESS })).resolves.toMatchObject({
      address: ADDRESS,
      confirmed: { data: [] },
      mempool: { data: [] },
    });
    await expect(client.getMempool({ address: ADDRESS })).resolves.toEqual({ data: [] });
    expect(methods(fetch)).toContain("get_credits");
    expect(fetch.mock.calls.every(([, init]) => init?.method === "POST")).toBe(true);
  });

  it("rejects explorer-only reads before any request", async () => {
    const { client, fetch } = makeClient();

    const error = await client.getAssetIcon({ asset: "PWFIXTURE" }).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(DogepartyQueryError);
    expect((error as Error).message).toBe("no Dogeparty explorer configured");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("makes only POST requests to the node", async () => {
    const { client, fetch } = makeClient();
    await client.getBalances({ address: ADDRESS });
    await client.getAssetInfo({ asset: "XDP" });
    await client.isAddressUsed({ address: ADDRESS });
    await client.getNetworkInfo();

    expect(fetch.mock.calls.length).toBeGreaterThan(0);
    for (const [input, init] of fetch.mock.calls) {
      expect(String(input)).toBe(NODE_URL);
      expect(init?.method).toBe("POST");
    }
    expect(fetch.mock.calls.some(([, init]) => (init?.method ?? "GET") === "GET")).toBe(false);
  });
});
