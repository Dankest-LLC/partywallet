import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { DogepartyComposeClient } from "../../../../packages/protocol-dogeparty/src/compose";
import type { DogepartyRpcClient } from "../../../../packages/protocol-dogeparty/src/rpc";

const fixtureDirectory = new URL("../../../fixtures/dogeparty/", import.meta.url);

function fixtureResult(name: string): unknown {
  const fixture = JSON.parse(readFileSync(new URL(`${name}.json`, fixtureDirectory), "utf8")) as {
    response: { result: unknown };
  };
  return fixture.response.result;
}

const createResult = fixtureResult("create-send");
const previousTransaction = (fixtureResult("getrawtransaction-order") as { hex: string }).hex;

const mpmaParams = {
  source: "s",
  assets: "A,B",
  destinations: "d1,d2",
  quantities: "1,2",
};

function recordingRpc(): {
  rpc: DogepartyRpcClient;
  createParams: () => Record<string, unknown>;
} {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const rpc = {
    call: vi.fn(async (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params });
      return method === "getrawtransaction" ? { hex: previousTransaction } : createResult;
    }),
  } as unknown as DogepartyRpcClient;
  return {
    rpc,
    createParams: () => calls.find(({ method }) => method === "create_send")!.params,
  };
}

describe("DogepartyComposeClient mpma params", () => {
  it("sends each quantity as an integer", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).mpma(mpmaParams);

    expect(createParams()).toMatchObject({
      asset: ["A", "B"],
      destination: ["d1", "d2"],
      quantity: [1, 2],
    });
    expect(createParams()).not.toHaveProperty("memo");
  });

  it("maps per-recipient memos to memo and memo_is_hex lists", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).mpma({
      ...mpmaParams,
      memos: ["a", "b"],
      memos_are_hex: false,
    });

    expect(createParams()).toMatchObject({ memo: ["a", "b"], memo_is_hex: [false, false] });
    expect(createParams()).not.toHaveProperty("memos");
    expect(createParams()).not.toHaveProperty("memos_are_hex");
  });

  it("repeats a single true memos_are_hex per send", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).mpma({
      ...mpmaParams,
      memos: ["0a", "0b"],
      memos_are_hex: true,
    });

    expect(createParams()).toMatchObject({ memo: ["0a", "0b"], memo_is_hex: [true, true] });
  });
});

describe("DogepartyComposeClient mpma validation", () => {
  it("keeps a single memo message-wide", async () => {
    const { rpc, createParams } = recordingRpc();
    await new DogepartyComposeClient({ rpc }).mpma({
      ...mpmaParams,
      memo: "note",
      memo_is_hex: false,
    });

    expect(createParams()).toMatchObject({ memo: "note", memo_is_hex: false });
  });

  it("rejects a fractional quantity", async () => {
    const { rpc } = recordingRpc();
    await expect(
      new DogepartyComposeClient({ rpc }).mpma({ ...mpmaParams, quantities: "1.5" }),
    ).rejects.toThrow(TypeError);
  });

  it("rejects a memo list that does not match the recipients", async () => {
    const { rpc } = recordingRpc();
    await expect(
      new DogepartyComposeClient({ rpc }).mpma({ ...mpmaParams, memos: ["a"] }),
    ).rejects.toThrow(TypeError);
  });
});
