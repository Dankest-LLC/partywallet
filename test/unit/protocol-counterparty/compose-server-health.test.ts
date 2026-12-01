import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { CounterpartyComposeClient } from "../../../packages/protocol-counterparty/src/compose";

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createClient(fetch: typeof globalThis.fetch, now: () => number) {
  return new CounterpartyComposeClient({
    servers: SERVERS,
    signer: { kind: "software", publicKey: PUBLIC_KEY },
    fetch,
    serverHealth: { cooldownMs: 100, now },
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

function requestedServers(fetch: ReturnType<typeof vi.fn>): string[] {
  return fetch.mock.calls.map(([url]) => new URL(String(url)).origin);
}

describe("CounterpartyComposeClient server health", () => {
  it("tries a healthy server first until the failed server cooldown expires", async () => {
    let currentTime = 1_000;
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const server = new URL(String(input)).origin;
      if (server === SERVERS[0] && fetch.mock.calls.length === 1) {
        return jsonResponse({ error: "temporary" }, 503);
      }
      return jsonResponse(sendResponse);
    });
    const client = createClient(fetch, () => currentTime);

    await expect(send(client)).resolves.toMatchObject({ name: "send" });
    await expect(send(client)).resolves.toMatchObject({ name: "send" });

    currentTime += 100;
    await expect(send(client)).resolves.toMatchObject({ name: "send" });

    expect(requestedServers(fetch)).toEqual([
      SERVERS[0],
      SERVERS[1],
      SERVERS[1],
      SERVERS[0],
    ]);
  });

  it("does not demote a server after a 400 response", async () => {
    let requestCount = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      requestCount += 1;
      return requestCount === 1
        ? jsonResponse({ error: "bad destination" }, 400)
        : jsonResponse(sendResponse);
    });
    const client = createClient(fetch, () => 1_000);

    await expect(send(client)).rejects.toMatchObject({
      status: 400,
      server: SERVERS[0],
    });
    await expect(send(client)).resolves.toMatchObject({ name: "send" });

    expect(requestedServers(fetch)).toEqual([SERVERS[0], SERVERS[0]]);
  });
});
