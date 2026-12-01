import { afterEach, describe, expect, it, vi } from "vitest";

import { DogepartyQueryClient, DogepartyQueryError } from "../../../../packages/protocol-dogeparty/src/query";

const ADDRESS = "D8VpjEDHqYPMSvJZKcKrKC7ZocsuJgvC8B";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function hangUntilAbort(signal?: AbortSignal | null): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(new DOMException("The operation was aborted.", "AbortError"));
    });
  });
}

function rejectsInvalidTimeoutMs() {
  expect(() => new DogepartyQueryClient({ timeoutMs: 0 })).toThrow(TypeError);
  expect(() => new DogepartyQueryClient({ timeoutMs: -1 })).toThrow(TypeError);
  expect(() => new DogepartyQueryClient({ timeoutMs: 1.5 })).toThrow(TypeError);
}

async function failsOverExplorerToBalances() {
  vi.useFakeTimers();
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "explorer-a.example") return hangUntilAbort(init?.signal);
    if (url.hostname === "explorer-b.example") {
      return jsonResponse({ data: [{ asset: "XDP", quantity: "1.00000000" }] });
    }
    return jsonResponse({
      status: "success",
      data: { confirmed: "1.00000000", unconfirmed: "0.00000000" },
    });
  });
  const client = new DogepartyQueryClient({
    nodeUrls: ["https://node.example/rpc/"],
    explorerUrls: ["https://explorer-a.example", "https://explorer-b.example"],
    nativeBalanceSources: [{ id: "sochain", baseUrl: "https://sochain.example/api/v3" }],
    fetch,
    timeoutMs: 50,
  });

  const pending = client.getBalances({ address: ADDRESS });
  await vi.advanceTimersByTimeAsync(50);
  const result = await pending;

  expect(result.tokens).toEqual({ data: [{ asset: "XDP", quantity: "1.00000000" }] });
  const explorerCalls = fetch.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("explorer-"));
  expect(explorerCalls).toEqual([
    `https://explorer-a.example/api/balances/${ADDRESS}`,
    `https://explorer-b.example/api/balances/${ADDRESS}`,
  ]);
}

async function rejectsNetworkInfoOnNodeTimeout() {
  vi.useFakeTimers();
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "node.example") return hangUntilAbort(init?.signal);
    return jsonResponse({ network_info: {} });
  });
  const client = new DogepartyQueryClient({
    nodeUrls: ["https://node.example/rpc/"],
    explorerUrls: ["https://explorer.example"],
    fetch,
    timeoutMs: 50,
  });

  const pending = client.getNetworkInfo();
  const assertion = expect(pending).rejects.toThrow(DogepartyQueryError);
  await vi.advanceTimersByTimeAsync(50);
  await assertion;

  const error = (await pending.catch((caught: unknown) => caught)) as DogepartyQueryError;
  expect(error.attempts).toEqual(["https://node.example/rpc/: timed out after 50 ms"]);
}

async function failsOverNativeBalanceSource() {
  vi.useFakeTimers();
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "blockbook.example") return hangUntilAbort(init?.signal);
    return jsonResponse({
      status: "success",
      data: { confirmed: "1.50000000", unconfirmed: "0.00000000" },
    });
  });
  const client = new DogepartyQueryClient({
    nodeUrls: ["https://node.example/rpc/"],
    explorerUrls: ["https://explorer.example"],
    nativeBalanceSources: [
      { id: "trezor-blockbook", baseUrl: "https://blockbook.example" },
      { id: "sochain", baseUrl: "https://sochain.example/api/v3" },
    ],
    fetch,
    timeoutMs: 50,
  });

  const pending = client.getNativeBalance({ address: ADDRESS });
  await vi.advanceTimersByTimeAsync(50);
  const result = await pending;

  expect(result).toEqual({
    asset: "DOGE",
    asset_longname: "",
    confirmedKoinu: "150000000",
    quantity: "1.50000000",
    quantityKoinu: "150000000",
    source: "sochain",
    unconfirmedKoinu: "0",
  });
}

async function timesOutAndFailsOverAssetIconRequest() {
  vi.useFakeTimers();
  const icon = new Uint8Array([137, 80, 78, 71]);
  const events: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "explorer-a.example") {
      init?.signal?.addEventListener("abort", () => events.push("abort"));
      return hangUntilAbort(init?.signal);
    }
    events.push("failover");
    return new Response(icon, { status: 200 });
  });
  const client = new DogepartyQueryClient({
    nodeUrls: ["https://node.example/rpc/"],
    explorerUrls: ["https://explorer-a.example", "https://explorer-b.example"],
    fetch,
  });

  const pending = client.getAssetIcon({ asset: "XDP" });
  await vi.advanceTimersByTimeAsync(15000);
  const result = await pending;

  expect(new Uint8Array(result.data)).toEqual(icon);
  expect(events).toEqual(["abort", "failover"]);
  expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
    "https://explorer-a.example/icon/XDP.png",
    "https://explorer-b.example/icon/XDP.png",
  ]);
}

describe("DogepartyQueryClient timeouts", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("rejects a timeoutMs that is not a positive integer", rejectsInvalidTimeoutMs);
  it("fails over from a hanging explorer to one that answers getBalances", failsOverExplorerToBalances);
  it("rejects getNetworkInfo naming the timeout when the only node hangs", rejectsNetworkInfoOnNodeTimeout);
  it("fails over from a hanging native-balance source to the next one", failsOverNativeBalanceSource);
  it("times out and fails over a hanging asset icon request", timesOutAndFailsOverAssetIconRequest);
});
