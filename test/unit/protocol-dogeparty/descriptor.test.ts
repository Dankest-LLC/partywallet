import { describe, expect, it } from "vitest";

import { dogepartyDescriptor } from "../../../packages/protocol-dogeparty/src/descriptor";

describe("dogepartyDescriptor", () => {
  it("identifies Dogeparty and its assets", () => {
    expect(dogepartyDescriptor).toMatchObject({
      id: "dogeparty",
      name: "Dogeparty",
      nativeAsset: "DOGE",
      protocolAsset: "XDP",
    });
  });

  it("defines Dogecoin mainnet and testnet chain parameters", () => {
    expect(dogepartyDescriptor.chainParams).toEqual({
      mainnet: {
        pubKeyHash: 0x1e,
        scriptHash: 0x16,
        wif: 0x9e,
        unit: 100_000_000n,
      },
      testnet: {
        pubKeyHash: 0x71,
        scriptHash: 0xc4,
        wif: 0xf1,
        unit: 100_000_000n,
      },
    });
  });

  it("offers only standard-family P2PKH addresses", () => {
    expect(dogepartyDescriptor.addressTypes).toEqual(["p2pkh"]);
    expect(dogepartyDescriptor.derivationPaths).toEqual({
      standard: { p2pkh: "m/44'/3'/0'/0/i" },
    });
  });

  it("orders mainnet servers and declares failover behavior", () => {
    expect(dogepartyDescriptor.defaultServers.mainnet).toEqual([
      "https://public.tokenscan.io:4006",
      "https://api.dogeparty.net:4006",
    ]);
    expect(dogepartyDescriptor.serverPolicy).toEqual({
      strategy: "ordered-failover",
      retryOn: ["network-error", "http-5xx"],
    });
    expect(dogepartyDescriptor.explorer.mainnet).toBe(
      "https://dogeparty.tokenscan.io",
    );
  });

  it("records both unavailable testnet hosts with the observation date", () => {
    expect(dogepartyDescriptor.defaultServers.testnet).toEqual([
      "https://public.tokenscan.io:14006",
    ]);
    expect(dogepartyDescriptor.explorer.testnet).toBe(
      "https://dogeparty-testnet.tokenscan.io",
    );
    expect(dogepartyDescriptor.endpointAvailability.testnet).toEqual([
      {
        url: "https://public.tokenscan.io:14006",
        status: "unreachable",
        observedAt: "2026-09-23",
      },
      {
        url: "https://dogeparty-testnet.tokenscan.io",
        status: "unreachable",
        observedAt: "2026-09-23",
      },
    ]);
  });

  it("keeps DogeWallet native balance sources in failover order", () => {
    expect(dogepartyDescriptor.nativeBalanceSources).toEqual([
      {
        id: "blockcypher",
        baseUrl: "https://api.blockcypher.com/v1/doge/main",
      },
      {
        id: "dogechain",
        baseUrl: "https://dogechain.info/api/v1",
      },
      {
        id: "dogeparty-addrindexrs",
        baseUrl: "https://api1.dogeparty.net:8096",
      },
    ]);
  });

  it("defines donation, fee, dust, encoding, and label constants", () => {
    expect(dogepartyDescriptor.donation).toEqual({
      address: "DDonateSk9p1NNwH4dur1Kev3YvSv349hQ",
      defaultAmount: 1_000n,
      trigger: 2_500_000_000n,
    });
    expect(dogepartyDescriptor.feeMinimum).toBe(1_000_000n);
    expect(dogepartyDescriptor.dust).toEqual({
      regular: 1_000_000n,
      multisig: 1_000_000n,
      unit: "koinu",
    });
    expect(dogepartyDescriptor.encodings).toEqual(["opreturn", "multisig"]);
    expect(dogepartyDescriptor.labels.btcpay).toBe("DOGEPay");
  });

  it("exposes the exact Dogeparty capability matrix", () => {
    expect(dogepartyDescriptor.capabilities).toEqual({
      send: true,
      mpma: true,
      issuance: true,
      subassets: true,
      reset: true,
      lock: true,
      broadcast: true,
      dividend: true,
      dex: true,
      btcpay: true,
      burn: true,
      destroy: true,
      sweep: true,
      dispenser: true,
      dispense: true,
      oracleDispensers: true,
      bet: true,
      fairminter: false,
      fairmint: false,
      utxoAttach: false,
      ammPools: false,
      taprootEncoding: false,
      segwitAddresses: false,
      taprootAddresses: false,
    });
  });
});
