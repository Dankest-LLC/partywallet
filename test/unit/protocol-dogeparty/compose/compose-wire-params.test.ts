import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  DogepartyComposeClient,
  DogepartyComposeError,
} from "../../../../packages/protocol-dogeparty/src/compose";
import {
  DOGEPARTY_COMMON_ARGS,
  DOGEPARTY_COMPOSE_SIGNATURES,
  dogepartyWireParams,
} from "../../../../packages/protocol-dogeparty/src/composeParams";
import { DogepartyRpcError } from "../../../../packages/protocol-dogeparty/src/rpc";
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

const hostExtras = {
  change_address: "change-address",
  sat_per_vbyte: "10",
  no_dispense: true,
  unknown_key: "x",
};

type Case = {
  readonly action: string;
  readonly rpcMethod: string;
  readonly params: Record<string, unknown>;
  readonly extras: Record<string, unknown>;
};

const cases: readonly Case[] = [
  {
    action: "send",
    rpcMethod: "send",
    params: { source: "s", destination: "d", asset: "XDOGE", quantity: 5, memo: "hi" },
    extras: {},
  },
  {
    action: "mpma",
    rpcMethod: "send",
    params: { source: "s", assets: "A,B", destinations: "d1,d2", quantities: "1,2" },
    extras: {},
  },
  {
    action: "dispense",
    rpcMethod: "send",
    params: { source: "s", dispenser: "d", quantity: 5 },
    extras: {},
  },
  {
    action: "bet",
    rpcMethod: "bet",
    params: {
      source: "s",
      feed_address: "f",
      bet_type: 0,
      deadline: 10,
      wager_quantity: 5,
      counterwager_quantity: 5,
      target_value: 0,
      leverage: 5040,
      expiration: 100,
    },
    extras: { quantity: 5, timestamp: 1, oracle_address: "o" },
  },
  {
    action: "burn",
    rpcMethod: "burn",
    params: { source: "s", quantity: 5, overburn: false },
    extras: {},
  },
  {
    action: "broadcast",
    rpcMethod: "broadcast",
    params: { source: "s", timestamp: 1, value: 0, fee_fraction: 0, text: "t" },
    extras: {},
  },
  {
    action: "destroy",
    rpcMethod: "destroy",
    params: { source: "s", asset: "XDOGE", quantity: 5, tag: "t" },
    extras: { memo: "m" },
  },
  {
    action: "cancel",
    rpcMethod: "cancel",
    params: { source: "s", offer_hash: "h" },
    extras: { destination: "d" },
  },
  {
    action: "dividend",
    rpcMethod: "dividend",
    params: { source: "s", quantity_per_unit: 5, asset: "XDOGE", dividend_asset: "DOGE" },
    extras: { quantity: 5 },
  },
  {
    action: "dogepay",
    rpcMethod: "dogepay",
    params: { source: "s", order_match_id: "m" },
    extras: { destination: "d" },
  },
  {
    action: "btcpay",
    rpcMethod: "dogepay",
    params: { source: "s", order_match_id: "m" },
    extras: { destination: "d" },
  },
  {
    action: "dispenser",
    rpcMethod: "dispenser",
    params: {
      source: "s",
      asset: "XDOGE",
      give_quantity: 1,
      escrow_quantity: 10,
      mainchainrate: 5,
      status: 0,
      open_address: "o",
      oracle_address: "oracle",
    },
    extras: {},
  },
  {
    action: "issuance",
    rpcMethod: "issuance",
    params: {
      source: "s",
      transfer_destination: "t",
      asset: "XDOGE",
      quantity: 5,
      divisible: true,
      lock: false,
      reset: false,
      description: "d",
    },
    extras: {},
  },
  {
    action: "order",
    rpcMethod: "order",
    params: {
      source: "s",
      give_asset: "XDOGE",
      give_quantity: 5,
      get_asset: "DOGE",
      get_quantity: 5,
      expiration: 100,
      fee_required: 0,
    },
    extras: { asset: "XDOGE", quantity: 5 },
  },
  {
    action: "rps",
    rpcMethod: "rps",
    params: { source: "s", possible_moves: 3, wager: 5, move_random_hash: "h", expiration: 100 },
    extras: {},
  },
  {
    action: "rpsresolve",
    rpcMethod: "rpsresolve",
    params: { source: "s", move: 1, random: "r", rps_match_id: "m" },
    extras: {},
  },
  {
    action: "sweep",
    rpcMethod: "sweep",
    params: { source: "s", destination: "d", flags: 1, memo: "m" },
    extras: {},
  },
];

