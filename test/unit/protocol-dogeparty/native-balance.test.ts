import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "D8VpjEDHqYPMSvJZKcKrKC7ZocsuJgvC8B";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function client(
  fetch: typeof globalThis.fetch,
  sources = [
    { id: "sochain" as const, baseUrl: "https://sochain.example/api/v3" },
  ],
) {
  return new DogepartyQueryClient({
    nodeUrls: ["https://node.example/rpc"],
    explorerUrls: ["https://explorer.example"],
    nativeBalanceSources: sources,
    fetch,
  });
}

describe("Dogeparty native balances and icons", () => {
  it("converts large SoChain decimals to koinu exactly", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({
        status: "success",
        data: { confirmed: "123456789.12345677", unconfirmed: "0.00000000" },
      }),
    );

    await expect(client(fetch).getNativeBalance({ address: ADDRESS })).resolves.toEqual({
      asset: "DOGE",
      asset_longname: "",
      confirmedKoinu: "12345678912345677",
      quantityKoinu: "12345678912345677",
      quantity: "123456789.12345677",
      source: "sochain",
      unconfirmedKoinu: "0",
    });
  });

  it("adds negative unconfirmed SoChain balances exactly", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({
        status: "success",
        data: { confirmed: "10.00000000", unconfirmed: "-2.50000000" },
      }),
    );

    await expect(client(fetch).getNativeBalance({ address: ADDRESS })).resolves.toMatchObject({
      quantityKoinu: "750000000",
      quantity: "7.50000000",
    });
  });

  it("falls back to SoChain when the node fails", async () => {
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.method === "POST") throw new TypeError("node offline");
      return jsonResponse({
        status: "success",
        data: { confirmed: "2.00000000", unconfirmed: "0.00000000" },
      });
    });
    const sources = [
      { id: "sochain" as const, baseUrl: "https://sochain.example/api/v3" },
    ];

    await expect(
      client(fetch, sources).getNativeBalance({ address: ADDRESS }),
    ).resolves.toMatchObject({
      quantityKoinu: "200000000",
      source: "sochain",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      method: "get_unspent_txouts",
      params: { address: ADDRESS, unconfirmed: true },
    });
    expect(String(fetch.mock.calls[1][0])).toBe(
      `https://sochain.example/api/v3/balance/DOGE/${ADDRESS}`,
    );
  });

  it("reads omitted Blockbook zero fields as zero", async () => {
    const fetch = vi.fn(async () => jsonResponse({ address: ADDRESS, unconfirmedTxs: 0, txs: 0 }));
    const sources = [
      { id: "trezor-blockbook" as const, baseUrl: "https://blockbook.example" },
    ];

    await expect(client(fetch, sources).getNativeBalance({ address: ADDRESS })).resolves.toMatchObject({
      confirmedKoinu: "0",
      quantityKoinu: "0",
      source: "trezor-blockbook",
      unconfirmedKoinu: "0",
    });
  });

  it("rejects numeric SoChain amounts before they can lose precision", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({ status: "success", data: { confirmed: 1.5, unconfirmed: 0 } }),
    );

    await expect(client(fetch).getNativeBalance({ address: ADDRESS })).rejects.toThrow(
      "Native DOGE balance request failed",
    );
  });

  it("returns icon bytes with the response content type", async () => {
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const fetch = vi.fn(async () =>
      new Response(bytes, { headers: { "content-type": "image/png" } }),
    );

    await expect(client(fetch).getAssetIcon({ asset: "XDP" })).resolves.toEqual({
      data: bytes,
      contentType: "image/png",
    });
  });
});
