import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DogepartyRpcClient,
  DogepartyRpcError,
} from "../../../../packages/protocol-dogeparty/src/rpc";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function hangUntilAborted(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  void input;
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new Error("aborted"));
    });
  });
}

describe("DogepartyRpcClient timeoutMs validation", () => {
  it("throws TypeError from the constructor for a non-positive-integer timeoutMs", () => {
    const servers = ["https://one.example"];
    expect(() => new DogepartyRpcClient({ servers, timeoutMs: 0 })).toThrow(TypeError);
    expect(() => new DogepartyRpcClient({ servers, timeoutMs: -1 })).toThrow(TypeError);
    expect(() => new DogepartyRpcClient({ servers, timeoutMs: 1.5 })).toThrow(TypeError);
    expect(
      () => new DogepartyRpcClient({ servers, timeoutMs: "15000" as unknown as number }),
    ).toThrow(TypeError);
  });
});

describe("DogepartyRpcClient timeout failover", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails over to the next server when the first hangs past its timeout", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementationOnce(hangUntilAborted)
      .mockResolvedValueOnce(jsonResponse({ jsonrpc: "2.0", id: "x", result: "ready" }));
    const client = new DogepartyRpcClient({
      servers: ["https://one.example", "https://two.example"],
      timeoutMs: 5000,
      fetch,
    });

    const call = client.call("get_running_info", {}, "x");
    await vi.advanceTimersByTimeAsync(5000);

    await expect(call).resolves.toBe("ready");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects with DogepartyRpcError naming every timed-out server when all hang", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(hangUntilAborted);
    const client = new DogepartyRpcClient({
      servers: ["https://one.example", "https://two.example"],
      timeoutMs: 5000,
      fetch,
    });

    const outcome = client
      .call("get_running_info", {}, "x")
      .catch((caught: unknown) => caught as DogepartyRpcError);
    await vi.advanceTimersByTimeAsync(5000);
    await vi.advanceTimersByTimeAsync(5000);

    const error = await outcome;
    expect(error).toBeInstanceOf(DogepartyRpcError);
    expect(error.attempts).toEqual([
      "https://one.example: timed out after 5000 ms",
      "https://two.example: timed out after 5000 ms",
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("DogepartyRpcClient timeout scope", () => {
  it("still stops at the first server for a JSON-RPC error or a 4xx", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: { message: "bad params" } }, 400));
    const client = new DogepartyRpcClient({
      servers: ["https://one.example", "https://two.example"],
      timeoutMs: 5000,
      fetch,
    });

    await expect(client.call("create_send")).rejects.toBeInstanceOf(DogepartyRpcError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
