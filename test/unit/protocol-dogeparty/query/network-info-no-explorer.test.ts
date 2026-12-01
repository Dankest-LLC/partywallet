import { describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function client(nodeAnswers: boolean): DogepartyQueryClient {
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) === "https://node.example" && init?.method === "POST") {
      if (!nodeAnswers) throw new TypeError("node unreachable");
      return jsonResponse({
        jsonrpc: "2.0",
        id: "no-explorer",
        result: { last_block: { block_index: 812 } },
      });
    }
    throw new TypeError("explorer unreachable");
  });

  return new DogepartyQueryClient({
    network: "regtest",
    explorerUrls: ["https://explorer.example"],
    nodeUrls: ["https://node.example"],
    fetch,
  });
}

describe("Dogeparty network info without an explorer", () => {
  it("returns the node tip when every explorer request rejects", async () => {
    const result = await client(true).getNetworkInfo();

    expect(result).toEqual({
      explorer: null,
      block_height: 812,
      tipHeight: 812,
      explorerHeight: null,
      explorerLagBlocks: null,
      explorerStale: false,
    });
  });

  it("still rejects when the node fails", async () => {
    await expect(client(false).getNetworkInfo()).rejects.toThrow();
  });
});
