import { describe, expect, it } from "vitest";

import { dogepartyDescriptor } from "../../../../packages/protocol-dogeparty/src/descriptor";

describe("Dogeparty mainnet server order", () => {
  it("uses Tokenscan before the Dogeparty public node", () => {
    expect(dogepartyDescriptor.defaultServers.mainnet[0]).toBe(
      "https://public.tokenscan.io:4006",
    );
    expect(dogepartyDescriptor.defaultServers.mainnet[1]).toBe(
      "https://api.dogeparty.net:4006",
    );
  });
});