function recordingRpc(): { rpc: DogepartyRpcClient; calls: { method: string; params: Record<string, unknown> }[] } {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const rpc = {
    call: vi.fn(async (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params });
      return method === "getrawtransaction" ? { hex: previousTransaction } : createResult;
    }),
  } as unknown as DogepartyRpcClient;
  return { rpc, calls };
}

describe("dogepartyWireParams", () => {
  it("lists the 21 common args", () => {
    expect(new Set(DOGEPARTY_COMMON_ARGS).size).toBe(21);
  });

  it("keeps signature and common keys and drops the rest", () => {
    expect(
      dogepartyWireParams("cancel", {
        source: "s",
        offer_hash: "h",
        fee: 1,
        destination: "d",
        change_address: "c",
      }),
    ).toEqual({ source: "s", offer_hash: "h", fee: 1 });
  });

  it("keeps only common args for an unknown method", () => {
    expect(dogepartyWireParams("nope", { source: "s", fee: 1, encoding: "auto" })).toEqual({
      fee: 1,
      encoding: "auto",
    });
    expect(dogepartyWireParams("toString", { source: "s", fee: 1 })).toEqual({ fee: 1 });
  });
});

describe("DogepartyComposeClient wire params", () => {
  it.each(cases)("sends $action to create_$rpcMethod with accepted keys only", async (entry) => {
    const { rpc, calls } = recordingRpc();
    const client = new DogepartyComposeClient({ rpc });
    const method = (client as unknown as Record<
      string,
      (params: Record<string, unknown>) => Promise<unknown>
    >)[entry.action];

    await method.call(client, { ...entry.params, ...hostExtras, ...entry.extras });

    const create = calls.filter(({ method: name }) => name.startsWith("create_"));
    expect(create).toHaveLength(1);
    expect(create[0].method).toBe(`create_${entry.rpcMethod}`);
    const allowed = new Set([
      ...DOGEPARTY_COMMON_ARGS,
      ...DOGEPARTY_COMPOSE_SIGNATURES[entry.rpcMethod],
    ]);
    const stray = Object.keys(create[0].params).filter((key) => !allowed.has(key));
    expect(stray).toEqual([]);
    for (const key of Object.keys({ ...hostExtras, ...entry.extras })) {
      if (!DOGEPARTY_COMPOSE_SIGNATURES[entry.rpcMethod].includes(key)) {
        expect(create[0].params).not.toHaveProperty(key);
      }
    }
    expect(create[0].params).toHaveProperty("source", "s");
    expect(create[0].params).toMatchObject({ encoding: "auto", extended_tx_info: true });
  });

  it("keeps the signature keys the caller supplied", async () => {
    const { rpc, calls } = recordingRpc();
    const client = new DogepartyComposeClient({ rpc });

    await client.order({ ...cases.find(({ action }) => action === "order")!.params, ...hostExtras });

    expect(calls[0].params).toMatchObject({
      give_asset: "XDOGE",
      give_quantity: 5,
      get_asset: "DOGE",
      get_quantity: 5,
      expiration: 100,
      fee_required: 0,
    });
  });

  it("exposes the server explanation from a compose RPC refusal", async () => {
    const cause = new DogepartyRpcError("create_sweep returned JSON-RPC error: Server error", {
      method: "create_sweep",
      server: "https://fixture.example",
      status: 200,
      rpcError: {
        code: -32000,
        message: "Server error",
        data: { message: "Insufficient DOGE at address DFixture" },
      },
    });
    const rpc = {
      call: vi.fn(async () => { throw cause; }),
    } as unknown as DogepartyRpcClient;

    const error = await new DogepartyComposeClient({ rpc })
      .sweep({ source: "s", destination: "d", flags: 1 })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DogepartyComposeError);
    expect(error).toMatchObject({
      name: "DogepartyComposeError",
      message: "Insufficient DOGE at address DFixture",
      method: "create_sweep",
      server: "https://fixture.example",
      status: 200,
    });
  });
});
