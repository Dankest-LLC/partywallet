// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from "vitest";

import { dogepartyDescriptor } from "../../../../packages/protocol-dogeparty/src/descriptor";
import { DogepartyQueryClient } from "../../../../packages/protocol-dogeparty/src/query";
import { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";

function rpcResponse(): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: "url", result: [] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe.each([
  [
    "mainnet Tokenscan descriptor origin",
    dogepartyDescriptor.defaultServers.mainnet[0],
    "https://public.tokenscan.io:4006",
  ],
  [
    "mainnet Dogeparty descriptor origin",
    dogepartyDescriptor.defaultServers.mainnet[1],
    "https://api.dogeparty.net:4006",
  ],
  [
    "testnet Tokenscan descriptor origin",
    dogepartyDescriptor.defaultServers.testnet[0],
    "https://public.tokenscan.io:14006",
  ],
  ["explicit trailing slash", "https://node.example/rpc/", "https://node.example/rpc/"],
  ["bare RPC path", "https://node.example/rpc", "https://node.example/rpc/"],
] as const)("Dogeparty RPC URL: %s", (_label, configured, expected) => {
  it("posts the query client to the normalized URL", async () => {
    const fetch = vi.fn(async () => rpcResponse());
    const client = new DogepartyQueryClient({ nodeUrls: [configured], explorerUrls: [], fetch });

    await client.getUtxos({ address: "D8VpjEDHqYPMSvJZKcKrKC7ZocsuJgvC8B" });

    expect(fetch).toHaveBeenCalledWith(expected, expect.objectContaining({ method: "POST" }));
  });

  it("posts the standalone client to the normalized URL", async () => {
    const fetch = vi.fn(async () => rpcResponse());
    const client = new DogepartyRpcClient({ servers: [configured], fetch });

    await client.call("get_balances", {}, "url");

    expect(fetch).toHaveBeenCalledWith(expected, expect.objectContaining({ method: "POST" }));
  });
});
