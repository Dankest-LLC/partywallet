import { describe, expect, it } from "vitest";

import { DogepartyQueryClient } from "../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi";
const NODE = "http://127.0.0.1:14000";
const EXPLORER = "http://127.0.0.1:14100";

interface Stub {
  readonly client: DogepartyQueryClient;
  readonly urls: string[];
  readonly methods: string[];
}

interface Answers {
  readonly history?: unknown;
  readonly mempool?: unknown;
  readonly explorerStatus?: number;
  readonly utxos?: unknown;
  readonly nodeStatus?: number;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stub(answers: Answers): Stub {
  const urls: string[] = [];
  const methods: string[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    urls.push(url);
    if (url.startsWith(EXPLORER)) {
      if (answers.explorerStatus !== undefined) return json({}, answers.explorerStatus);
      if (url.includes("/api/history/")) return json(answers.history ?? { data: [] });
      if (url.includes("/api/mempool/")) return json(answers.mempool ?? { data: [] });
    }
    if (url === NODE && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { method: string; params: Record<string, unknown> };
      methods.push(body.method);
      if (answers.nodeStatus !== undefined) return json({}, answers.nodeStatus);
      if (body.method === "getrawtransaction_batch") {
        const txid = (body.params.txhash_list as string[])[0];
        return json({
          jsonrpc: "2.0",
          id: "probe",
          result: { [txid]: { vout: [{ n: 0, scriptPubKey: { addresses: [ADDRESS] } }] } },
        });
      }
      expect(body.params).toEqual({ address: ADDRESS, unconfirmed: true });
      return json({ jsonrpc: "2.0", id: "probe", result: answers.utxos ?? [] });
    }
    throw new TypeError(`unexpected request ${url}`);
  };
  const client = new DogepartyQueryClient({
    network: "testnet",
    nodeUrls: [NODE],
    explorerUrls: [EXPLORER],
    fetch,
  });
  return { client, urls, methods };
}

const UTXO = { txid: "aa".repeat(32), vout: 0, value: 100000, confirmations: 3 };

describe("Dogeparty used-address probe", () => {
  it("counts an address with an explorer history row as used without asking the node", async () => {
    const { client, urls, methods } = stub({ history: { data: [{ tx_hash: "bb".repeat(32) }] } });

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: true,
      source: "explorer",
    });
    expect(methods).toEqual([]);
    expect(urls).toContain(`${EXPLORER}/api/history/${ADDRESS}`);
    expect(urls).toContain(`${EXPLORER}/api/mempool/${ADDRESS}`);
  });

});

describe("Dogeparty used-address probe mempool", () => {
  it("counts an address with only a mempool row as used", async () => {
    const { client, methods } = stub({ mempool: [{ tx_hash: "cc".repeat(32) }] });

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: true,
      source: "explorer",
    });
    expect(methods).toEqual([]);
  });

  it("asks the node when the explorer lists nothing and counts one UTXO as used", async () => {
    const { client, methods } = stub({ utxos: [UTXO] });

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: true,
      source: "node",
    });
    expect(methods).toEqual(["get_unspent_txouts", "getrawtransaction_batch"]);
  });

});

describe("Dogeparty used-address probe explorer failover", () => {
  it("falls back to the node when the explorer answers 503", async () => {
    const { client, methods } = stub({ explorerStatus: 503, utxos: [UTXO] });

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: true,
      source: "node",
    });
    expect(methods).toEqual(["get_unspent_txouts", "getrawtransaction_batch"]);
  });

  it("counts an address unused when every list is empty", async () => {
    const { client, methods } = stub({});

    await expect(client.isAddressUsed({ address: ADDRESS })).resolves.toEqual({
      used: false,
      source: null,
    });
    expect(methods).toEqual(["get_unspent_txouts"]);
  });

  it("rejects when the explorer and the node both answer 503", async () => {
    const { client } = stub({ explorerStatus: 503, nodeStatus: 503 });

    await expect(client.isAddressUsed({ address: ADDRESS })).rejects.toThrow();
  });

});

describe("Dogeparty used-address probe input and isolation", () => {
  it("rejects an address that is not a non-empty string", async () => {
    const { client, urls } = stub({});

    await expect(client.isAddressUsed({ address: "" })).rejects.toThrow(TypeError);
    expect(urls).toEqual([]);
  });

  it("sends no request outside 127.0.0.1", async () => {
    const cases: Answers[] = [
      { history: { data: [{ tx_hash: "bb".repeat(32) }] } },
      { utxos: [UTXO] },
      { explorerStatus: 503, utxos: [UTXO] },
      {},
      { explorerStatus: 503, nodeStatus: 503 },
    ];
    for (const answers of cases) {
      const { client, urls } = stub(answers);
      await client.isAddressUsed({ address: ADDRESS }).catch(() => undefined);
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) expect(url.startsWith("http://127.0.0.1:")).toBe(true);
    }
  });
});
