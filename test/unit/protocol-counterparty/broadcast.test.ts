import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyBroadcastClient,
  CounterpartyBroadcastError,
} from "../../../packages/protocol-counterparty/src/broadcast";

const SERVERS = ["https://primary.example/", "https://secondary.example"];
const TXID = "a".repeat(64);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function inputUrl(input: string | URL | Request): string {
  return input instanceof Request ? input.url : String(input);
}

describe("CounterpartyBroadcastClient", () => {
  it("posts signedhex and fires onBroadcast with exactly the journal values", async () => {
    const spent = ["funding:0", "funding:2"];
    const change = { vout: 1, value: 42_000 };
    const onBroadcast = vi.fn();
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(inputUrl(input)).toBe(
        "https://primary.example/v2/bitcoin/transactions",
      );
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      });
      expect(String(init?.body)).toBe("signedhex=02000000deadbeef");
      return jsonResponse({ result: TXID });
    });
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
      onBroadcast,
    });

    await expect(
      client.broadcast({
        signedHex: "02000000deadbeef",
        spent,
        change,
      }),
    ).resolves.toBe(TXID);

    expect(onBroadcast).toHaveBeenCalledOnce();
    expect(onBroadcast).toHaveBeenCalledWith({ txid: TXID, spent, change });
    expect(Object.keys(onBroadcast.mock.calls[0][0]).sort()).toEqual([
      "change",
      "spent",
      "txid",
    ]);
  });

  it("fails over after a network error", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError("connection refused"))
      .mockResolvedValueOnce(jsonResponse({ result: TXID }));
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
    });

    await expect(
      client.broadcast({ signedHex: "00", spent: [], change: null }),
    ).resolves.toBe(TXID);
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).origin)).toEqual([
      "https://primary.example",
      "https://secondary.example",
    ]);
  });

  it("fails over after a 5xx response", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "backend unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse({ result: TXID }));
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
    });

    await expect(
      client.broadcast({ signedHex: "00", spent: [], change: null }),
    ).resolves.toBe(TXID);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not fail over after a transaction refusal", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({ error: "transaction rejected" }, 400),
    );
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
    });

    await expect(
      client.broadcast({ signedHex: "00", spent: [], change: null }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CounterpartyBroadcastError>>({
        name: "CounterpartyBroadcastError",
        message: "transaction rejected",
        status: 400,
        server: SERVERS[0].slice(0, -1),
      }),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
