import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  decodeDogepartyData,
  decodeDogepartyTransaction,
  dogepartyDecoder,
  extractDogepartyData,
} from "../../../../packages/protocol-dogeparty/src/decoder";
import { PREFIX_SWITCH_HEIGHT } from "../../../../packages/protocol-dogeparty/src/descriptor";

interface TransactionFixture {
  network: string;
  txid?: string;
  blockHeight: number;
  rawTransaction: string;
  encoding?: string;
  synthetic?: boolean;
  expected: Record<string, unknown>;
  knownDispenser?: string;
}

interface MessageFixture {
  synthetic: boolean;
  messageHex: string;
  expected: Record<string, unknown>;
}

interface ArchiveQueryRecord {
  observedAt: string;
  kind: "archive-count" | "raw-carrier-scan";
  query: string;
  responseField?: string;
  sampleSize?: number;
  transactionIndexRange?: [number, number];
  encodingsFound?: string[];
  resultCount: number;
}

interface FixtureIndexEntry {
  fixture: string;
  type: string;
  encoding?: string;
  txid?: string;
  synthetic?: boolean;
  archiveQuery?: ArchiveQueryRecord;
}

const fixtureDirectory = fileURLToPath(new URL("../../../fixtures/dogeparty/txs/", import.meta.url));

function transactionFixture(name: string): TransactionFixture {
  return JSON.parse(readFileSync(`${fixtureDirectory}/${name}.json`, "utf8")) as TransactionFixture;
}

function messageFixture(name: string): MessageFixture {
  return JSON.parse(readFileSync(`${fixtureDirectory}/${name}.json`, "utf8")) as MessageFixture;
}

