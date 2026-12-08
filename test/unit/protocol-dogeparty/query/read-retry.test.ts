import { describe, expect, it, vi } from "vitest";

import { createReadOnlyRetryFetch } from "../../../../packages/party/src/sdk/readOnlyRetryFetch.js";
import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi";
const NODE = "http://127.0.0.1:14005";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("DogepartyQueryClient read retry", () => {
  it("recovers get_balances after an HTTP failure and connection reset", async () => {
    const reset = new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    const fetchImpl = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "restarting" }, 502))
      .mockRejectedValueOnce(reset)
      .mockResolvedValueOnce(
        jsonResponse({
          jsonrpc: "2.0",
          id: "ready",
          result: [{ address: ADDRESS, asset: "XDP", quantity: 100_000_000, divisible: true }],
        }),
      );
    const fetch = createReadOnlyRetryFetch(fetchImpl, {
      sleep: async () => {},
      random: () => 0,
    });
    const client = new DogepartyQueryClient({
      network: "testnet",
      nodeUrls: [NODE],
      explorerUrls: [],
      fetch,
    });

    await expect(client.getTokenBalances({ address: ADDRESS })).resolves.toMatchObject({
      tokens: { data: [{ asset: "XDP", quantity: "1.00000000" }], total: 1 },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
