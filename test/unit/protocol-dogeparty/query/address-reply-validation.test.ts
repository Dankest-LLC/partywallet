import { createBase58check } from "@scure/base";
import { sha256 } from "@noble/hashes/sha256";
import { describe, expect, it, vi } from "vitest";

import { createReadOnlyRetryFetch } from "../../../../packages/party/src/sdk/readOnlyRetryFetch.js";
import {
  DogepartyQueryClient,
  DogepartyQueryError,
} from "../../../../packages/protocol-dogeparty/src/query";
import balances from "../../../fixtures/dogeparty/get-balances.json";
import unspent from "../../../fixtures/dogeparty/get-unspent-txouts.json";

const NODE = "http://127.0.0.1:14005";
const ADDRESS = balances.request.params.filters.value;
const WRONG_ADDRESS = "mwJnBveHmasbQP3YT4KhxZ4F2WHVQ2VqzY";
const b58 = createBase58check(sha256);
const payload = b58.decode(ADDRESS);
const hash160 = payload.slice(1);
const CORE_ADDRESS = b58.encode(Uint8Array.from([0x6f, ...hash160]));
const SCRIPT_HEX = `76a914${Buffer.from(hash160).toString("hex")}88ac`;

type RpcBody = { id: string; method: string; params: Record<string, unknown> };

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function rpcHarness(handler: (body: RpcBody, init?: RequestInit) => unknown) {
  const rawFetch = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as RpcBody;
    return jsonResponse({ jsonrpc: "2.0", id: body.id, result: handler(body, init) });
  });
  const fetch = createReadOnlyRetryFetch(rawFetch, {
    sleep: async () => {},
    random: () => 0,
  });
  return {
    client: new DogepartyQueryClient({
      network: "testnet",
      nodeUrls: [NODE],
      explorerUrls: [],
      fetch,
    }),
    rawFetch,
  };
}

function rpcCalls(rawFetch: ReturnType<typeof vi.fn>, method: string) {
  return rawFetch.mock.calls.filter(([, init]) => {
    const body = JSON.parse(String(init?.body)) as RpcBody;
    return body.method === method;
  });
}

function balanceRow(address: string) {
  return { address, asset: "XDP", quantity: 100_000_000, divisible: true };
}

function ledgerRow(method: "get_credits" | "get_debits", address: string) {
  return {
    address,
    asset: "XDP",
    quantity: 100_000_000,
    block_index: 10,
    event: method === "get_credits" ? "aa".repeat(32) : "bb".repeat(32),
    ...(method === "get_credits" ? { calling_function: "send" } : { action: "send" }),
  };
}

function verboseTransaction(txid: string, scriptHex = SCRIPT_HEX, address = CORE_ADDRESS) {
  return {
    txid,
    vout: [{
      n: 0,
      value: 1,
      scriptPubKey: { hex: scriptHex, addresses: [address] },
    }],
  };
}

