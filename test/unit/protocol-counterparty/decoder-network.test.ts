import { describe, expect, it } from "vitest";

import {
  counterpartyDecoder,
  decodeCounterpartyData,
  extractCounterpartyData,
} from "../../../packages/protocol-counterparty/src/decoder";

const PROGRAM = "11".repeat(20);
const MAINNET_WITNESS = "bc1qzyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3h8ffkz";
const TESTNET_WITNESS = "tb1qzyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3apj6d3";
const REGTEST_WITNESS = "bcrt1qzyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3lgth6c";

function u64(value: bigint): string {
  return value.toString(16).padStart(16, "0");
}

function compactSize(value: number): string {
  if (value >= 0xfd) throw new Error("test value is too large");
  return value.toString(16).padStart(2, "0");
}

function enhancedSend(address: string): string {
  return `02${u64(1n)}${u64(42n)}${address}`;
}

function transaction(message: string, outputScripts: string[]): string {
  const envelope = `0063${compactSize(message.length / 2)}${message}68`;
  const outputs = outputScripts.map((script) => `0100000000000000${compactSize(script.length / 2)}${script}`).join("");
  return [
    "02000000", "0001", "01", "22".repeat(32), "00000000", "00", "ffffffff",
    compactSize(outputScripts.length), outputs,
    "01", compactSize(envelope.length / 2), envelope, "00000000",
  ].join("");
}

const WITNESS_SEND = `028401182a560300${PROGRAM}40`;
const NETWORK_TRANSACTION = transaction(WITNESS_SEND, [`0014${PROGRAM}`, `76a914${PROGRAM}88ac`]);

describe("Counterparty decoder networks", () => {
  it("decodes packed witness destinations for each supported network", () => {
    expect(decodeCounterpartyData(WITNESS_SEND)).toMatchObject({ destination: MAINNET_WITNESS });
    expect(decodeCounterpartyData(WITNESS_SEND, { network: "testnet4" })).toMatchObject({ destination: TESTNET_WITNESS });
    expect(decodeCounterpartyData(WITNESS_SEND, { network: "regtest" })).toMatchObject({ destination: REGTEST_WITNESS });
  });

  it("uses network version bytes for typed packed addresses", () => {
    const p2pkh = enhancedSend(`01${PROGRAM}`);
    const p2sh = enhancedSend(`02${PROGRAM}`);
    expect(decodeCounterpartyData(p2pkh)).toMatchObject({ destination: "12ZEw5Hcv1hTb6YUQJ69y1V7uhcoDz92PH" });
    expect(decodeCounterpartyData(p2pkh, { network: "testnet4" })).toMatchObject({ destination: "mh5CE8Nbj38iND267s4XnvhSmhDW7yWc6Q" });
    expect(decodeCounterpartyData(p2sh)).toMatchObject({ destination: "33FFrcn4Tv1qgGEuXPkkPdr44DuWp3RzPo" });
    expect(decodeCounterpartyData(p2sh, { network: "regtest" })).toMatchObject({ destination: "2MtoTvMi65NXBt3sTCXNd1aqKGa7gXsX8CC" });
  });

  it("formats P2WPKH and P2PKH output scripts for the selected network", () => {
    expect(extractCounterpartyData(NETWORK_TRANSACTION)?.destinations.map(({ address }) => address)).toEqual([
      MAINNET_WITNESS,
      "12ZEw5Hcv1hTb6YUQJ69y1V7uhcoDz92PH",
    ]);
    expect(extractCounterpartyData(NETWORK_TRANSACTION, "testnet4")?.destinations.map(({ address }) => address)).toEqual([
      TESTNET_WITNESS,
      "mh5CE8Nbj38iND267s4XnvhSmhDW7yWc6Q",
    ]);
    expect(extractCounterpartyData(NETWORK_TRANSACTION, "regtest")?.destinations.map(({ address }) => address)).toEqual([
      REGTEST_WITNESS,
      "mh5CE8Nbj38iND267s4XnvhSmhDW7yWc6Q",
    ]);
  });

  it("passes regtest through the protocol decoder interface", () => {
    expect(counterpartyDecoder.decode(NETWORK_TRANSACTION, { network: "regtest" })).toMatchObject({
      type: "enhancedSend",
      destination: REGTEST_WITNESS,
    });
  });

  it("rejects unsupported network names", () => {
    expect(() => counterpartyDecoder.decode(NETWORK_TRANSACTION, { network: "signet" })).toThrow(
      new TypeError("unsupported Counterparty network signet"),
    );
  });

  it("keeps the version byte carried by generic packed addresses", () => {
    const packedTestnetAddress = enhancedSend(`6f${PROGRAM}`);
    expect(decodeCounterpartyData(packedTestnetAddress)).toMatchObject({ destination: "mh5CE8Nbj38iND267s4XnvhSmhDW7yWc6Q" });
    expect(decodeCounterpartyData(packedTestnetAddress, { network: "regtest" })).toMatchObject({ destination: "mh5CE8Nbj38iND267s4XnvhSmhDW7yWc6Q" });
  });
});
