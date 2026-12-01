import { describe, expect, it, vi } from "vitest";

import { PendingJournal } from "../../../packages/core/src/journal/PendingJournal.js";
import {
  DogepartyBroadcastClient,
  DogepartyBroadcastError,
} from "../../../packages/protocol-dogeparty/src/broadcast";

const CORE = "http://127.0.0.1:28335";
const CORE_SECOND = "http://127.0.0.1:28336";
const TXID = "c".repeat(64);
const SIGNED_HEX = "02000000deadbeef";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function request() {
  return {
    signedHex: SIGNED_HEX,
    source: "npartywalletsource",
    action: "send",
    send: null,
    spent: [],
    change: null,
  };
}

function build(
  fetch: typeof globalThis.fetch,
  coreRpcUrls: readonly string[] = [CORE],
) {
  const journal = new PendingJournal({ now: () => "2026-09-24T12:00:00.000Z" });
  const client = new DogepartyBroadcastClient({
    network: "testnet",
    explorerUrls: [],
    descriptorExplorer: false,
    coreRpcUrls,
    fetch,
    pendingJournal: journal,
  });
  return { client, journal };
}

function requestedUrls(fetch: ReturnType<typeof vi.fn>): string[] {
  return fetch.mock.calls.map(([url]) => String(url));
}

describe("DogepartyBroadcastClient core tier", () => {
  it("posts sendrawtransaction with basic auth and journals the txid", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ result: TXID, error: null, id: "x" }),
    );
    const { client, journal } = build(fetch);

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe(CORE);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual(
      expect.objectContaining({ authorization: "Basic cnBjOnJwYw==" }),
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      jsonrpc: "1.0",
      id: expect.any(String),
      method: "sendrawtransaction",
      params: [SIGNED_HEX],
    });
    const entries = await journal.list();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual(
      expect.objectContaining({ txid: TXID, chain: "dogeparty", network: "testnet" }),
    );
  });

  it("sends a custom authorization header", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ result: TXID, error: null }),
    );
    const client = new DogepartyBroadcastClient({
      network: "testnet",
      explorerUrls: [],
      descriptorExplorer: false,
      coreRpcUrls: [CORE],
      coreRpcAuthorization: "Basic Zm9vOmJhcg==",
      fetch,
    });

    await client.broadcast(request());

    expect(fetch.mock.calls[0][1]?.headers).toEqual(
      expect.objectContaining({ authorization: "Basic Zm9vOmJhcg==" }),
    );
  });

  it("fails over from an RPC error to a second core URL", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          { result: null, error: { code: -26, message: "bad-txns" }, id: "x" },
          500,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ result: TXID, error: null, id: "x" }));
    const { client, journal } = build(fetch, [CORE, CORE_SECOND]);

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(requestedUrls(fetch)).toEqual([CORE, CORE_SECOND]);
    await expect(journal.list()).resolves.toHaveLength(1);
  });

  it("treats a 200 response carrying an error object as a failed attempt", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ result: TXID, error: { code: -1, message: "no" } }),
      )
      .mockResolvedValueOnce(jsonResponse({ result: "not-a-txid", error: null }));
    const { client } = build(fetch, [CORE, CORE_SECOND]);

    await expect(client.broadcast(request())).rejects.toBeInstanceOf(
      DogepartyBroadcastError,
    );
  });

  it("lists the core attempts when every tier fails and touches no other host", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ result: null, error: { code: -25, message: "missing inputs" } }, 500),
    );
    const { client, journal } = build(fetch, [CORE, CORE_SECOND]);

    await expect(client.broadcast(request())).rejects.toEqual(
      expect.objectContaining<Partial<DogepartyBroadcastError>>({
        name: "DogepartyBroadcastError",
        attempts: [
          expect.objectContaining({ tier: "core", url: CORE, status: 500 }),
          expect.objectContaining({ tier: "core", url: CORE_SECOND, status: 500 }),
        ],
      }),
    );
    expect(requestedUrls(fetch)).toEqual([CORE, CORE_SECOND]);
    expect(
      requestedUrls(fetch).some((url) => /tokenscan|blockcypher/.test(url)),
    ).toBe(false);
    await expect(journal.list()).resolves.toEqual([]);
  });

  it("skips the descriptor explorer when descriptorExplorer is false", () => {
    const client = new DogepartyBroadcastClient({
      network: "testnet",
      descriptorExplorer: false,
      fetch: vi.fn<typeof globalThis.fetch>(),
    });
    expect(client.explorerUrls).toEqual([]);
    expect(client.blockcypherUrl).toBeUndefined();
  });
});
