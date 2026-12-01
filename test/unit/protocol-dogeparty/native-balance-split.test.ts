import { describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  type NativeBalanceSource,
} from "../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "D8VpjEDHqYPMSvJZKcKrKC7ZocsuJgvC8B";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

const cases: readonly {
  name: string;
  source: NativeBalanceSource;
  response: unknown;
  confirmedKoinu: string;
  unconfirmedKoinu: string;
  quantityKoinu: string;
  quantity: string;
}[] = [
  {
    name: "blockcypher",
    source: { id: "blockcypher", baseUrl: "https://blockcypher.example" },
    response: { balance: 100_000_001, unconfirmed_balance: -1 },
    confirmedKoinu: "100000001",
    unconfirmedKoinu: "-1",
    quantityKoinu: "100000000",
    quantity: "1.00000000",
  },
  {
    name: "dogechain",
    source: { id: "dogechain", baseUrl: "https://dogechain.example" },
    response: { confirmed_balance: 250_000_000, mempool_balance: 50_000_000 },
    confirmedKoinu: "250000000",
    unconfirmedKoinu: "50000000",
    quantityKoinu: "300000000",
    quantity: "3.00000000",
  },
  {
    name: "dogeparty addrindexrs",
    source: {
      id: "dogeparty-addrindexrs",
      baseUrl: "https://addrindex.example",
    },
    response: [{ confirmed: "123456789.12345677", unconfirmed: "-0.12345677" }],
    confirmedKoinu: "12345678912345677",
    unconfirmedKoinu: "-12345677",
    quantityKoinu: "12345678900000000",
    quantity: "123456789.00000000",
  },
];

describe("Dogeparty native balance splits", () => {
  it.each(cases)("preserves $name confirmed and unconfirmed koinu", async (testCase) => {
    const fetch = vi.fn(async () => jsonResponse(testCase.response));
    const client = new DogepartyQueryClient({
      nodeUrls: ["https://node.example/rpc"],
      explorerUrls: ["https://explorer.example"],
      nativeBalanceSources: [testCase.source],
      fetch,
    });

    const balance = await client.getNativeBalance({ address: ADDRESS });
    const expected = {
      asset: "DOGE",
      asset_longname: "",
      confirmedKoinu: testCase.confirmedKoinu,
      quantity: testCase.quantity,
      quantityKoinu: testCase.quantityKoinu,
      source: testCase.source.id,
      unconfirmedKoinu: testCase.unconfirmedKoinu,
    };

    expect({ ...balance }).toEqual(expected);
    expect(JSON.parse(JSON.stringify(balance))).toEqual(expected);
    expect(Object.getOwnPropertyDescriptor(balance, "confirmedKoinu")).toMatchObject({
      enumerable: true,
    });
    expect(Object.getOwnPropertyDescriptor(balance, "unconfirmedKoinu")).toMatchObject({
      enumerable: true,
    });
    expect(balance.confirmedKoinu).toBe(testCase.confirmedKoinu);
    expect(balance.unconfirmedKoinu).toBe(testCase.unconfirmedKoinu);
    expect(balance.quantityKoinu).toBe(testCase.quantityKoinu);
    expect(balance.quantity).toBe(testCase.quantity);
    expect(
      BigInt(balance.confirmedKoinu) + BigInt(balance.unconfirmedKoinu),
    ).toBe(BigInt(balance.quantityKoinu));
  });
});
