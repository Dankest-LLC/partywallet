import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CounterpartyComposeClient,
} from "../../../packages/protocol-counterparty/src/compose";
import {
  CounterpartyComposeError,
} from "../../../packages/protocol-counterparty/src/errors";

const SERVERS = ["https://first.example", "https://second.example"];
const PUBLIC_KEY =
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const sendResponse = (
  JSON.parse(
    readFileSync(
      new URL("../../fixtures/counterparty/compose/send.json", import.meta.url),
      "utf8",
    ),
  ) as { response: unknown }
).response;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

function rejectWhenAborted(
  signal: AbortSignal | null | undefined,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    void resolve;
    if (!signal) {
      reject(new TypeError("Expected an abort signal"));
      return;
    }

    const rejectAbort = () =>
      reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) rejectAbort();
    else signal.addEventListener("abort", rejectAbort, { once: true });
  });
}

function createClient(fetch: typeof globalThis.fetch, timeoutMs = 25) {
  return new CounterpartyComposeClient({
    servers: SERVERS,
    signer: { kind: "software", publicKey: PUBLIC_KEY },
    fetch,
    timeoutMs,
  });
}

function send(client: CounterpartyComposeClient) {
  return client.send({
    address: "source",
    destination: "destination",
    asset: "XCP",
    quantity: 1,
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("CounterpartyComposeClient timeouts", () => {
  it("fails over when the first server times out", async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const signal = init?.signal;
      if (signal) signals.push(signal);
      if (new URL(String(input)).origin === SERVERS[0]) {
        return rejectWhenAborted(signal);
      }
      return jsonResponse(sendResponse);
    });
    const pending = send(createClient(fetch));
    const result = expect(pending).resolves.toMatchObject({ name: "send" });

    await vi.advanceTimersByTimeAsync(25);
    await result;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).origin)).toEqual(
      SERVERS,
    );
    expect(signals).toHaveLength(2);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(25);
    expect(signals[1]?.aborted).toBe(false);
  });

  it("reports the last timeout when every server hangs", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
      expect(SERVERS).toContain(new URL(String(input)).origin);
      return rejectWhenAborted(init?.signal);
    });
    const pending = send(createClient(fetch));
    const result = pending.catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(25);
    await vi.advanceTimersByTimeAsync(25);
    const error = await result;

    expect(error).toBeInstanceOf(CounterpartyComposeError);
    expect(error).toMatchObject({
      name: "CounterpartyComposeError",
      message: "Counterparty server timed out",
      detail: `${SERVERS[1]}: timed out after 25 ms`,
      server: SERVERS[1],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects a non-positive timeout", () => {
    expect(() => createClient(vi.fn(), -1)).toThrow(TypeError);
  });
});