function fixtureIndex(): FixtureIndexEntry[] {
  return JSON.parse(readFileSync(`${fixtureDirectory}/index.json`, "utf8")) as FixtureIndexEntry[];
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
  let offset = 4;
  const stripped: Buffer[] = [bytes.subarray(0, offset)];
  const hasWitness = bytes[offset] === 0 && bytes[offset + 1] !== 0;
  if (hasWitness) offset += 2;
  const inputs = compactSize(bytes, offset);
  stripped.push(bytes.subarray(offset, offset + inputs.size));
  offset += inputs.size;
  for (let index = 0; index < inputs.value; index += 1) {
    const start = offset;
    offset += 36;
    const script = compactSize(bytes, offset);
    offset += script.size + script.value + 4;
    stripped.push(bytes.subarray(start, offset));
  }
  const outputs = compactSize(bytes, offset);
  stripped.push(bytes.subarray(offset, offset + outputs.size));
  offset += outputs.size;
  for (let index = 0; index < outputs.value; index += 1) {
    const start = offset;
    offset += 8;
    const script = compactSize(bytes, offset);
    offset += script.size + script.value;
    stripped.push(bytes.subarray(start, offset));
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
  const first = createHash("sha256").update(Buffer.concat(stripped)).digest();
  return Buffer.from(createHash("sha256").update(first).digest()).reverse().toString("hex");
}

function u16(value: number): string {
  return value.toString(16).padStart(4, "0");
}

function u32(value: number): string {
  return value.toString(16).padStart(8, "0");
}

function u64(value: bigint): string {
  return value.toString(16).padStart(16, "0");
}

function mpmaMessage(): string {
  const packedAddress = `1e${"44".repeat(20)}`;
  const bits = `0${"1"}${"0".repeat(63)}1${u64(5n).split("").map((digit) => Number.parseInt(digit, 16).toString(2).padStart(4, "0")).join("")}00`;
  const padded = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
  const bytes = Array.from({ length: padded.length / 8 }, (unused, index) => {
    void unused;
    return Number.parseInt(padded.slice(index * 8, index * 8 + 8), 2).toString(16).padStart(2, "0");
  }).join("");
  return `03${u16(1)}${packedAddress}${bytes}`;
}

describe("Dogeparty decoder", () => {
  it("records without replaying the synthetic archive queries and verifies every real fixture by txid", () => {
    const index = fixtureIndex();
    const fixtureNames = readdirSync(fixtureDirectory)
      .filter((name) => name.endsWith(".json") && name !== "index.json")
      .map((name) => name.slice(0, -5))
      .sort();
    expect(index.map(({ fixture }) => fixture).sort()).toEqual(fixtureNames);

    const synthetic = index.filter((entry) => entry.synthetic);
    expect(synthetic.map(({ fixture }) => fixture).sort()).toEqual(["bet", "pubkeyhash", "rps", "rpsresolve"]);
    expect(synthetic.length).toBeLessThanOrEqual(4);

    const archiveQueries = Object.fromEntries(synthetic.map(({ fixture, archiveQuery }) => [fixture, archiveQuery]));
    expect(archiveQueries.bet).toMatchObject({
      kind: "archive-count",
      query: "GET /api/network",
      responseField: "stats_info.mainnet.bets",
      resultCount: 0,
    });
    expect(archiveQueries.rps).toMatchObject({
      kind: "archive-count",
      query: "GET /api/network",
      responseField: "stats_info.mainnet.rps",
      resultCount: 0,
    });
    expect(archiveQueries.rpsresolve).toMatchObject({
      kind: "archive-count",
      query: "GET /api/network",
      responseField: "stats_info.mainnet.rps",
      resultCount: 0,
    });
    expect(archiveQueries.pubkeyhash).toMatchObject({
      kind: "raw-carrier-scan",
      query: "GET /api/tx/{transactionIndex}, then getrawtransaction(tx_hash)",
      sampleSize: 55,
      transactionIndexRange: [1_000, 350_000],
      encodingsFound: ["multisig", "opreturn"],
      resultCount: 0,
    });

    for (const entry of index.filter((candidate) => !candidate.synthetic)) {
      const fixture = transactionFixture(entry.fixture);
      expect(fixture.network).toBe("mainnet");
      expect(fixture.txid).toMatch(/^[0-9a-f]{64}$/);
      expect(entry.txid).toBe(fixture.txid);
      expect(txidFromRawHex(fixture.rawTransaction)).toBe(fixture.txid);
    }

    for (const entry of synthetic) {
      const fixture = JSON.parse(readFileSync(`${fixtureDirectory}/${entry.fixture}.json`, "utf8")) as {
        synthetic?: boolean;
        archiveQuery?: ArchiveQueryRecord;
      };
      expect(fixture.synthetic).toBe(true);
      expect(fixture.archiveQuery).toEqual(entry.archiveQuery);
      expect(fixture.archiveQuery?.observedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(fixture.archiveQuery?.query).toMatch(/^(GET \/api\/)/);
      expect(fixture.archiveQuery?.resultCount).toBe(0);
      expect(entry.txid).toBeUndefined();
    }
  });

  it("selects CNTRPRTY before the switch and DOGEPRTY from the switch height", () => {
    const before = transactionFixture("8946f8049ee495476c9af936f289f01ef5c6f53087d7eb77eba162be1e6e63c5");
    const after = transactionFixture("be8c2d719d254a439415f0420e4fda6774071368ccfe51d089b628df00d6cb09");
    expect(before.blockHeight).toBeLessThan(PREFIX_SWITCH_HEIGHT);
    expect(after.blockHeight).toBeGreaterThanOrEqual(PREFIX_SWITCH_HEIGHT);
    expect(extractDogepartyData(before.rawTransaction, before.blockHeight)).toMatchObject({ prefix: "CNTRPRTY", encoding: "multisig" });
    expect(extractDogepartyData(after.rawTransaction, after.blockHeight)).toMatchObject({ prefix: "DOGEPRTY", encoding: "opreturn" });
    expect(extractDogepartyData(before.rawTransaction, PREFIX_SWITCH_HEIGHT)).toBeNull();
    expect(extractDogepartyData(after.rawTransaction, PREFIX_SWITCH_HEIGHT - 1)).toBeNull();
  });

  it("extracts and decodes opreturn, multisig, and pubkeyhash carriers", () => {
    const before = transactionFixture("8946f8049ee495476c9af936f289f01ef5c6f53087d7eb77eba162be1e6e63c5");
    const after = transactionFixture("be8c2d719d254a439415f0420e4fda6774071368ccfe51d089b628df00d6cb09");
    const pubkeyhash = transactionFixture("pubkeyhash");
    expect(decodeDogepartyTransaction(before.rawTransaction, { blockIndex: before.blockHeight })).toMatchObject({ type: "issuance", encoding: "multisig" });
    expect(decodeDogepartyTransaction(after.rawTransaction, { blockIndex: after.blockHeight })).toMatchObject({ type: "order", expiration: 129_600, feeRequired: 0n, encoding: "opreturn" });
    expect(decodeDogepartyTransaction(pubkeyhash.rawTransaction, { blockIndex: pubkeyhash.blockHeight })).toMatchObject({ type: "send", asset: "XDP", quantity: 123n, encoding: "pubkeyhash" });
  });

  it.each(["bet", "rps", "rpsresolve"])("decodes the explicit %s protocol fixture", (name) => {
    const fixture = messageFixture(name);
    const decoded = decodeDogepartyData(fixture.messageHex, { blockIndex: 5_000_000 });
    const expected = Object.fromEntries(Object.entries(fixture.expected).map(([key, value]) => {
      return [key, ["wagerQuantity", "counterwagerQuantity", "wager"].includes(key) ? BigInt(value as string) : value];
    }));
    expect(decoded).toMatchObject(expected);
  });

  it("recognises dispense only through a known dispenser destination", () => {
    const fixture = transactionFixture("dispense");
    expect(decodeDogepartyTransaction(fixture.rawTransaction, { blockIndex: fixture.blockHeight })).toMatchObject({ type: "unknown", messageId: null });
    expect(decodeDogepartyData("0d")).toMatchObject({ type: "unknown", messageId: 13 });
    expect(dogepartyDecoder.decode(fixture.rawTransaction, { blockIndex: fixture.blockHeight, knownDispensers: [{ source: fixture.knownDispenser }] })).toMatchObject({
      type: "dispense",
      messageId: 13,
      destination: fixture.knownDispenser,
      dogeAmount: 25_000_000_000n,
      encoding: "synthetic",
    });
  });

  it("decodes every v9.62 message id", () => {
    const address = `1e${"33".repeat(20)}`;
    const standardIssuance = `14${u64(26n ** 4n)}${u64(10n)}01000000${u32(0)}00000000`;
    const subassetIssuance = `15${u64(26n ** 12n + 1n)}${u64(10n)}01000001` + "01";
    const messages: Array<[string, string]> = [
      [`00${"00".repeat(3)}${u64(1n)}${u64(2n)}`, "send"],
      [`02${u64(1n)}${u64(2n)}${address}`, "enhancedSend"],
      [mpmaMessage(), "mpma"],
      [`04${address}01`, "sweep"],
      [`0a${u64(1n)}${u64(2n)}${u64(0n)}${u64(3n)}${u16(4)}${u64(5n)}`, "order"],
      [`0b${"11".repeat(64)}`, "btcpay"],
      [`0c${u64(1n)}${u64(2n)}${u64(3n)}${u64(4n)}00`, "dispenser"],
      [standardIssuance, "issuance"],
      [subassetIssuance, "issuance"],
      [`1e${u32(1)}3ff0000000000000${u32(0)}`, "broadcast"],
      [messageFixture("bet").messageHex, "bet"],
      [`32${u64(1n)}${u64(26n ** 4n)}${u64(1n)}`, "dividend"],
      ["3c", "burn"],
      [`46${"22".repeat(32)}`, "cancel"],
      [messageFixture("rps").messageHex, "rps"],
      [messageFixture("rpsresolve").messageHex, "rpsresolve"],
      [`6e${u64(26n ** 4n)}${u64(2n)}`, "destroy"],
    ];
    expect(messages.map(([message]) => decodeDogepartyData(message, { blockIndex: 5_000_000 }).type)).toEqual(messages.map(([, type]) => type));
  });

  it("preserves unsupported and malformed messages as unknown", () => {
    expect(decodeDogepartyData("7f00")).toMatchObject({ type: "unknown", messageId: 127, reason: "unsupported message type" });
    expect(decodeDogepartyData("50ff")).toMatchObject({ type: "unknown", messageId: 80 });
  });
});
