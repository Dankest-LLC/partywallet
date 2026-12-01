import { describe, expect, it } from "vitest";

import {
  decodeDogepartyTransaction,
  dogepartyDecoder,
  extractDogecoinOutputs,
} from "../../../../packages/protocol-dogeparty/src/decoder";

const HASH = "11".repeat(20);
const MAINNET_P2PKH = "D6hLULEGDRbk86j58t5iWmeinqM6acA16V";
const TESTNET_P2PKH = "nVkQCLyB9Q4U15JGAhjAmBF22hjPYUwj3w";
const REGTEST_P2SH = "2MtoTvMi65NXBt3sTCXNd1aqKGa7gXsX8CC";
const P2PKH_SCRIPT = `76a914${HASH}88ac`;
const P2SH_SCRIPT = `a914${HASH}87`;
const SEND_CARRIER = "6a1ce3207f4b9f4ff1c104a9f0baa300d1e69ab4f8f5e3a07f60d2444c12";

function compactSize(value: number): string {
  if (value >= 0xfd) throw new Error("test value is too large");
  return value.toString(16).padStart(2, "0");
}

function uint64LE(value: bigint): string {
  const bytes = new Uint8Array(8);
  let remaining = value;
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function transaction(outputs: Array<{ value: bigint; script: string }>): string {
  const serializedOutputs = outputs.map(({ value, script }) => {
    return `${uint64LE(value)}${compactSize(script.length / 2)}${script}`;
  }).join("");
  return [
    "02000000", "01", "22".repeat(32), "00000000", "00", "ffffffff",
    compactSize(outputs.length), serializedOutputs, "00000000",
  ].join("");
}

const SEND_TRANSACTION = transaction([
  { value: 1_000_000n, script: P2PKH_SCRIPT },
  { value: 0n, script: SEND_CARRIER },
]);
const P2SH_TRANSACTION = transaction([{ value: 1_000_000n, script: P2SH_SCRIPT }]);
const DISPENSER_TRANSACTION = transaction([{ value: 2_500_000_000n, script: P2PKH_SCRIPT }]);

describe("Dogeparty decoder networks", () => {
  it("formats a plain send destination for mainnet by default and testnet when selected", () => {
    expect(decodeDogepartyTransaction(SEND_TRANSACTION)).toMatchObject({
      type: "send",
      asset: "XDP",
      quantity: 42n,
      destination: MAINNET_P2PKH,
    });
    expect(decodeDogepartyTransaction(SEND_TRANSACTION, { network: "testnet" })).toMatchObject({
      type: "send",
      asset: "XDP",
      quantity: 42n,
      destination: TESTNET_P2PKH,
    });
    expect(MAINNET_P2PKH.startsWith("D")).toBe(true);
    expect(TESTNET_P2PKH.startsWith("n")).toBe(true);
  });

  it("uses the regtest P2SH version byte", () => {
    expect(extractDogecoinOutputs(P2SH_TRANSACTION, "regtest")).toEqual([
      { address: REGTEST_P2SH, value: 1_000_000n, vout: 0 },
    ]);
  });

  it("matches a known testnet dispenser using its network address", () => {
    expect(dogepartyDecoder.decode(DISPENSER_TRANSACTION, {
      network: "testnet",
      knownDispensers: [TESTNET_P2PKH],
    })).toMatchObject({
      type: "dispense",
      destination: TESTNET_P2PKH,
      dogeAmount: 2_500_000_000n,
      encoding: "synthetic",
    });
  });

  it("rejects unsupported network names", () => {
    expect(() => dogepartyDecoder.decode(SEND_TRANSACTION, { network: "dogetest" })).toThrow(
      new TypeError("unsupported Dogeparty network dogetest"),
    );
  });
});
