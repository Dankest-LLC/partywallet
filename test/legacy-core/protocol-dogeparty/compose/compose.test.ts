import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  createProtocolFee,
  protocolFeeAmount,
} from "../../../../packages/core/src/fees/index.js";
import {
  DOGEPARTY_COMPOSE_ACTIONS,
  DogepartyComposeClient,
  type DogepartyComposeAction,
} from "../../../../packages/protocol-dogeparty/src/compose";
import {
  DogepartyRpcClient,
  DogepartyRpcError,
} from "../../../../packages/protocol-dogeparty/src/rpc";
import { CapabilityError } from "../../../../packages/protocol-api/src";

type Fixture = {
  schemaVersion: number;
  name: string;
  request: {
    jsonrpc: string;
    id: string;
    method: string;
    params: Record<string, unknown>;
  };
  response: {
    result: unknown;
    id: string;
    jsonrpc: string;
  };
};

const fixtureDirectory = new URL("../../../fixtures/dogeparty/", import.meta.url);
const fixtureFiles = readdirSync(fixtureDirectory)
  .filter((file) => file.endsWith(".json"))
  .sort();
const fixtures = fixtureFiles.map((file) =>
  JSON.parse(readFileSync(new URL(file, fixtureDirectory), "utf8")) as Fixture,
);
const createFixtures = fixtures.filter(({ request }) => request.method.startsWith("create_"));
const previousTransaction = (
  fixtures.find(({ name }) => name === "getrawtransaction-order")!.response.result as {
    hex: string;
  }
).hex;

const commonKeys = new Set([
  "allow_unconfirmed_inputs",
  "disable_utxo_locks",
  "encoding",
  "extended_tx_info",
  "fee",
  "multisig_dust_size",
  "regular_dust_size",
]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function requestBody(init?: RequestInit): Fixture["request"] {
  return JSON.parse(String(init?.body)) as Fixture["request"];
}

function fixtureParams(fixture: Fixture): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fixture.request.params).filter(([key]) => !commonKeys.has(key)),
  );
}

function readCompact(bytes: Uint8Array, cursor: { value: number }): number {
  const prefix = bytes[cursor.value++];
  if (prefix < 0xfd) return prefix;
  const length = prefix === 0xfd ? 2 : prefix === 0xfe ? 4 : 8;
  let value = 0;
  for (let index = 0; index < length; index += 1) {
    value += bytes[cursor.value + index] * 2 ** (index * 8);
  }
  cursor.value += length;
  return value;
}

function firstNonWitnessUtxo(psbt: string): string {
  const bytes = Uint8Array.from(psbt.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  expect(Array.from(bytes.subarray(0, 5))).toEqual([0x70, 0x73, 0x62, 0x74, 0xff]);
  const cursor = { value: 5 };
  while (readCompact(bytes, cursor) !== 0) {
    const keyLength = bytes[cursor.value - 1];
    cursor.value += keyLength;
    const valueLength = readCompact(bytes, cursor);
    cursor.value += valueLength;
  }
  const keyLength = readCompact(bytes, cursor);
  const key = bytes.subarray(cursor.value, cursor.value + keyLength);
  cursor.value += keyLength;
  const valueLength = readCompact(bytes, cursor);
  const value = bytes.subarray(cursor.value, cursor.value + valueLength);
  expect(Array.from(key)).toEqual([0]);
  return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function replayComposeFetch() {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    void input;
    const body = requestBody(init);
    if (body.method === "getrawtransaction") {
      return jsonResponse({ jsonrpc: "2.0", id: body.id, result: { hex: previousTransaction } });
    }
    const fixture = createFixtures.find(({ request }) => request.method === body.method);
    if (!fixture) return jsonResponse({ error: `No fixture for ${body.method}` }, 400);
    expect(body.params).toEqual(fixture.request.params);
    return jsonResponse({ ...fixture.response, id: body.id });
  });
}

describe("DogepartyRpcClient fixture replay", () => {
  it("replays every recorded Dogeparty request and response", async () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(21);
    const responses = new Map(fixtures.map((fixture) => [fixture.request.id, fixture.response]));
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      void input;
      const body = requestBody(init);
      const response = responses.get(String(body.id));
      if (!response || JSON.stringify(body) !== JSON.stringify(
        fixtures.find(({ request }) => request.id === body.id)!.request,
      )) {
        return jsonResponse({ error: "unexpected fixture request" }, 400);
      }
      return jsonResponse(response);
    });
    const client = new DogepartyRpcClient({ servers: ["https://fixture.example"], fetch });

    for (const fixture of fixtures) {
      await expect(
        client.call(fixture.request.method, fixture.request.params, fixture.request.id),
      ).resolves.toEqual(fixture.response.result);
    }
    expect(fetch).toHaveBeenCalledTimes(21);
  });

  it("fails over on network and 5xx errors but not deterministic RPC errors", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(jsonResponse({ result: true }, 503))
      .mockResolvedValueOnce(jsonResponse({ jsonrpc: "2.0", id: "x", result: "ready" }));
    const client = new DogepartyRpcClient({
      servers: ["https://one.example", "https://two.example", "https://three.example"],
      fetch,
    });
    await expect(client.call("get_running_info", {}, "x")).resolves.toBe("ready");
    expect(fetch).toHaveBeenCalledTimes(3);

    const refusedFetch = vi.fn(async () => jsonResponse({ error: { message: "bad params" } }));
    const refused = new DogepartyRpcClient({
      servers: ["https://one.example", "https://two.example"],
      fetch: refusedFetch,
    });
    await expect(refused.call("create_send")).rejects.toBeInstanceOf(DogepartyRpcError);
    expect(refusedFetch).toHaveBeenCalledTimes(1);
  });
});

