import { describe, expect, it } from "vitest";

import { parseCounterpartyError } from "../../../packages/protocol-counterparty/src/errors";

describe("parseCounterpartyError", () => {
  it.each([
    "<html><head><title>502 Bad Gateway</title></head><body>nginx</body></html>",
    "  <!DOCTYPE html><html><body>Unavailable</body></html>",
    `upstream response ${"x".repeat(300)}</html> trailing text`,
  ])("keeps HTML server output out of errors", (value) => {
    expect(parseCounterpartyError(value)).toEqual({
      message: "Counterparty server returned an unexpected response",
      detail: "",
    });
  });

  it("puts an unexpected object's JSON in the detail", () => {
    expect(parseCounterpartyError({ foo: 1 })).toEqual({
      message: "Counterparty request failed",
      detail: '{"foo":1}',
    });
  });

  it("limits messages to 200 characters", () => {
    const result = parseCounterpartyError("x".repeat(500));

    expect(result.message).toHaveLength(200);
    expect(result.message).toBe(`${"x".repeat(199)}…`);
    expect(result.detail).toBe("");
  });

  it("limits Python list details to 2000 characters", () => {
    const result = parseCounterpartyError(
      `['ComposeError', '${"x".repeat(5000)}']`,
    );

    expect(result).toEqual({
      message: "ComposeError",
      detail: `${"x".repeat(1999)}…`,
    });
    expect(result.detail).toHaveLength(2000);
  });

  it("preserves nullish and Error fallbacks", () => {
    expect(parseCounterpartyError(undefined)).toEqual({
      message: "Counterparty request failed",
      detail: "",
    });
    expect(parseCounterpartyError(null)).toEqual({
      message: "Counterparty request failed",
      detail: "",
    });
    expect(parseCounterpartyError(new Error("connection refused"))).toEqual({
      message: "connection refused",
      detail: "",
    });
  });
});
