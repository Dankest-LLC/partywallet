import { describe, expect, it } from "vitest";

import { counterpartyDescriptor } from "../../../packages/protocol-counterparty/src/descriptor";
import { dogepartyDescriptor } from "../../../packages/protocol-dogeparty/src/descriptor";

describe("protocol descriptor networks", () => {
  it("defines Dogeparty testnet chain parameters", () => {
    expect(dogepartyDescriptor.networks.testnet.chainParams).toMatchObject({
      network: "testnet",
      pubKeyHash: 0x71,
    });
  });

  it("keeps Dogeparty network services aligned with the existing fields", () => {
    for (const network of ["mainnet", "testnet"] as const) {
      expect(dogepartyDescriptor.networks[network].defaultServers).toEqual(
        dogepartyDescriptor.defaultServers[network],
      );
      expect(dogepartyDescriptor.networks[network].explorer).toBe(
        dogepartyDescriptor.explorer[network],
      );
    }
  });

  it.each([
    dogepartyDescriptor.networks,
    counterpartyDescriptor.networks,
  ])("gives every protocol network the shared descriptor shape", (networks) => {
    for (const network of Object.values(networks)) {
      expect(network).toEqual(
        expect.objectContaining({
          chainParams: expect.any(Object),
          defaultServers: expect.any(Array),
          explorer: expect.any(String),
        }),
      );
    }
  });
});
