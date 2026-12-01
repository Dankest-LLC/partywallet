import { describe, expect, it, vi } from "vitest";

import { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";
import { createServerHealth } from "../../../../packages/protocol-dogeparty/src/serverHealth";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("createServerHealth", () => {
  it("preserves caller order when no servers are cooling", () => {
    const health = createServerHealth<string>({ now: () => 1_000 });

    expect(health.order(["one", "two", "three"])).toEqual(["one", "two", "three"]);
  });

  it("places one cooling server last without removing it", () => {
    const health = createServerHealth<string>({ now: () => 1_000 });
    health.markFailed("two");

    expect(health.order(["one", "two", "three"])).toEqual(["one", "three", "two"]);
  });

  it("preserves caller order when all servers are cooling", () => {
    const health = createServerHealth<string>({ now: () => 1_000 });
    health.markFailed("one");
    health.markFailed("two");
    health.markFailed("three");

    expect(health.order(["one", "two", "three"])).toEqual(["one", "two", "three"]);
  });

  it("returns a failed server to its original place after the cooldown", () => {
    let currentTime = 1_000;
    const health = createServerHealth<string>({ cooldownMs: 60_000, now: () => currentTime });
    health.markFailed("one");

    expect(health.order(["one", "two"])).toEqual(["two", "one"]);
    currentTime += 59_999;
    expect(health.order(["one", "two"])).toEqual(["two", "one"]);
    currentTime += 1;
    expect(health.order(["one", "two"])).toEqual(["one", "two"]);
  });
});

describe("DogepartyRpcClient server health", () => {
  it("tries a 5xx server after healthy servers until its cooldown expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    try {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(jsonResponse({ error: "unavailable" }, 503))
        .mockResolvedValueOnce(jsonResponse({ result: "first" }))
        .mockResolvedValueOnce(jsonResponse({ result: "second" }))
        .mockResolvedValueOnce(jsonResponse({ result: "third" }));
      const client = new DogepartyRpcClient({
        servers: ["https://one.example", "https://two.example"],
        fetch,
      });

      await expect(client.call("get_running_info")).resolves.toBe("first");
      await expect(client.call("get_running_info")).resolves.toBe("second");
      vi.advanceTimersByTime(60_000);
      await expect(client.call("get_running_info")).resolves.toBe("third");

      expect(fetch.mock.calls.map(([server]) => server)).toEqual([
        "https://one.example",
        "https://two.example",
        "https://two.example",
        "https://one.example",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});
