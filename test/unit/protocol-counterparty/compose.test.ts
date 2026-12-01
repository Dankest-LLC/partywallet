import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { COMPOSE_ACTIONS } from "../../../packages/protocol-api/src";
import {
  COUNTERPARTY_COMPOSE_ACTIONS,
  CounterpartyComposeClient,
  type CounterpartyComposeAction,
  type CounterpartyEncoding,
} from "../../../packages/protocol-counterparty/src/compose";
import {
  CounterpartyComposeError,
  parseCounterpartyError,
} from "../../../packages/protocol-counterparty/src/errors";

type ComposeFixture = {
  action: CounterpartyComposeAction;
  source: string;
  request: {
    scope: "address" | "utxo";
    source: string;
    params: Record<string, unknown>;
  };
  response: {
    result?: Record<string, unknown> & {
      rawtransaction?: string;
      params?: Record<string, unknown>;
      name?: string;
    };
    error?: unknown;
  };
};

type SuccessfulComposeFixture = ComposeFixture & {
  response: {
    result: Record<string, unknown> & {
      rawtransaction: string;
      params: Record<string, unknown>;
      name: string;
    };
  };
};

const fixtures = COUNTERPARTY_COMPOSE_ACTIONS.map((action) => ({
  action,
  ...(JSON.parse(
    readFileSync(
      new URL(`../../fixtures/counterparty/compose/${action}.json`, import.meta.url),
      "utf8",
    ),
  ) as Omit<ComposeFixture, "action">),
}));
const successfulFixtures = fixtures.filter(
  (fixture): fixture is SuccessfulComposeFixture =>
    typeof fixture.response.result?.rawtransaction === "string",
);

const SERVERS = ["https://primary.example", "https://secondary.example"];
const PUBLIC_KEY =
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function inputUrl(input: string | URL | Request): string {
  return input instanceof Request ? input.url : String(input);
}

function createClient(
  fetch: typeof globalThis.fetch,
  encoding: CounterpartyEncoding = "opreturn",
  servers: readonly string[] = SERVERS,
) {
  return new CounterpartyComposeClient({
    servers,
    signer: { kind: "software", publicKey: PUBLIC_KEY, encoding },
    fetch,
  });
}

