import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  DogepartyQueryError,
} from "../../../../packages/protocol-dogeparty/src/query";

interface Output {
  readonly value: unknown;
  readonly confirmations: number;
}

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../fixtures/dogeparty/get-unspent-txouts.json", import.meta.url),
    "utf8",
  ),
) as { request: { params: { address: string } }; response: { result: Output[] } };

const ADDRESS = fixture.request.params.address;
const NODE = "http://127.0.0.1:14005";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function requestUrl(input: string | URL | Request): string {
  return typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
}

function nodeFetch(result: readonly unknown[]) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(requestUrl(input));
    if (url.origin !== NODE) throw new Error(`unexpected host ${url.host}`);
    const body = JSON.parse(String(init?.body)) as {
      method: string;
      params: Record<string, unknown>;
    };
    expect(body.method).toBe("get_unspent_txouts");
    expect(body.params).toEqual({ address: ADDRESS, unconfirmed: true });
    return jsonResponse({ jsonrpc: "2.0", id: "1", result });
  });
}

function testnetClient(fetch: typeof globalThis.fetch) {
  return new DogepartyQueryClient({ network: "testnet", nodeUrls: [NODE], fetch });
}

describe("Dogeparty native balance from the node", () => {
  it("defaults to no external sources off mainnet", () => {
    expect(testnetClient(nodeFetch([])).nativeBalanceSources).toEqual([]);
  });

  it("sums the recorded unspent outputs without asking mainnet services", async () => {
    const fetch = nodeFetch(fixture.response.result);
    const total = fixture.response.result.reduce((sum, row) => sum + BigInt(row.value as number), 0n);
    const confirmed = fixture.response.result
      .filter((row) => row.confirmations > 0)
      .reduce((sum, row) => sum + BigInt(row.value as number), 0n);

    const balance = await testnetClient(fetch).getNativeBalance({ address: ADDRESS });

    expect(balance.quantityKoinu).toBe(total.toString());
    expect(balance.confirmedKoinu).toBe(confirmed.toString());
    expect(balance.unconfirmedKoinu).toBe((total - confirmed).toString());
    expect(balance.source).toBe("dogeparty-node");
    const hosts = fetch.mock.calls.map(([input]) => new URL(requestUrl(input)).host);
    expect(hosts).toEqual(hosts.map(() => "127.0.0.1:14005"));
    expect(hosts.join(" ")).not.toMatch(/blockcypher|dogechain|api1\.dogeparty\.net/);
  });

  it("splits confirmed and unconfirmed outputs", async () => {
    const balance = await testnetClient(
      nodeFetch([
        { value: 700, confirmations: 3 },
        { value: 50, confirmations: 0 },
      ]),
    ).getNativeBalance({ address: ADDRESS });

    expect(balance).toMatchObject({
      confirmedKoinu: "700",
      unconfirmedKoinu: "50",
      quantityKoinu: "750",
      quantity: "0.00000750",
    });
  });

  it("rejects a fractional output value", async () => {
    const fetch = nodeFetch([{ value: 1.5, confirmations: 2 }]);

    await expect(testnetClient(fetch).getNativeBalance({ address: ADDRESS })).rejects.toBeInstanceOf(
      DogepartyQueryError,
    );
    await expect(testnetClient(fetch).getNativeBalance({ address: ADDRESS })).rejects.toThrow(
      "unrecognized unspent output",
    );
  });

  it("keeps the default sources on mainnet and never calls the node", async () => {
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(requestUrl(input));
      if (url.hostname !== "api.blockcypher.com") throw new Error(`unexpected host ${url.host}`);
      expect(init?.method).toBeUndefined();
      return jsonResponse({ balance: 300, unconfirmed_balance: 20 });
    });
    const client = new DogepartyQueryClient({ nodeUrls: [NODE], fetch });

    await expect(client.getNativeBalance({ address: ADDRESS })).resolves.toMatchObject({
      quantityKoinu: "320",
      source: "blockcypher",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls.some(([input]) => requestUrl(input).startsWith(NODE))).toBe(false);
  });
});
