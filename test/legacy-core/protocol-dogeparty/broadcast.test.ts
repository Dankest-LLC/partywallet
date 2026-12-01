import { describe, expect, it, vi } from "vitest";

import { PendingJournal } from "../../../packages/core/src/journal/PendingJournal.js";
import {
  DogepartyBroadcastClient,
  DogepartyBroadcastError,
} from "../../../packages/protocol-dogeparty/src/broadcast";
import { dogepartyDescriptor } from "../../../packages/protocol-dogeparty/src/descriptor";

const PRIMARY_EXPLORER = dogepartyDescriptor.explorer.mainnet;
const EXTRA_EXPLORER = "https://secondary.example";
const BLOCKCYPHER = "https://blockcypher.example/v1/doge/main/txs/push";
const TXID = "a".repeat(64);
const SPENT_TXID = "b".repeat(64);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function request() {
  return {
    signedHex: "02000000deadbeef",
    source: "DPartyWalletSource",
    action: "send",
    send: {
      destination: "DPartyWalletDestination",
      asset: "XDP",
      quantity: "100000000",
    },
    spent: [{ txid: SPENT_TXID, vout: 0 }],
    change: [{ vout: 1, value: 42_000, scriptPubKey: "76a914abcd88ac" }],
  };
}

function harness(fetch: typeof globalThis.fetch) {
  const journal = new PendingJournal({ now: () => "2026-09-24T12:00:00.000Z" });
  return {
    client: new DogepartyBroadcastClient({
      explorerUrls: [EXTRA_EXPLORER],
      blockcypherUrl: BLOCKCYPHER,
      fetch,
      pendingJournal: journal,
    }),
    journal,
  };
}

async function expectJournalEntry(journal: PendingJournal) {
  await expect(journal.list()).resolves.toEqual([
    {
      txid: TXID,
      source: "DPartyWalletSource",
      chain: "dogeparty",
      network: "mainnet",
      action: "send",
      send: {
        destination: "DPartyWalletDestination",
        asset: "XDP",
        quantity: "100000000",
      },
      spent: [{ txid: SPENT_TXID, vout: 0, value: null, scriptPubKey: null }],
      change: [
        {
          txid: TXID,
          vout: 1,
          value: "42000",
          scriptPubKey: "76a914abcd88ac",
        },
      ],
      createdAt: "2026-09-24T12:00:00.000Z",
    },
  ]);
}

describe("DogepartyBroadcastClient", () => {
  it("broadcasts through the first configured explorer and journals the transaction", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ tx_hash: TXID }),
    );
    const { client, journal } = harness(fetch);

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(
      `${EXTRA_EXPLORER}/api/send_tx`,
      expect.objectContaining({
        method: "POST",
        body: expect.any(URLSearchParams),
      }),
    );
    expect(String(fetch.mock.calls[0][1]?.body)).toBe("tx_hex=02000000deadbeef");
    await expectJournalEntry(journal);
  });

  it("fails over to the default explorer and journals the transaction", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse({ tx_hash: TXID }));
    const { client, journal } = harness(fetch);

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${EXTRA_EXPLORER}/api/send_tx`,
      `${PRIMARY_EXPLORER}/api/send_tx`,
    ]);
    await expectJournalEntry(journal);
  });

  it("falls back to BlockCypher style broadcasting and journals the transaction", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError("secondary offline"))
      .mockResolvedValueOnce(jsonResponse({ error: "primary unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse({ tx: { hash: TXID } }));
    const { client, journal } = harness(fetch);

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${EXTRA_EXPLORER}/api/send_tx`,
      `${PRIMARY_EXPLORER}/api/send_tx`,
      BLOCKCYPHER,
    ]);
    expect(fetch.mock.calls[2][1]).toEqual({
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({ tx: "02000000deadbeef" }),
      signal: expect.any(AbortSignal),
    });
    await expectJournalEntry(journal);
  });

  it("reports every exhausted tier without creating a journal entry", async () => {
    const fetch = vi.fn(async () => jsonResponse({ error: "rejected" }, 400));
    const { client, journal } = harness(fetch);

    await expect(client.broadcast(request())).rejects.toEqual(
      expect.objectContaining<Partial<DogepartyBroadcastError>>({
        name: "DogepartyBroadcastError",
        message: "Dogeparty broadcast failed",
        attempts: [
          expect.objectContaining({ tier: "explorer", status: 400 }),
          expect.objectContaining({ tier: "explorer", status: 400 }),
          expect.objectContaining({ tier: "blockcypher", status: 400 }),
        ],
      }),
    );
    await expect(journal.list()).resolves.toEqual([]);
  });

  it("defaults to descriptor explorer then BlockCypher and journals success", async () => {
    const journal = new PendingJournal({
      now: () => "2026-09-24T12:00:00.000Z",
    });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse({ tx: { hash: TXID } }));
    const client = new DogepartyBroadcastClient({
      fetch,
      pendingJournal: journal,
    });

    await expect(client.broadcast(request())).resolves.toBe(TXID);

    expect(client.explorerUrls).toEqual([PRIMARY_EXPLORER]);
    expect(client.blockcypherUrl).toBe(
      "https://api.blockcypher.com/v1/doge/main/txs/push",
    );
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${PRIMARY_EXPLORER}/api/send_tx`,
      "https://api.blockcypher.com/v1/doge/main/txs/push",
    ]);
    await expectJournalEntry(journal);
  });

  it("makes no BlockCypher request on testnet without a blockcypherUrl", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "offline" }, 503));
    const client = new DogepartyBroadcastClient({
      network: "testnet",
      fetch,
    });

    await expect(client.broadcast(request())).rejects.toBeInstanceOf(
      DogepartyBroadcastError,
    );
    expect(client.blockcypherUrl).toBeUndefined();
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${dogepartyDescriptor.explorer.testnet}/api/send_tx`,
    ]);
  });
});
