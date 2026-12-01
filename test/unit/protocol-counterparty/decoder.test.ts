import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  decodeCounterpartyData,
  decodeCounterpartyTransaction,
  extractCounterpartyData,
  counterpartyDecoder,
} from "../../../packages/protocol-counterparty/src/decoder";

interface MainnetFixture {
  name: string;
  txid: string;
  blockIndex: number;
  explorerUrl: string;
  rawHex: string;
  utxoSource?: string;
}

const fixtureDirectory = fileURLToPath(new URL("../../fixtures/counterparty/txs/", import.meta.url));
const fixtureNames = [
  "send", "enhanced-send", "mpma", "issuance", "subasset-issuance", "fairminter", "fairmint",
  "attach", "detach", "movetoutxo", "pooldeposit", "poolwithdraw", "dispenser", "dispense", "order",
  "cancel", "btcpay", "broadcast", "dividend", "sweep", "destroy", "burn", "bet", "rps",
  "rpsresolve", "taproot-fairminter",
] as const;
const expectedTypes: Record<(typeof fixtureNames)[number], string> = {
  send: "send", "enhanced-send": "enhancedSend", mpma: "mpma", issuance: "issuance",
  "subasset-issuance": "issuance", fairminter: "fairminter", fairmint: "fairmint", attach: "attach",
  detach: "detach", movetoutxo: "movetoutxo", pooldeposit: "pooldeposit", poolwithdraw: "poolwithdraw",
  dispenser: "dispenser", dispense: "dispense", order: "order", cancel: "cancel", btcpay: "btcpay",
  broadcast: "broadcast", dividend: "dividend", sweep: "sweep",
  destroy: "destroy", burn: "burn", bet: "bet", rps: "rps", rpsresolve: "rpsresolve", "taproot-fairminter": "fairminter",
};

function fixture(name: string): MainnetFixture {
  return JSON.parse(readFileSync(`${fixtureDirectory}/${name}.json`, "utf8")) as MainnetFixture;
}

function compactSize(bytes: Buffer, offset: number): { size: number; value: number } {
  const prefix = bytes[offset];
  if (prefix === undefined) throw new Error("missing compact size");
  if (prefix < 0xfd) return { size: 1, value: prefix };
  if (prefix === 0xfd) return { size: 3, value: bytes.readUInt16LE(offset + 1) };
  if (prefix === 0xfe) return { size: 5, value: bytes.readUInt32LE(offset + 1) };
  const value = bytes.readBigUInt64LE(offset + 1);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("compact size exceeds safe integer range");
  return { size: 9, value: Number(value) };
}

function txidFromRawHex(rawHex: string): string {
  const bytes = Buffer.from(rawHex, "hex");
  if (bytes.length * 2 !== rawHex.length) throw new Error("invalid transaction hex");

  let offset = 4;
  const stripped: Buffer[] = [bytes.subarray(0, offset)];
  const hasWitness = bytes[offset] === 0 && bytes[offset + 1] !== 0;
  if (hasWitness) offset += 2;

  const inputs = compactSize(bytes, offset);
  stripped.push(bytes.subarray(offset, offset + inputs.size));
  offset += inputs.size;
  for (let index = 0; index < inputs.value; index += 1) {
    const inputStart = offset;
    offset += 36;
    const script = compactSize(bytes, offset);
    offset += script.size + script.value + 4;
    stripped.push(bytes.subarray(inputStart, offset));
  }

  const outputs = compactSize(bytes, offset);
  stripped.push(bytes.subarray(offset, offset + outputs.size));
  offset += outputs.size;
  for (let index = 0; index < outputs.value; index += 1) {
    const outputStart = offset;
    offset += 8;
    const script = compactSize(bytes, offset);
    offset += script.size + script.value;
    stripped.push(bytes.subarray(outputStart, offset));
  }

  if (hasWitness) {
    for (let index = 0; index < inputs.value; index += 1) {
      const items = compactSize(bytes, offset);
      offset += items.size;
      for (let item = 0; item < items.value; item += 1) {
        const data = compactSize(bytes, offset);
        offset += data.size + data.value;
      }
    }
  }

  stripped.push(bytes.subarray(offset, offset + 4));
  offset += 4;
  if (offset !== bytes.length) throw new Error("unexpected transaction length");
  const firstHash = createHash("sha256").update(Buffer.concat(stripped)).digest();
  return Buffer.from(createHash("sha256").update(firstHash).digest()).reverse().toString("hex");
}

function u64(value: bigint): string {
  return value.toString(16).padStart(16, "0");
}

function varint(value: number): string {
  if (value < 0xfd) return value.toString(16).padStart(2, "0");
  throw new Error("test varint too large");
}

function taprootFixture(messageHex: string): string {
  const script = `0063${varint(messageHex.length / 2)}${messageHex}6820${"22".repeat(32)}ac`;
  return [
    "02000000", "0001", "01", "11".repeat(32), "00000000", "00", "ffffffff",
    "01", "0000000000000000", "0a", "6a08434e545250525459",
    "03", "00", varint(script.length / 2), script, "21", "c0" + "33".repeat(32), "00000000",
  ].join("");
}

