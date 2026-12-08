import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";

const NODE_URL = "http://127.0.0.1:14005";
const EXPLORER_URL = "http://127.0.0.1:18080";
const ADDRESS = "ndogeparty1historyfixture";
const CREDIT_HASH = "aa".repeat(32);
const DEBIT_HASH = "bb".repeat(32);
const PENDING_HASH = "cc".repeat(32);

const RESULTS: Record<string, unknown> = {
  get_credits: [
    {
      block_index: 120,
      address: ADDRESS,
      asset: "XDP",
      quantity: 250000000,
      calling_function: "send",
      event: CREDIT_HASH,
    },
  ],
  get_debits: [
    {
      block_index: 110,
      address: ADDRESS,
      asset: "PWFIXTURE",
      quantity: 7,
      action: "send",
      event: DEBIT_HASH,
    },
  ],
  get_asset_info: [{ asset: "PWFIXTURE", asset_longname: null, divisible: false }],
  get_mempool: [{
    bindings: JSON.stringify({ source: ADDRESS }),
    tx_hash: PENDING_HASH,
    category: "sends",
    timestamp: 1700000000,
  }],
};

const EXPECTED_CONFIRMED = [
  {
    tx_hash: CREDIT_HASH,
    tx_type: "send",
    asset: "XDP",
    quantity: "2.50000000",
    block_index: 120,
    direction: "in",
  },
  {
    tx_hash: DEBIT_HASH,
    tx_type: "send",
    asset: "PWFIXTURE",
    quantity: "7",
    block_index: 110,
    direction: "out",
  },
];
const EXPECTED_MEMPOOL = [{ tx_hash: PENDING_HASH, tx_type: "sends", timestamp: 1700000000 }];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeFetch(explorer: (url: string) => Promise<Response>) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(typeof input === "string" || input instanceof URL ? input : input.url);
    if (url.startsWith(EXPLORER_URL)) return explorer(url);
    const body = JSON.parse(String(init?.body));
    return jsonResponse({ jsonrpc: "2.0", id: body.id, result: RESULTS[body.method] ?? null });
  });
}

function makeClient(fetch: ReturnType<typeof makeFetch>, explorerUrls: string[]) {
  return new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE_URL],
    explorerUrls,
    fetch,
  });
}

function nodeMethods(fetch: ReturnType<typeof makeFetch>): string[] {
  return fetch.mock.calls
    .filter(([input]) => String(input) === NODE_URL)
    .map(([, init]) => JSON.parse(String(init?.body)).method);
}

function getRequests(fetch: ReturnType<typeof makeFetch>) {
  return fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET");
}

describe("getHistory node fallback", () => {
  it("reads history from the node with no explorer and makes no GET", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 500));
    const result = await makeClient(fetch, []).getHistory({ address: ADDRESS });

    expect(result).toEqual({
      address: ADDRESS,
      data: [...EXPECTED_MEMPOOL, ...EXPECTED_CONFIRMED],
      confirmed: { data: EXPECTED_CONFIRMED },
      mempool: { data: EXPECTED_MEMPOOL },
    });
    expect(result.data[0]).toEqual(EXPECTED_MEMPOOL[0]);
    expect(getRequests(fetch)).toEqual([]);
    expect(nodeMethods(fetch)).toEqual(
      expect.arrayContaining(["get_credits", "get_debits", "get_asset_info", "get_mempool"]),
    );
  });

  it("returns the node rows when the explorer answers HTTP 503", async () => {
    const fetch = makeFetch(async () => jsonResponse({ error: "down" }, 503));
    const result = await makeClient(fetch, [EXPLORER_URL]).getHistory({ address: ADDRESS });

    expect(result.data).toEqual([...EXPECTED_MEMPOOL, ...EXPECTED_CONFIRMED]);
    expect(result.confirmed).toEqual({ data: EXPECTED_CONFIRMED });
    expect(result.mempool).toEqual({ data: EXPECTED_MEMPOOL });
    expect(nodeMethods(fetch)).toContain("get_credits");
  });

  it("returns the node rows when the explorer fails at the network", async () => {
    const fetch = makeFetch(async () => {
      throw new TypeError("fetch failed");
    });
    const result = await makeClient(fetch, [EXPLORER_URL]).getHistory({ address: ADDRESS });

    expect(result.data).toEqual([...EXPECTED_MEMPOOL, ...EXPECTED_CONFIRMED]);
  });

  it("uses a healthy explorer and never reads the node credits", async () => {
    const explorerRows = [{ tx_hash: "dd".repeat(32), event: "send" }];
    const fetch = makeFetch(async (url) =>
      jsonResponse(url.includes("/api/mempool/") ? { data: [] } : { data: explorerRows, total: 1 }),
    );
    const result = await makeClient(fetch, [EXPLORER_URL]).getHistory({ address: ADDRESS });

    expect(result.data).toEqual(explorerRows);
    expect(nodeMethods(fetch)).not.toContain("get_credits");
    expect(nodeMethods(fetch)).toEqual([]);
  });

  it("does not fall back on an explorer HTTP 400", async () => {
    const fetch = makeFetch(async () => jsonResponse({ error: "bad request" }, 400));

    await expect(makeClient(fetch, [EXPLORER_URL]).getHistory({ address: ADDRESS })).rejects.toThrow(
      "returned HTTP 400",
    );
    expect(nodeMethods(fetch)).toEqual([]);
  });

  it("surfaces the explorer failure when the node cannot answer either", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 503 }));
    const client = new DogepartyQueryClient({
      network: "testnet",
      nodeUrls: [NODE_URL],
      explorerUrls: [EXPLORER_URL],
      fetch: fetch as never,
    });

    await expect(client.getHistory({ address: ADDRESS })).rejects.toThrow(
      "Dogeparty explorer request failed",
    );
  });
});

describe("getMempool node fallback", () => {
  it("reads pending rows from the node with no explorer", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 500));
    const result = await makeClient(fetch, []).getMempool({ address: ADDRESS });

    expect(result).toEqual({ data: EXPECTED_MEMPOOL });
    expect(getRequests(fetch)).toEqual([]);
  });

  it("reads pending rows from the node when the explorer answers HTTP 503", async () => {
    const fetch = makeFetch(async () => jsonResponse({}, 503));
    const result = await makeClient(fetch, [EXPLORER_URL]).getMempool({ address: ADDRESS });

    expect(result).toEqual({ data: EXPECTED_MEMPOOL });
  });
});
