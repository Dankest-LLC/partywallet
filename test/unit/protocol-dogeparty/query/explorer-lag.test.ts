import { describe, expect, it, vi } from "vitest";

import {
  DogepartyQueryClient,
  EXPLORER_STALE_BLOCKS,
} from "../../../../packages/protocol-dogeparty/src/query";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function client(explorer: unknown, nodeHeight: number): DogepartyQueryClient {
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) === "https://node.example" && init?.method === "POST") {
      return jsonResponse({
        jsonrpc: "2.0",
        id: "explorer-lag",
        result: { last_block: { block_index: nodeHeight } },
      });
    }
    return jsonResponse(explorer);
  });

  return new DogepartyQueryClient({
    network: "mainnet",
    explorerUrls: ["https://explorer.example"],
    nodeUrls: ["https://node.example"],
    fetch,
  });
}

type NetworkInfo = {
  block_height: number;
  tipHeight: number;
  explorerHeight: number | null;
  explorerLagBlocks: number | null;
  explorerStale: boolean;
  network_info: { mainnet: { block_height: number } };
};

describe("Dogeparty explorer lag", () => {
  it("reports a stale explorer far behind the node", async () => {
    const result = (await client(
      { network_info: { mainnet: { block_height: 5_950_600 } } },
      6_386_712,
    ).getNetworkInfo()) as NetworkInfo;

    expect(result).toMatchObject({
      block_height: 6_386_712,
      tipHeight: 6_386_712,
      explorerHeight: 5_950_600,
      explorerLagBlocks: 436_112,
      explorerStale: true,
      network_info: { mainnet: { block_height: 6_386_712 } },
    });
  });

  it("reports equal explorer and node heights as current", async () => {
    const result = (await client(
      { block_height: 6_386_712 },
      6_386_712,
    ).getNetworkInfo()) as NetworkInfo;

    expect(result.explorerHeight).toBe(6_386_712);
    expect(result.explorerLagBlocks).toBe(0);
    expect(result.explorerStale).toBe(false);
  });

  it("does not mark a lag at the threshold as stale", async () => {
    const result = (await client(
      { network_info: { mainnet: { block_height: 6_386_652 } } },
      6_386_712,
    ).getNetworkInfo()) as NetworkInfo;

    expect(EXPLORER_STALE_BLOCKS).toBe(60);
    expect(result.explorerLagBlocks).toBe(EXPLORER_STALE_BLOCKS);
    expect(result.explorerStale).toBe(false);
  });

  it("reports null lag metadata when the explorer has no height", async () => {
    const result = (await client(
      { network_info: { mainnet: { status: "ready" } } },
      6_386_712,
    ).getNetworkInfo()) as NetworkInfo;

    expect(result.explorerHeight).toBeNull();
    expect(result.explorerLagBlocks).toBeNull();
    expect(result.explorerStale).toBe(false);
  });
});
