import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  DogepartyComposeClient,
  type DogepartyComposeClientOptions,
} from "../../../../packages/protocol-dogeparty/src/compose";
import type { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";

const fixtureDirectory = new URL("../../../fixtures/dogeparty/", import.meta.url);

function fixtureResult(name: string): unknown {
  const fixture = JSON.parse(readFileSync(new URL(`${name}.json`, fixtureDirectory), "utf8")) as {
    response: { result: unknown };
  };
  return fixture.response.result;
}

const createResult = fixtureResult("create-send");
const previousTransaction = (fixtureResult("getrawtransaction-order") as { hex: string }).hex;
const publicKey = "03" + "ab".repeat(32);

const broadcastParams = { source: "s", timestamp: 1, value: 0, fee_fraction: 0, text: "t" };
const issuanceParams = {
  source: "s",
  asset: "XDOGE",
  quantity: 5,
  divisible: true,
  description: "d",
};

function recordingRpc(): {
  rpc: DogepartyRpcClient;
  create: () => { method: string; params: Record<string, unknown> }[];
} {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const rpc = {
    call: vi.fn(async (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params });
      return method === "getrawtransaction" ? { hex: previousTransaction } : createResult;
    }),
  } as unknown as DogepartyRpcClient;
  return { rpc, create: () => calls.filter(({ method }) => method.startsWith("create_")) };
}

async function composeBoth(signer: DogepartyComposeClientOptions["signer"]) {
  const { rpc, create } = recordingRpc();
  const client = new DogepartyComposeClient({ rpc, signer });
  await client.broadcast(broadcastParams);
  await client.issuance(issuanceParams);
  return create();
}

describe("DogepartyComposeClient signer", () => {
  it("sends the public key and auto encoding for a software signer", async () => {
    const create = await composeBoth({ kind: "software", publicKey });

    expect(create.map(({ method }) => method)).toEqual(["create_broadcast", "create_issuance"]);
    for (const { params } of create) {
      expect(params).toMatchObject({ pubkey: publicKey, encoding: "auto" });
    }
  });

  it.each(["trezor", "ledger"] as const)("sends opreturn encoding for a %s signer", async (kind) => {
    const create = await composeBoth({ kind, publicKey });

    expect(create).toHaveLength(2);
    for (const { params } of create) {
      expect(params).toMatchObject({ pubkey: publicKey, encoding: "opreturn" });
    }
  });

  it.each(["trezor", "ledger"] as const)("sends opreturn without a key for a %s signer with none", async (kind) => {
    const create = await composeBoth({ kind });

    for (const { params } of create) {
      expect(params).toMatchObject({ encoding: "opreturn" });
      expect(params).not.toHaveProperty("pubkey");
    }
  });

  it("omits an empty public key", async () => {
    const create = await composeBoth({ kind: "software", publicKey: "  " });

    for (const { params } of create) {
      expect(params).not.toHaveProperty("pubkey");
      expect(params).toMatchObject({ encoding: "auto" });
    }
  });

  it("sends no pubkey and auto encoding without a signer", async () => {
    const create = await composeBoth(undefined);

    expect(create).toHaveLength(2);
    for (const { params } of create) {
      expect(params).not.toHaveProperty("pubkey");
      expect(params).toMatchObject({ encoding: "auto" });
    }
  });
});
