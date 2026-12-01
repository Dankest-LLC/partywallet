import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CounterpartyBroadcastClient,
  CounterpartyBroadcastError,
} from "../../../packages/protocol-counterparty/src/broadcast";

const SERVERS = ["https://first.example", "https://second.example"];
const TXID = "b".repeat(64);
const TIMEOUT_MS = 20;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function hangUntilAborted(signal: AbortSignal | null | undefined): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(new DOMException("The operation was aborted", "AbortError"));
    });
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("CounterpartyBroadcastClient timeouts", () => {
  it("fails over after a timeout and fires onBroadcast only for the successful server", async () => {
    vi.useFakeTimers();
    const onBroadcast = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>((_input, init) => {
      if (fetch.mock.calls.length === 1) {
        return hangUntilAborted(init?.signal);
      }
      return Promise.resolve(jsonResponse({ result: TXID }));
    });
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
      onBroadcast,
      timeoutMs: TIMEOUT_MS,
    });

    const result = client.broadcast({
      signedHex: "02000000deadbeef",
      spent: ["funding:0"],
      change: { vout: 1 },
    });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    await expect(result).resolves.toBe(TXID);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(([input]) => new URL(String(input)).origin)).toEqual(
      SERVERS,
    );
    expect(fetch.mock.calls.map(([, init]) => String(init?.body))).toEqual([
      "signedhex=02000000deadbeef",
      "signedhex=02000000deadbeef",
    ]);
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(onBroadcast).toHaveBeenCalledOnce();
    expect(onBroadcast).toHaveBeenCalledWith({
      txid: TXID,
      spent: ["funding:0"],
      change: { vout: 1 },
    });
  });

  it("reports the last server when every server times out", async () => {
    vi.useFakeTimers();
    const onBroadcast = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>((_input, init) =>
      hangUntilAborted(init?.signal),
    );
    const client = new CounterpartyBroadcastClient({
      servers: SERVERS,
      fetch,
      onBroadcast,
      timeoutMs: TIMEOUT_MS,
    });

    const result = client.broadcast({ signedHex: "00", spent: [], change: null });
    const rejection = expect(result).rejects.toEqual(
      expect.objectContaining<Partial<CounterpartyBroadcastError>>({
        name: "CounterpartyBroadcastError",
        message: `Counterparty server timed out after ${TIMEOUT_MS} ms`,
        server: SERVERS[1],
      }),
    );
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    await rejection;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onBroadcast).not.toHaveBeenCalled();
  });

  it("rejects a fractional timeout", () => {
    expect(
      () => new CounterpartyBroadcastClient({ servers: SERVERS, timeoutMs: 1.5 }),
    ).toThrow(TypeError);
  });
});