describe("DogepartyComposeClient", () => {
  it("preserves protocol-specific fee units and provenance", () => {
    const fee = createProtocolFee({ amount: 1_000_000, unit: "koinu", source: "node-rate" });
    expect(fee).toEqual({ amount: 1_000_000n, unit: "koinu", source: "node-rate" });
    expect(protocolFeeAmount(fee, "koinu")).toBe(1_000_000n);
    expect(() => protocolFeeAmount(fee, "sat/vB")).toThrow("unit must be sat/vB");
  });

  it("implements every shared compose action", () => {
    expect(
      DOGEPARTY_COMPOSE_ACTIONS.every(
        (action) => typeof DogepartyComposeClient.prototype[action] === "function",
      ),
    ).toBe(true);
  });

  it.each(createFixtures)("replays $name with DogeWallet compose defaults", async (fixture) => {
    const fetch = replayComposeFetch();
    const client = new DogepartyComposeClient({
      servers: ["https://fixture.example"],
      fetch,
      fee: createProtocolFee({ amount: 1_000_000, unit: "koinu", source: "fixture" }),
    });
    const fixtureAction = fixture.request.method.slice("create_".length);
    const action = (fixtureAction === "dogepay" ? "btcpay" : fixtureAction) as DogepartyComposeAction;
    const method = client[action] as (
      params: Record<string, unknown>,
    ) => Promise<Record<string, unknown>>;

    const result = await method.call(client, fixtureParams(fixture));

    expect(result).toMatchObject({
      name: action,
      rawtransaction: (fixture.response.result as { tx_hex: string }).tx_hex,
      params: fixture.request.params,
      feeQuote: { amount: 1_000_000, unit: "koinu", source: "fixture" },
      decoded: { action, method: fixture.request.method, params: fixture.request.params },
    });
    expect(typeof result.psbt).toBe("string");
    expect(firstNonWitnessUtxo(String(result.psbt))).toBe(previousTransaction);
  });

  it("routes btcpay to create_dogepay", async () => {
    const fixture = createFixtures.find(({ name }) => name === "create-dogepay")!;
    const fetch = replayComposeFetch();
    const client = new DogepartyComposeClient({ servers: ["https://fixture.example"], fetch });

    await client.btcpay(fixtureParams(fixture));

    expect(requestBody(fetch.mock.calls[0][1]).method).toBe("create_dogepay");
  });

  it("accepts a caller fee with explicit koinu unit and source", async () => {
    const fixture = createFixtures.find(({ name }) => name === "create-send")!;
    const client = new DogepartyComposeClient({
      servers: ["https://fixture.example"],
      fetch: replayComposeFetch(),
    });

    const result = await client.send({
      ...fixtureParams(fixture),
      fee: createProtocolFee({ amount: 1_000_000, unit: "koinu", source: "node-rate" }),
    });

    expect(result.params.fee).toBe(1_000_000);
    expect(result.feeQuote).toEqual({ amount: 1_000_000, unit: "koinu", source: "node-rate" });
  });

  it("composes dispense as a native DOGE send", async () => {
    const sendFixture = createFixtures.find(({ name }) => name === "create-send")!;
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      void input;
      const body = requestBody(init);
      if (body.method === "getrawtransaction") {
        return jsonResponse({ jsonrpc: "2.0", id: body.id, result: previousTransaction });
      }
      expect(body.method).toBe("create_send");
      expect(body.params).toMatchObject({
        source: "source-address",
        destination: "dispenser-address",
        asset: "DOGE",
        quantity: 250_000_000,
        encoding: "auto",
        extended_tx_info: true,
      });
      expect(body.params).not.toHaveProperty("dispenser");
      return jsonResponse({ ...sendFixture.response, id: body.id });
    });
    const client = new DogepartyComposeClient({ servers: ["https://fixture.example"], fetch });

    const result = await client.dispense({
      source: "source-address",
      dispenser: "dispenser-address",
      quantity: 250_000_000,
    });

    expect(result.decoded).toMatchObject({ action: "dispense", method: "create_send" });
  });

  it("throws protocol-api CapabilityError for unsupported actions", async () => {
    const client = new DogepartyComposeClient({
      rpc: new DogepartyRpcClient({
        servers: ["https://fixture.example"],
        fetch: vi.fn(),
      }),
    });

    await expect(client.fairmint({ source: "source", asset: "NOPE" }))
      .rejects.toMatchObject({
        name: "CapabilityError",
        capability: "fairmint",
        protocolId: "dogeparty",
      });
    await expect(client.attach({ source: "source" })).rejects.toBeInstanceOf(CapabilityError);
  });
});