describe("Counterparty decoder", () => {
  it("lists every fetched mainnet txid in the fixture index", () => {
    const index = JSON.parse(readFileSync(`${fixtureDirectory}/index.json`, "utf8")) as Array<{
      type: string;
      txid: string;
      synthetic?: boolean;
    }>;
    expect(index.map(({ type }) => type).sort()).toEqual([...fixtureNames].sort());
    for (const { type, txid, synthetic } of index) {
      const tx = fixture(type);
      expect(txid).toBe(tx.txid);
      if (!synthetic) expect(txidFromRawHex(tx.rawHex)).toBe(txid);
    }
  });

  it("detects raw transaction bytes that do not match the claimed txid", () => {
    const tx = fixture("enhanced-send");
    const changedLocktime = `${tx.rawHex.slice(0, -8)}01000000`;
    expect(txidFromRawHex(changedLocktime)).not.toBe(tx.txid);
  });

  it.each(fixtureNames)("decodes the real mainnet %s fixture", (name) => {
    const tx = fixture(name);
    expect(tx.txid).toMatch(/^[0-9a-f]{64}$/);
    expect(tx.explorerUrl).toBe(`https://mempool.space/tx/${tx.txid}`);
    const decoded = decodeCounterpartyTransaction(tx.rawHex, { blockIndex: tx.blockIndex, utxoSource: tx.utxoSource });
    expect(decoded.type).toBe(expectedTypes[name]);
  });

  it("identifies RC4 OP_RETURN and bare multisig carriers", () => {
    expect(extractCounterpartyData(fixture("enhanced-send").rawHex)?.encoding).toBe("opreturn");
    expect(extractCounterpartyData(fixture("mpma").rawHex)?.encoding).toBe("multisig");
  });

  it("implements the protocol decoder interface", () => {
    const tx = fixture("enhanced-send");
    expect(counterpartyDecoder.decode(tx.rawHex, { blockIndex: tx.blockIndex })).toMatchObject({
      type: "enhancedSend",
      destination: "1KKUbX65YR5V4xhFASqFELVr8ZGdYDrBys",
      quantity: 330_144_017_970n,
    });
  });

  it("extracts a taproot script-path envelope", () => {
    const rawHex = taprootFixture(`04835500${"00".repeat(20)}00f6`);
    const extracted = extractCounterpartyData(rawHex);
    expect(extracted?.encoding).toBe("taproot");
    expect(decodeCounterpartyTransaction(rawHex)).toMatchObject({ type: "sweep", flags: 0, memo: null });
  });

  it("decodes an ordinal-style taproot envelope from mainnet", () => {
    const tx = fixture("taproot-fairminter");
    expect(extractCounterpartyData(tx.rawHex)?.encoding).toBe("taproot");
    expect(decodeCounterpartyTransaction(tx.rawHex, { blockIndex: tx.blockIndex }).type).toBe("fairminter");
  });

  it("decodes v11.4 MPMA variable-length address entries", () => {
    const packedP2pkh = `01${"44".repeat(20)}`;
    const bitstream = "0" + "1" + "0000000000000000000000000000000000000000000000000000000000000001" +
      "0000000000000000000000000000000000000000000000000000000000000101" + "0" + "0";
    const padded = bitstream.padEnd(Math.ceil(bitstream.length / 8) * 8, "0");
    const bytes = Array.from({ length: padded.length / 8 }, (unused, index) => {
      void unused;
      return Number.parseInt(padded.slice(index * 8, index * 8 + 8), 2);
    });
    const data = `03` + `0001` + `15${packedP2pkh}` + bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const decoded = decodeCounterpartyData(data);
    expect(decoded.type).toBe("mpma");
    expect(decoded.sends).toEqual([{ asset: "XCP", destination: "17DxjJ9Uf3nqMPAtcBMcs2wUdoUBnJit1V", quantity: 5n, memo: null, memoIsHex: null }]);
  });

  it("decodes pool actions introduced in v11.4", () => {
    expect(decodeCounterpartyData(`78${u64(1n)}${u64(26n ** 3n)}${u64(10n)}${u64(20n)}${u64(5n)}${u64(26n ** 12n + 1n)}`)).toMatchObject({
      type: "pooldeposit", assetA: "XCP", quantityA: 10n, quantityB: 20n, minLpQuantity: 5n,
    });
    expect(decodeCounterpartyData(`79${u64(1n)}${u64(26n ** 3n)}${u64(9n)}${u64(4n)}${u64(3n)}`)).toMatchObject({
      type: "poolwithdraw", assetA: "XCP", quantity: 9n, minQuantityA: 4n, minQuantityB: 3n,
    });
  });

  it("preserves unsupported and malformed messages as unknown", () => {
    expect(decodeCounterpartyData("7f00")).toMatchObject({ type: "unknown", messageId: 127, reason: "unsupported message type" });
    expect(decodeCounterpartyData("0a00")).toMatchObject({ type: "unknown", messageId: 10 });
  });
});
