import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  type NativeBalanceSource,
} from "../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "D8VpjEDHqYPMSvJZKcKrKC7ZocsuJgvC8B";

function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../../fixtures/dogeparty/${name}.json`, import.meta.url), "utf8"),
  );
}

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
    name: "Trezor Blockbook v2",
    source: { id: "trezor-blockbook", baseUrl: "https://blockbook.example" },
    response: fixture("native-balance-trezor-blockbook-v2"),
    confirmedKoinu: "1250000000",
    unconfirmedKoinu: "25000000",
    quantityKoinu: "1275000000",
    quantity: "12.75000000",
  },
  {
    name: "SoChain v3",
    source: { id: "sochain", baseUrl: "https://sochain.example/api/v3" },
    response: fixture("native-balance-sochain-v3"),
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
