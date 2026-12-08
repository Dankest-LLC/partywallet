import { readAllNodeRows, type NodeRowsCaller } from "./nodeRows.ts";

export interface NodeHistoryRow {
  readonly tx_hash: string;
  readonly tx_type: string;
  readonly asset: string;
  readonly quantity: string;
  readonly block_index: number;
  readonly timestamp?: number;
  readonly direction: "in" | "out";
}

export interface NodeHistoryMempoolRow {
  readonly tx_hash: string;
  readonly tx_type: string;
  readonly timestamp: number | null;
}

export interface NodeHistory {
  readonly confirmed: { readonly data: NodeHistoryRow[] };
  readonly mempool: { readonly data: NodeHistoryMempoolRow[] };
  readonly truncated: boolean;
}

type Row = Record<string, unknown>;

const ALWAYS_DIVISIBLE = new Set(["DOGE", "XDP"]);

function formatDivisible(value: bigint): string {
  const whole = value / 100_000_000n;
  const fraction = (value % 100_000_000n).toString().padStart(8, "0");
  return `${whole}.${fraction}`;
}

function asRow(row: unknown, table: string): Row {
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    throw new TypeError(`${table} returned a row that is not an object`);
  }
  return row as Row;
}

function text(row: Row, key: string, table: string): string {
  const value = row[key];
  if (typeof value !== "string" || value === "") {
    throw new TypeError(`${table} row has no ${key}`);
  }
  return value;
}

function integer(row: Row, key: string, table: string): bigint {
  const value = row[key];
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  throw new TypeError(`${table} row has an unusable ${key}`);
}

async function divisibleAssets(
  call: NodeRowsCaller,
  assets: readonly string[],
): Promise<Set<string>> {
  const divisible = new Set(assets.filter((asset) => ALWAYS_DIVISIBLE.has(asset)));
  const unknown = assets.filter((asset) => !ALWAYS_DIVISIBLE.has(asset));
  if (unknown.length === 0) return divisible;
  const result = await call("get_asset_info", { assets: unknown });
  if (!Array.isArray(result)) {
    throw new TypeError("get_asset_info returned a non-array result");
  }
  for (const entry of result) {
    if (!entry || typeof entry !== "object") continue;
    const info = entry as Row;
    if (info.divisible !== true && info.divisible !== 1) continue;
    for (const name of [info.asset, info.asset_longname]) {
      if (typeof name === "string" && name !== "") divisible.add(name);
    }
  }
  return divisible;
}

async function blockTimes(
  call: NodeRowsCaller,
  rows: readonly unknown[],
): Promise<Map<number, number>> {
  const blockIndexes = [...new Set(rows.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const value = (entry as Row).block_index;
    const blockIndex = typeof value === "number" ? value : Number(value);
    return Number.isSafeInteger(blockIndex) && blockIndex > 0 ? blockIndex : null;
  }).filter((blockIndex): blockIndex is number => blockIndex !== null))];
  if (blockIndexes.length === 0) return new Map();

  let result: unknown;
  try {
    result = await call("get_blocks", { block_indexes: blockIndexes });
  } catch {
    return new Map();
  }
  if (!Array.isArray(result)) return new Map();

  const times = new Map<number, number>();
  for (const entry of result) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const block = entry as Row;
    const blockIndex = Number(block.block_index ?? block.blockIndex);
    const value = block.block_time ?? block.blockTime ?? block.time;
    const timestamp = value == null ? NaN : Number(value);
    if (Number.isSafeInteger(blockIndex) && blockIndex > 0
      && Number.isFinite(timestamp) && timestamp > 0) {
      times.set(blockIndex, timestamp);
    }
  }
  return times;
}

function ledgerRows(
  rows: readonly unknown[],
  table: string,
  kindColumn: string,
  direction: "in" | "out",
  divisible: ReadonlySet<string>,
  times: ReadonlyMap<number, number>,
): NodeHistoryRow[] {
  return rows.map((entry) => {
    const row = asRow(entry, table);
    const asset = text(row, "asset", table);
    const units = integer(row, "quantity", table);
    const blockIndex = Number(integer(row, "block_index", table));
    const timestamp = times.get(blockIndex);
    return {
      tx_hash: text(row, "event", table),
      tx_type: text(row, kindColumn, table),
      asset,
      quantity: divisible.has(asset) ? formatDivisible(units) : units.toString(),
      block_index: blockIndex,
      ...(timestamp == null ? {} : { timestamp }),
      direction,
    };
  });
}

function mempoolRows(rows: readonly unknown[]): NodeHistoryMempoolRow[] {
  return rows.map((entry) => {
    const row = asRow(entry, "get_mempool");
    const timestamp = row.timestamp;
    return {
      tx_hash: text(row, "tx_hash", "get_mempool"),
      tx_type: text(row, "category", "get_mempool"),
      timestamp: typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp : null,
    };
  });
}

/**
 * History for chains with no explorer, built from the node's own ledger:
 * credits are receipts, debits are spends, and the node's mempool holds what
 * is still pending. Rows carry no `event` key because the history model reads
 * that field as the row's kind label and derives it from `tx_type`.
 */
export async function nodeHistory(call: NodeRowsCaller, address: string): Promise<NodeHistory> {
  const ledgerParams = {
    filters: { field: "address", op: "==", value: address },
    order_by: "block_index",
    order_dir: "DESC",
  };
  const [credits, debits, pending] = await Promise.all([
    readAllNodeRows(call, "get_credits", ledgerParams),
    readAllNodeRows(call, "get_debits", ledgerParams),
    readAllNodeRows(call, "get_mempool", {
      filters: { field: "bindings", op: "LIKE", value: `%${address}%` },
    }),
  ]);

  const assets = new Set<string>();
  for (const entry of [...credits.rows, ...debits.rows]) {
    const asset = asRow(entry, "ledger").asset;
    if (typeof asset === "string" && asset !== "") assets.add(asset);
  }
  const ledgerEntries = [...credits.rows, ...debits.rows];
  const [divisible, times] = await Promise.all([
    divisibleAssets(call, [...assets]),
    blockTimes(call, ledgerEntries),
  ]);

  const data = [
    ...ledgerRows(credits.rows, "get_credits", "calling_function", "in", divisible, times),
    ...ledgerRows(debits.rows, "get_debits", "action", "out", divisible, times),
  ].sort((a, b) => b.block_index - a.block_index);

  return {
    confirmed: { data },
    mempool: { data: mempoolRows(pending.rows) },
    truncated: credits.truncated || debits.truncated || pending.truncated,
  };
}
