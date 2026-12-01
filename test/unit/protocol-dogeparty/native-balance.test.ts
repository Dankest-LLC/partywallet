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
    { id: "dogeparty-addrindexrs" as const, baseUrl: "https://addrindex.example" },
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
  it("converts large addrindexrs decimals to koinu exactly", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse([{ confirmed: "123456789.12345677", unconfirmed: "0" }]),
    );

    await expect(client(fetch).getNativeBalance({ address: ADDRESS })).resolves.toEqual({
      asset: "DOGE",
      asset_longname: "",
      confirmedKoinu: "12345678912345677",
      quantityKoinu: "12345678912345677",
      quantity: "123456789.12345677",
      source: "dogeparty-addrindexrs",
      unconfirmedKoinu: "0",
    });
  });

  it("adds negative unconfirmed addrindexrs balances exactly", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse([{ confirmed: "10", unconfirmed: "-2.5" }]),
    );

    await expect(client(fetch).getNativeBalance({ address: ADDRESS })).resolves.toMatchObject({
      quantityKoinu: "750000000",
      quantity: "7.50000000",
    });
  });

  it("fails over when a koinu source returns a non-integer", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const host = new URL(typeof input === "string" ? input : input.url).hostname;
      if (host === "blockcypher.example") {
        return jsonResponse({ balance: 1.5, unconfirmed_balance: 0 });
      }
      return jsonResponse({ confirmed_balance: 200_000_000, mempool_balance: 0 });
    });
    const sources = [
      { id: "blockcypher" as const, baseUrl: "https://blockcypher.example" },
      { id: "dogechain" as const, baseUrl: "https://dogechain.example" },
    ];

    await expect(
      client(fetch, sources).getNativeBalance({ address: ADDRESS }),
    ).resolves.toMatchObject({
      quantityKoinu: "200000000",
      source: "dogechain",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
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