function callFixture(
  client: CounterpartyComposeClient,
  fixture: ComposeFixture,
) {
  const method = client[fixture.action] as unknown as (
    params: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
  const scopeParam = { [fixture.request.scope]: fixture.request.source };
  const callerParams = Object.fromEntries(
    Object.entries(fixture.request.params).filter(
      ([key]) => !["encoding", "multisig_pubkey", "verbose"].includes(key),
    ),
  );
  return method.call(client, { ...scopeParam, ...callerParams });
}

describe("CounterpartyComposeClient", () => {
  it("has one recorded fixture and typed method for every Counterparty action", () => {
    expect(COUNTERPARTY_COMPOSE_ACTIONS).toBe(COMPOSE_ACTIONS);
    expect(fixtures.map(({ action }) => action)).toEqual(
      COMPOSE_ACTIONS,
    );
    expect(
      COMPOSE_ACTIONS.every(
        (action) => typeof CounterpartyComposeClient.prototype[action] === "function",
      ),
    ).toBe(true);
  });

  it("uses API recordings with distinct real transaction bodies", () => {
    for (const fixture of fixtures) {
      expect(fixture.source).toBe("https://cp20-api.tokenscan.io:14001");
      expect(Object.keys(fixture).sort()).toEqual([
        "action",
        "request",
        "response",
        "source",
      ]);
      expect(
        typeof fixture.response.result?.rawtransaction === "string" ||
          Object.hasOwn(fixture.response, "error"),
      ).toBe(true);
    }

    const rawTransactions = successfulFixtures.map(
      ({ response }) => response.result.rawtransaction,
    );
    expect(rawTransactions.length).toBeGreaterThanOrEqual(5);
    expect(new Set(rawTransactions).size).toBe(rawTransactions.length);
  });

  it.each(successfulFixtures)("replays the $action recording", async (fixture) => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(inputUrl(input));
      const scopePlural = fixture.request.scope === "utxo" ? "utxos" : "addresses";
      const encodedSource = encodeURIComponent(fixture.request.source);
      expect(url.origin).toBe(fixture.source);
      expect(url.pathname).toBe(
        `/v2/${scopePlural}/${encodedSource}/compose/${fixture.action}`,
      );
      expect(url.searchParams.get("verbose")).toBe("true");
      expect(url.searchParams.get("encoding")).toBe("opreturn");
      expect(url.searchParams.get("multisig_pubkey")).toBe(PUBLIC_KEY);

      for (const [key, value] of Object.entries(fixture.request.params)) {
        if (Array.isArray(value)) {
          expect(url.searchParams.getAll(key)).toEqual(value.map(String));
        } else {
          expect(url.searchParams.get(key)).toBe(String(value));
        }
      }
      return jsonResponse(fixture.response);
    });
    const client = createClient(fetch, "opreturn", [fixture.source]);

    const result = await callFixture(client, fixture);

    expect(result).toMatchObject({
      rawtransaction: fixture.response.result.rawtransaction,
      psbt: fixture.response.result.psbt,
      params: fixture.response.result.params,
      name: fixture.response.result.name,
      decoded: {
        action: fixture.action,
        params: fixture.response.result.params,
      },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("takes fee and pending-journal UTXO values directly from the caller", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(inputUrl(input));
      expect(url.searchParams.get("sat_per_vbyte")).toBe("12.5");
      expect(url.searchParams.get("exclude_utxos")).toBe("excluded:1");
      expect(url.searchParams.get("inputs_set")).toBe("selected:2");
      return jsonResponse(fixtures.find(({ action }) => action === "send")!.response);
    });
    const client = createClient(fetch);

    await client.send({
      address: "source",
      destination: "destination",
      asset: "XCP",
      quantity: 1n,
      sat_per_vbyte: 12.5,
      exclude_utxos: "excluded:1",
      inputs_set: "selected:2",
    });
  });

  it("gets transport-owned params from signer context", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(inputUrl(input));
      expect(url.searchParams.get("verbose")).toBe("true");
      expect(url.searchParams.get("encoding")).toBe("multisig");
      expect(url.searchParams.get("multisig_pubkey")).toBe(PUBLIC_KEY);
      return jsonResponse(fixtures.find(({ action }) => action === "broadcast")!.response);
    });
    const client = createClient(fetch, "multisig");

    await client.broadcast({
      address: "source",
      verbose: false,
      encoding: "taproot",
      multisig_pubkey: "caller-value",
    } as never);
  });

  it("selects the first supported encoding in the active signer's descriptor row", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(inputUrl(input));
      expect(url.searchParams.get("encoding")).toBe("multisig");
      return jsonResponse(fixtures.find(({ action }) => action === "broadcast")!.response);
    });
    const client = new CounterpartyComposeClient({
      servers: SERVERS,
      signer: { kind: "software", publicKey: PUBLIC_KEY },
      encodingSupport: {
        software: {
          opreturn: "unsupported",
          multisig: "supported",
          taproot: "unmeasured",
        },
        trezor: {
          opreturn: "unmeasured",
          multisig: "unmeasured",
          taproot: "unmeasured",
        },
        ledger: {
          opreturn: "unmeasured",
          multisig: "unmeasured",
          taproot: "unmeasured",
        },
      },
      fetch,
    });

    await client.broadcast({ address: "source" });
  });

  it("fails over in order on network errors and 5xx responses", async () => {
    const fixture = fixtures.find(({ action }) => action === "send")!;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError("connection refused"))
      .mockResolvedValueOnce(jsonResponse(fixture.response));
    const client = createClient(fetch);

    await expect(callFixture(client, fixture)).resolves.toMatchObject({
      name: "send",
    });
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).origin)).toEqual(
      SERVERS,
    );

    fetch.mockReset();
    fetch
      .mockResolvedValueOnce(jsonResponse({ error: "temporary" }, 503))
      .mockResolvedValueOnce(jsonResponse(fixture.response));
    await expect(callFixture(client, fixture)).resolves.toMatchObject({
      name: "send",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not fail over on a 4xx compose refusal", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({ error: "['ComposeError', 'bad destination']" }, 400),
    );
    const client = createClient(fetch);

    await expect(
      client.send({
        address: "source",
        destination: "bad",
        asset: "XCP",
        quantity: 1,
      }),
    ).rejects.toMatchObject({
      name: "CounterpartyComposeError",
      message: "ComposeError",
      detail: "bad destination",
      status: 400,
      server: SERVERS[0],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reports the final server error after all failover targets fail", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "first" }, 502))
      .mockResolvedValueOnce(
        jsonResponse({ error: "['BackendError', 'second server']" }, 500),
      );
    const client = createClient(fetch);

    await expect(client.broadcast({ address: "source" })).rejects.toMatchObject({
      message: "BackendError",
      detail: "second server",
      status: 500,
      server: SERVERS[1],
    });
  });
});

describe("parseCounterpartyError", () => {
  it("parses Python single- and double-quoted list strings", () => {
    expect(parseCounterpartyError("['ComposeError', 'not enough BTC']")).toEqual({
      message: "ComposeError",
      detail: "not enough BTC",
    });
    expect(
      parseCounterpartyError('["ComposeError", "line one\\nline two"]'),
    ).toEqual({
      message: "ComposeError",
      detail: "line one\nline two",
    });
  });

  it("preserves ordinary API errors and exposes a concrete error class", () => {
    expect(parseCounterpartyError({ error: "plain refusal" })).toEqual({
      message: "plain refusal",
      detail: "",
    });
    expect(
      new CounterpartyComposeError({ message: "failure", detail: "reason" }),
    ).toMatchObject({ message: "failure", detail: "reason" });
  });
});
