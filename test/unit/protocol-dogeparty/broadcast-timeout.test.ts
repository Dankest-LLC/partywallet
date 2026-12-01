import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DogepartyBroadcastClient,
  DogepartyBroadcastError,
} from "../../../packages/protocol-dogeparty/src/broadcast";
import { dogepartyDescriptor } from "../../../packages/protocol-dogeparty/src/descriptor";

const PRIMARY_EXPLORER = dogepartyDescriptor.explorer.mainnet;
const EXTRA_EXPLORER = "https://secondary.example";
const BLOCKCYPHER = "https://blockcypher.example/v1/doge/main/txs/push";
const TXID = "a".repeat(64);
const TIMEOUT_MS = 20;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function hangUntilAborted(
  signal: AbortSignal | null | undefined,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    void resolve;
    signal?.addEventListener("abort", () => {
      reject(new DOMException("The operation was aborted", "AbortError"));
    });
  });
}

function request(signedHex = "02000000deadbeef") {
  return {
    signedHex,
    source: "DPartyWalletSource",
    spent: [{ txid: "b".repeat(64), vout: 0 }],
    change: [],
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("DogepartyBroadcastClient timeouts", () => {
  it("fails over after the primary explorer times out and journals once", async () => {
    vi.useFakeTimers();
    const pendingJournal = { recordBroadcast: vi.fn() };
    const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
      void input;
      if (fetch.mock.calls.length === 1) {
        return hangUntilAborted(init?.signal);
      }
      return Promise.resolve(jsonResponse({ tx_hash: TXID }));
    });
    const client = new DogepartyBroadcastClient({
      explorerUrls: [EXTRA_EXPLORER],
      blockcypherUrl: BLOCKCYPHER,
      fetch,
      pendingJournal,
      timeoutMs: TIMEOUT_MS,
    });

    const result = client.broadcast(request());
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    await expect(result).resolves.toBe(TXID);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(pendingJournal.recordBroadcast).toHaveBeenCalledOnce();
    expect(pendingJournal.recordBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({ txid: TXID }),
    );
  });

  it("reports one timed-out attempt per tier and does not journal", async () => {
    vi.useFakeTimers();
    const pendingJournal = { recordBroadcast: vi.fn() };
    const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
      void input;
      return hangUntilAborted(init?.signal);
    });
    const client = new DogepartyBroadcastClient({
      explorerUrls: [EXTRA_EXPLORER],
      blockcypherUrl: BLOCKCYPHER,
      fetch,
      pendingJournal,
      timeoutMs: TIMEOUT_MS,
    });

    const outcome = client
      .broadcast(request())
      .catch((cause: unknown) => cause as DogepartyBroadcastError);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    const error = await outcome;
    expect(error).toBeInstanceOf(DogepartyBroadcastError);
    expect(error.attempts).toHaveLength(3);
    expect(error.attempts).toEqual([
      {
        tier: "explorer",
        url: `${EXTRA_EXPLORER}/api/send_tx`,
        cause: expect.objectContaining({
          message: `timed out after ${TIMEOUT_MS} ms`,
        }),
      },
      {
        tier: "explorer",
        url: `${PRIMARY_EXPLORER}/api/send_tx`,
        cause: expect.objectContaining({
          message: `timed out after ${TIMEOUT_MS} ms`,
        }),
      },
      {
        tier: "blockcypher",
        url: BLOCKCYPHER,
        cause: expect.objectContaining({
          message: `timed out after ${TIMEOUT_MS} ms`,
        }),
      },
    ]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(pendingJournal.recordBroadcast).not.toHaveBeenCalled();
  });

  it("rejects a zero timeout", () => {
    expect(() => new DogepartyBroadcastClient({ timeoutMs: 0 })).toThrow(
      TypeError,
    );
  });
});

describe("DogepartyBroadcastClient signed hex validation", () => {
  it.each(["0x00", "abc", " 00"])(
    "rejects malformed signed hex %j before fetching",
    async (signedHex) => {
      const fetch = vi.fn<typeof globalThis.fetch>();
      const client = new DogepartyBroadcastClient({ fetch });

      await expect(client.broadcast(request(signedHex))).rejects.toEqual(
        new TypeError("signedHex must be non-empty even-length hexadecimal"),
      );
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});