describe("Dogeparty address-index reply validation", () => {
  it("rereads a crossed get_balances reply fresh and uses the correct rows", async () => {
    let count = 0;
    const { client, rawFetch } = rpcHarness(({ method }) => {
      expect(method).toBe("get_balances");
      count += 1;
      return [balanceRow(count === 1 ? WRONG_ADDRESS : ADDRESS)];
    });

    await expect(client.getTokenBalances({ address: ADDRESS })).resolves.toMatchObject({
      tokens: { data: [{ asset: "XDP", quantity: "1.00000000" }], total: 1 },
    });
    const calls = rpcCalls(rawFetch, "get_balances");
    expect(calls).toHaveLength(2);
    expect(calls[0][1]?.cache).toBe("no-store");
    expect(calls[1][1]?.cache).toBe("reload");
  });

  it("refuses two crossed get_balances replies and evicts them from the read cache", async () => {
    let count = 0;
    const { client, rawFetch } = rpcHarness(({ method }) => {
      expect(method).toBe("get_balances");
      count += 1;
      return [balanceRow(count <= 2 ? WRONG_ADDRESS : ADDRESS)];
    });

    await expect(client.getTokenBalances({ address: ADDRESS })).rejects.toBeInstanceOf(
      DogepartyQueryError,
    );
    await expect(client.getTokenBalances({ address: ADDRESS })).resolves.toMatchObject({
      tokens: { total: 1 },
    });
    expect(rpcCalls(rawFetch, "get_balances")).toHaveLength(3);
  });

  it("rereads crossed credit and debit rows and validates mempool bindings", async () => {
    const counts = new Map<string, number>();
    const { client, rawFetch } = rpcHarness(({ method }) => {
      const count = (counts.get(method) ?? 0) + 1;
      counts.set(method, count);
      if (method === "get_credits" || method === "get_debits") {
        return [ledgerRow(method, count === 1 ? WRONG_ADDRESS : ADDRESS)];
      }
      if (method === "get_mempool") {
        return [{
          bindings: JSON.stringify({ source: ADDRESS }),
          tx_hash: "cc".repeat(32),
          category: "sends",
          timestamp: 1,
        }];
      }
      throw new Error(`unexpected ${method}`);
    });

    await expect(client.getHistory({ address: ADDRESS })).resolves.toMatchObject({
      confirmed: { data: [{ direction: "in" }, { direction: "out" }] },
      mempool: { data: [{ tx_hash: "cc".repeat(32) }] },
    });
    expect(rpcCalls(rawFetch, "get_credits")).toHaveLength(2);
    expect(rpcCalls(rawFetch, "get_debits")).toHaveLength(2);
    expect(rpcCalls(rawFetch, "get_mempool")).toHaveLength(1);
  });

  it("refuses history when fresh ledger and mempool replies still belong elsewhere", async () => {
    const { client } = rpcHarness(({ method }) => {
      if (method === "get_credits" || method === "get_debits") {
        return [ledgerRow(method, WRONG_ADDRESS)];
      }
      if (method === "get_mempool") {
        return [{
          bindings: JSON.stringify({ source: WRONG_ADDRESS }),
          tx_hash: "cc".repeat(32),
          category: "sends",
          timestamp: 1,
        }];
      }
      throw new Error(`unexpected ${method}`);
    });

    await expect(client.getHistory({ address: ADDRESS })).rejects.toThrow(
      /reply did not match the requested address/,
    );
  });

  it("accepts a Dogeparty alias when the sampled Core script pays the same hash160", async () => {
    const row = unspent.response.result[0];
    const { client, rawFetch } = rpcHarness(({ method, params }) => {
      if (method === "get_unspent_txouts") return [row];
      if (method === "getrawtransaction_batch") {
        return { [row.txid]: verboseTransaction(row.txid) };
      }
      throw new Error(`unexpected ${method} ${JSON.stringify(params)}`);
    });

    await expect(client.getUtxos({ address: ADDRESS })).resolves.toEqual([row]);
    expect(rpcCalls(rawFetch, "getrawtransaction_batch")).toHaveLength(1);
  });

  it("samples first, middle, and last distinct txids in one bulk read", async () => {
    const rows = unspent.response.result.slice(0, 5);
    const expected = [rows[0].txid, rows[2].txid, rows[4].txid];
    const { client, rawFetch } = rpcHarness(({ method, params }) => {
      if (method === "get_unspent_txouts") return rows;
      if (method === "getrawtransaction_batch") {
        expect(params).toEqual({ txhash_list: expected, verbose: true, skip_missing: true });
        return Object.fromEntries(expected.map((txid) => [txid, verboseTransaction(txid)]));
      }
      throw new Error(`unexpected ${method}`);
    });

    await expect(client.getUtxos({ address: ADDRESS })).resolves.toEqual(rows);
    expect(rpcCalls(rawFetch, "getrawtransaction_batch")).toHaveLength(1);
  });

  it("rereads crossed UTXOs fresh and refuses a second mismatched sample", async () => {
    const first = unspent.response.result[0];
    const second = unspent.response.result[1];
    let utxoReads = 0;
    const { client, rawFetch } = rpcHarness(({ method, params }) => {
      if (method === "get_unspent_txouts") {
        utxoReads += 1;
        return [utxoReads === 1 ? first : second];
      }
      if (method === "getrawtransaction_batch") {
        const txid = (params.txhash_list as string[])[0];
        return { [txid]: verboseTransaction(txid, `76a914${"00".repeat(20)}88ac`, WRONG_ADDRESS) };
      }
      throw new Error(`unexpected ${method}`);
    });

    await expect(client.getUtxos({ address: ADDRESS })).rejects.toThrow(
      /get_unspent_txouts reply did not match the requested address/,
    );
    expect(rpcCalls(rawFetch, "get_unspent_txouts")).toHaveLength(2);
    expect(rpcCalls(rawFetch, "getrawtransaction_batch")).toHaveLength(2);
  });
});
