import { describe, expect, it, vi } from "vitest";

import {
  CounterpartyBroadcastClient,
  CounterpartyBroadcastError,
} from "../../../packages/protocol-counterparty/src/broadcast";

const SERVER = "https://counterparty.example";

function jsonResponse(body: unknown, status = 400): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function clientWith(fetch: typeof globalThis.fetch): CounterpartyBroadcastClient {
  return new CounterpartyBroadcastClient({ servers: [SERVER], fetch });
}

function broadcast(client: CounterpartyBroadcastClient, signedHex: string) {
  return client.broadcast({ signedHex, spent: [], change: null });
}

describe("CounterpartyBroadcastClient validation", () => {
  it.each(["", "0", "zz", " 00", "0x00"])(
    "refuses malformed signed hex %j before fetching",
    async (signedHex) => {
      const fetch = vi.fn<typeof globalThis.fetch>();
      const client = clientWith(fetch);

      await expect(broadcast(client, signedHex)).rejects.toEqual(
        new TypeError("signedHex must be non-empty even-length hexadecimal"),
      );
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("limits a JSON error message to 200 characters", async () => {
    const fetch = vi.fn(async () => jsonResponse({ error: "x".repeat(5_000) }));
    const client = clientWith(fetch);

    const error = await broadcast(client, "00").catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(CounterpartyBroadcastError);
    expect((error as Error).message).toHaveLength(200);
    expect((error as Error).message.endsWith("…")).toBe(true);
  });

  it("uses only the first line of a JSON error message", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse({ error: "first line\nsecond line" }),
    );
    const client = clientWith(fetch);

    await expect(broadcast(client, "00")).rejects.toHaveProperty(
      "message",
      "first line",
    );
  });

  it("keeps a non-JSON response body without exposing it as the message", async () => {
    const body = "<html><body>Bad Gateway</body></html>";
    const fetch = vi.fn(async () => new Response(body, { status: 400 }));
    const client = clientWith(fetch);

    await expect(broadcast(client, "00")).rejects.toEqual(
      expect.objectContaining<Partial<CounterpartyBroadcastError>>({
        message: "Counterparty broadcast failed with HTTP 400",
        status: 400,
        body,
      }),
    );
  });
});
