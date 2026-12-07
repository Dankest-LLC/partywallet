import { describe, expect, it } from "vitest";

import {
  Capability,
  type ProtocolDescriptor,
} from "@partywallet/protocol-api";
import {
  counterpartyDescriptor,
  counterpartyEncodingSupport,
} from "../../../packages/protocol-counterparty/src/descriptor";

const BITCOIN_MAINNET_PARAMS = {
  network: "mainnet",
  messagePrefix: "\u0018Bitcoin Signed Message:\n",
  bech32: "bc",
  bip32: {
    public: 0x0488b21e,
    private: 0x0488ade4,
  },
  pubKeyHash: 0x00,
  scriptHash: 0x05,
  wif: 0x80,
};

const BITCOIN_TESTNET4_PARAMS = {
  network: "testnet4",
  messagePrefix: "\u0018Bitcoin Signed Message:\n",
  bech32: "tb",
  bip32: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  pubKeyHash: 0x6f,
  scriptHash: 0xc4,
  wif: 0xef,
};

describe("counterpartyDescriptor", () => {
  const acceptsProtocolDescriptor = (descriptor: ProtocolDescriptor) =>
    descriptor;

  it("identifies Counterparty and its assets and address types", () => {
    expect(acceptsProtocolDescriptor(counterpartyDescriptor)).toBe(
      counterpartyDescriptor,
    );
    expect(counterpartyDescriptor.id).toBe("counterparty");
    expect(counterpartyDescriptor.name).toBe("Counterparty");
    expect(counterpartyDescriptor.nativeAsset).toBe("BTC");
    expect(counterpartyDescriptor.protocolAsset).toBe("XCP");
    expect(counterpartyDescriptor.orderExpiration).toEqual({
      defaultBlocks: 8_064,
      maxBlocks: 65_535,
      blockSeconds: 600,
    });
    expect(counterpartyDescriptor.addressTypes).toEqual([
      "P2PKH",
      "P2WPKH",
      "P2TR",
    ]);
  });

  it("configures the Bitcoin mainnet network", () => {
    expect(counterpartyDescriptor.chainParams.mainnet).toEqual(
      BITCOIN_MAINNET_PARAMS,
    );
    expect(counterpartyDescriptor.defaultServers).toEqual([
      "https://cp20-api.tokenscan.io:4001",
      "https://api.counterparty.io:4000",
    ]);
    expect(counterpartyDescriptor.explorer).toBe(
      "https://cp20.tokenscan.io",
    );
    expect(counterpartyDescriptor.donationAddress).toBe(
      "bc1qd0nateja8l9am8tqpzjn9uazhf6dlp9qer2tra",
    );
    expect(counterpartyDescriptor.donationTrigger).toBe(25_000);
    expect(counterpartyDescriptor.networks.mainnet).toEqual({
      chainParams: BITCOIN_MAINNET_PARAMS,
      defaultServers: [
        "https://cp20-api.tokenscan.io:4001",
        "https://api.counterparty.io:4000",
      ],
      explorer: "https://cp20.tokenscan.io",
      donation: {
        address: "bc1qd0nateja8l9am8tqpzjn9uazhf6dlp9qer2tra",
        trigger: 25_000,
      },
    });
  });

  it("configures the Bitcoin testnet4 network", () => {
    expect(counterpartyDescriptor.chainParams.testnet4).toEqual(
      BITCOIN_TESTNET4_PARAMS,
    );
    expect(counterpartyDescriptor.networks.testnet4).toEqual({
      chainParams: BITCOIN_TESTNET4_PARAMS,
      defaultServers: ["https://cp20-api.tokenscan.io:14001"],
      explorer: "https://cp20-testnet.tokenscan.io",
      donation: {
        address: "mvThcDEbeqog2aJ7JNj1FefUPaNdYYGqHt",
        trigger: 25_000,
      },
    });
  });

  it("enables every protocol capability", () => {
    expect(Object.keys(counterpartyDescriptor.capabilities)).toEqual(
      Object.values(Capability),
    );
    expect(Object.values(counterpartyDescriptor.capabilities)).toEqual(
      Object.values(Capability).map(() => true),
    );
  });

  it("keeps signer encoding measurements separate from capabilities", () => {
    expect(counterpartyDescriptor.encodingSupport).toBe(
      counterpartyEncodingSupport,
    );
    expect(counterpartyEncodingSupport).toEqual({
      software: {
        opreturn: "unmeasured",
        multisig: "unmeasured",
        taproot: "supported",
      },
      trezor: {
        opreturn: "supported",
        multisig: "unsupported",
        taproot: "supported",
      },
      ledger: {
        opreturn: "supported",
        multisig: "unsupported",
        taproot: "supported",
      },
    });
  });
});
