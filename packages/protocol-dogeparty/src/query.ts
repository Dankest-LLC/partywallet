import type { ProtocolParams, QueryClient } from "@partywallet/protocol-api";

import { addressHash160, walletToDogepartyAddress } from "./addressVersion.ts";
import { dogepartyDescriptor } from "./descriptor.ts";
import { nodeHistory, type NodeHistory } from "./nodeHistory.ts";
import { readAllNodeRows } from "./nodeRows.ts";
import { hexBytes } from "./psbt.ts";
import {
  createServerHealth,
  type ServerHealth,
  type ServerHealthOptions,
} from "./serverHealth.ts";

type Fetch = typeof globalThis.fetch;
type AddressInvalidatingFetch = Fetch & { invalidateAddress?: (address: string) => void };
type JsonObject = Record<string, unknown>;
type Network = keyof typeof dogepartyDescriptor.defaultServers;
// PartyWallet fork seam: Type the local retry-control field without adding an HTTP header.
type PartyWalletRequestInit = RequestInit & { readonly partyWalletNoRetry?: boolean };

export const EXPLORER_STALE_BLOCKS = 60;
export const EXPLORER_MAX_PAGES = 20;
export const NATIVE_BALANCE_COOLDOWN_MS = 300_000;
const ASSET_INFO_BATCH = 250;

export interface NativeBalanceSource {
  readonly id: "trezor-blockbook" | "sochain";
  readonly baseUrl: string;
}

export interface DogepartyQueryClientOptions {
  readonly network?: Network;
  readonly nodeUrls?: readonly string[];
  readonly explorerUrls?: readonly string[];
  readonly nativeBalanceSources?: readonly NativeBalanceSource[];
  readonly fetch?: Fetch;
  readonly rpcAuthorization?: string;
  readonly timeoutMs?: number;
  readonly serverHealth?: ServerHealthOptions;
}

export interface DogepartyBalances {
  readonly address: string;
  readonly data: readonly unknown[];
  readonly native: {
    readonly asset: "DOGE";
    readonly asset_longname: "";
    readonly confirmedKoinu: string;
    readonly quantity: string;
    readonly quantityKoinu: string;
    readonly source: NativeBalanceSource["id"] | "dogeparty-node";
    readonly unconfirmedKoinu: string;
  };
  readonly tokens: unknown;
  readonly truncated?: true;
}

export interface DogepartyAssetIcon {
  readonly data: Uint8Array;
  readonly contentType: string;
}

export interface DogepartyHistory {
  readonly address: string;
  readonly data: readonly unknown[];
  readonly confirmed: unknown;
  readonly mempool: unknown;
  readonly truncated?: true;
}

interface PagedRows {
  readonly payload: unknown;
  readonly truncated: boolean;
}

export interface DogepartyAddressUse {
  readonly used: boolean;
  readonly source: "explorer" | "node" | null;
}

export type DogepartyTransactionStatus =
  | Readonly<{ status: "confirmed"; confirmations: number }>
  | Readonly<{ status: "mempool" }>
  | Readonly<{ status: "unknown" }>;

export class DogepartyQueryError extends Error {
  readonly attempts: readonly string[];

  constructor(message: string, attempts: readonly string[] = []) {
    super(message);
    this.name = "DogepartyQueryError";
    this.attempts = attempts;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function normalizeRpcUrl(url: string): string {
  return url.endsWith("/rpc") ? `${url}/` : url;
}

// PartyWallet fork seam: Select a bounded, representative set of address-index UTXOs.
function sampledUtxos(result: readonly unknown[]): JsonObject[] | null {
  if (result.length === 0) return [];
  const selected: JsonObject[] = [];
  const txids = new Set<string>();
  for (const index of [0, Math.floor(result.length / 2), result.length - 1]) {
    const row = result[index];
    if (!row || typeof row !== "object" || Array.isArray(row)) return null;
    const object = row as JsonObject;
    const txid = object.txid;
    const vout = object.vout;
    if (typeof txid !== "string" || !/^[0-9a-f]{64}$/i.test(txid)) return null;
    if (typeof vout !== "number" || !Number.isSafeInteger(vout) || vout < 0) return null;
    if (!txids.has(txid)) {
      txids.add(txid);
      selected.push(object);
    }
  }
  return selected;
}

function outputPaysHash160(transaction: unknown, vout: number, expected: Uint8Array): boolean {
  if (!transaction || typeof transaction !== "object" || Array.isArray(transaction)) return false;
  const outputs = (transaction as JsonObject).vout;
  if (!Array.isArray(outputs)) return false;
  const candidate = outputs.find((output, index) => {
    if (!output || typeof output !== "object" || Array.isArray(output)) return false;
    const n = (output as JsonObject).n;
    return n === vout || (n === undefined && index === vout);
  });
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
  const script = (candidate as JsonObject).scriptPubKey;
  if (!script || typeof script !== "object" || Array.isArray(script)) return false;
  const scriptObject = script as JsonObject;
  const hashHex = Array.from(expected, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (typeof scriptObject.hex === "string" && scriptObject.hex.toLowerCase() === `76a914${hashHex}88ac`) {
    return true;
  }
  if (!Array.isArray(scriptObject.addresses)) return false;
  return scriptObject.addresses.some((address) => {
    if (typeof address !== "string") return false;
    const actual = addressHash160(address);
    return actual !== null && actual.every((byte, index) => byte === expected[index]);
  });
}

function requiredString(params: ProtocolParams, key: string): string {
  const value = params[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new TypeError(`${key} must be a non-empty string`);
  }
  return value;
}

function optionalString(params: ProtocolParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function optionalFilterValue(params: ProtocolParams, key: string): string | undefined {
  const value = params[key];
  if (typeof value === "string" && value.trim() !== "") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  return undefined;
}

function requiredHash(params: ProtocolParams): string {
  const hash = optionalString(params, "hash")
    ?? optionalString(params, "order_hash")
    ?? optionalString(params, "dispenser_hash")
    ?? optionalString(params, "tx_hash");
  if (!hash) throw new TypeError("hash must be a non-empty string");
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new TypeError("hash must be 64 hex characters");
  return hash;
}

type NodeFilter = Readonly<{ field: string; op: "=="; value: string }>;

function nodeFilter(field: string, value: string): NodeFilter {
  return { field, op: "==", value };
}

function nodeFilterParams(filters: readonly NodeFilter[]): ProtocolParams {
  return { filters: filters.length === 1 ? filters[0] : filters };
}

function uniqueNodeRows(values: readonly unknown[]): unknown[] {
  const seen = new Set<string>();
  return values.filter((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false;
    const record = row as JsonObject;
    const key = String(record.tx_hash ?? record.tx_index ?? JSON.stringify(record));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function newestOrderMatches(values: readonly unknown[]): unknown[] {
  const indexOf = (row: unknown, field: string): number => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return -1;
    const value = Number((row as JsonObject)[field]);
    return Number.isSafeInteger(value) ? value : -1;
  };
  return [...values].sort((left, right) =>
    indexOf(right, "block_index") - indexOf(left, "block_index")
    || indexOf(right, "tx1_index") - indexOf(left, "tx1_index")
    || indexOf(right, "tx0_index") - indexOf(left, "tx0_index")
  );
}

async function transactionId(hex: string, label: string): Promise<string> {
  const transaction = hexBytes(hex, label);
  const transactionBuffer = new ArrayBuffer(transaction.length);
  new Uint8Array(transactionBuffer).set(transaction);
  const first = await globalThis.crypto.subtle.digest("SHA-256", transactionBuffer);
  const second = await globalThis.crypto.subtle.digest("SHA-256", first);
  return Array.from(new Uint8Array(second).reverse(), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function rows(payload: unknown): readonly unknown[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const data = (payload as JsonObject).data;
    if (Array.isArray(data)) return data;
  }
  return [];
}

function decimalKoinu(value: unknown): bigint | null {
  if (typeof value !== "string") return null;
  const match = /^(-?)(\d+)(?:\.(\d{1,8}))?$/.exec(value);
  if (!match) return null;
  const fraction = (match[3] ?? "").padEnd(8, "0");
  const magnitude = BigInt(match[2]) * 100_000_000n + BigInt(fraction || "0");
  return match[1] === "-" ? -magnitude : magnitude;
}

function formatKoinu(value: bigint): string {
  const negative = value < 0n;
  const magnitude = negative ? -value : value;
  const whole = magnitude / 100_000_000n;
  const fraction = (magnitude % 100_000_000n).toString().padStart(8, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function nodeBalanceRow(row: unknown): {
  asset: string;
  asset_longname: string;
  quantity: string;
} {
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    throw new DogepartyQueryError("unrecognized balance row");
  }
  const { asset, asset_longname: longname, quantity, divisible } = row as JsonObject;
  const integer =
    typeof quantity === "number" && Number.isSafeInteger(quantity) && quantity >= 0
      ? BigInt(quantity)
      : typeof quantity === "string" && /^\d+$/.test(quantity)
        ? BigInt(quantity)
        : null;
  if (typeof asset !== "string" || asset === "" || integer === null) {
    throw new DogepartyQueryError("unrecognized balance row");
  }
  return {
    asset,
    asset_longname: typeof longname === "string" ? longname : "",
    quantity: divisible === true || divisible === 1 ? formatKoinu(integer) : integer.toString(),
  };
}

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("The operation was aborted", "AbortError");
}

function isMissingTransaction(error: unknown): boolean {
  return (
    error instanceof DogepartyQueryError &&
    /no such (?:mempool or blockchain )?transaction/i.test(error.message)
  );
}

function shouldFailOver(error: unknown): boolean {
  if (!(error instanceof DogepartyQueryError)) return true;
  const status = / returned HTTP (\d{3})$/.exec(error.message)?.[1];
  return status !== undefined && /^(?:401|403|404|405|5\d\d)$/.test(status);
}

function runningTipHeight(runningInfo: unknown): number {
  if (!runningInfo || typeof runningInfo !== "object") {
    throw new DogepartyQueryError("get_running_info returned an invalid result");
  }
  const running = runningInfo as JsonObject;
  const lastBlock = running.last_block;
  const tipHeight =
    lastBlock && typeof lastBlock === "object"
      ? (lastBlock as JsonObject).block_index
      : running.dogecoin_block_count;
  if (typeof tipHeight !== "number" || !Number.isSafeInteger(tipHeight)) {
    throw new DogepartyQueryError("get_running_info did not return a tip height");
  }
  return tipHeight;
}

function sourceUrl(source: NativeBalanceSource, address: string): string {
  const encodedAddress = encodeURIComponent(address);
  if (source.id === "trezor-blockbook") {
    return `${trimTrailingSlash(source.baseUrl)}/api/v2/address/${encodedAddress}?details=txids&pageSize=1`;
  }
  return `${trimTrailingSlash(source.baseUrl)}/balance/DOGE/${encodedAddress}`;
}

function nativeBalance(
  payload: unknown,
  source: NativeBalanceSource,
): { confirmedKoinu: bigint; unconfirmedKoinu: bigint } | null {
  if (!payload || typeof payload !== "object") return null;
  const object = payload as JsonObject;
  if (source.id === "trezor-blockbook") {
    if (typeof object.address !== "string" || object.address === "") return null;
    const confirmed =
      object.balance === undefined
        ? 0n
        : typeof object.balance === "string" && /^\d+$/.test(object.balance)
          ? BigInt(object.balance)
          : null;
    const unconfirmed =
      object.unconfirmedBalance === undefined
        ? 0n
        : typeof object.unconfirmedBalance === "string" && /^-?\d+$/.test(object.unconfirmedBalance)
          ? BigInt(object.unconfirmedBalance)
          : null;
    if (confirmed === null || unconfirmed === null) return null;
    return {
      confirmedKoinu: confirmed,
      unconfirmedKoinu: unconfirmed,
    };
  }
  if (object.status !== "success" || !object.data || typeof object.data !== "object") return null;
  const data = object.data as JsonObject;
  const confirmed = decimalKoinu(data.confirmed);
  const unconfirmed = decimalKoinu(data.unconfirmed);
  if (confirmed === null || unconfirmed === null) return null;
  return { confirmedKoinu: confirmed, unconfirmedKoinu: unconfirmed };
}

function createNativeBalanceHealth({
  cooldownMs = NATIVE_BALANCE_COOLDOWN_MS,
  now = Date.now,
}: ServerHealthOptions = {}): ServerHealth<NativeBalanceSource> {
  const failedAt = new Map<NativeBalanceSource, number>();
  return {
    order(sources) {
      const currentTime = now();
      return sources.filter((source) => {
        const failureTime = failedAt.get(source);
        return failureTime === undefined || currentTime - failureTime >= cooldownMs;
      });
    },
    markFailed(source) {
      failedAt.set(source, now());
    },
    markOk(source) {
      failedAt.delete(source);
    },
  };
}

export class DogepartyQueryClient implements QueryClient {
  readonly network: Network;
  readonly nodeUrls: readonly string[];
  readonly explorerUrls: readonly string[];
  readonly nativeBalanceSources: readonly NativeBalanceSource[];
  readonly #fetch: Fetch;
  readonly #rpcAuthorization: string;
  readonly #timeoutMs: number;
  readonly #rpcHealth: ServerHealth<string>;
  readonly #explorerHealth: ServerHealth<string>;
  readonly #nativeBalanceHealth: ServerHealth<NativeBalanceSource>;
  #rpcId = 0;

  constructor(options: DogepartyQueryClientOptions = {}) {
    this.network = options.network ?? "mainnet";
    this.nodeUrls = (options.nodeUrls ?? dogepartyDescriptor.defaultServers[this.network]).map(
      normalizeRpcUrl,
    );
    this.explorerUrls = (
      options.explorerUrls ?? [dogepartyDescriptor.explorer[this.network]]
    ).map(trimTrailingSlash);
    this.nativeBalanceSources =
      options.nativeBalanceSources ??
      (this.network === "mainnet" ? dogepartyDescriptor.nativeBalanceSources : []);
    this.#fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    this.#rpcAuthorization = options.rpcAuthorization ?? "Basic cnBjOnJwYw==";
    this.#timeoutMs = options.timeoutMs ?? 15000;
    this.#rpcHealth = createServerHealth(options.serverHealth);
    this.#explorerHealth = createServerHealth(options.serverHealth);
    this.#nativeBalanceHealth = createNativeBalanceHealth(options.serverHealth);
    if (typeof this.#fetch !== "function") throw new TypeError("fetch is required");
    if (this.nodeUrls.length === 0) throw new TypeError("at least one node URL is required");
    if (!Number.isInteger(this.#timeoutMs) || this.#timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
  }

  #raceTimeout<T>(promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`timed out after ${this.#timeoutMs} ms`));
      }, this.#timeoutMs);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  async #json(
    url: string,
    init?: PartyWalletRequestInit,
    health?: ServerHealth<string>,
    server = url,
  ): Promise<unknown> {
    const controller = new AbortController();
    const signal = init?.signal;
    if (signal?.aborted) throw abortReason(signal);
    const abort = () => controller.abort(signal?.reason);
    signal?.addEventListener("abort", abort, { once: true });
    let response: Response;
    try {
      response = await this.#raceTimeout(
        this.#fetch(url, { ...init, signal: controller.signal }),
      );
    } catch (error) {
      controller.abort();
      if (signal?.aborted) throw abortReason(signal);
      health?.markFailed(server);
      throw error;
    } finally {
      signal?.removeEventListener("abort", abort);
    }
    if (!response.ok) {
      const error = new DogepartyQueryError(`${url} returned HTTP ${response.status}`);
      if (shouldFailOver(error)) health?.markFailed(server);
      else health?.markOk(server);
      throw error;
    }
    health?.markOk(server);
    return response.json();
  }

  #requireExplorer(): void {
    if (this.explorerUrls.length === 0) {
      throw new DogepartyQueryError("no Dogeparty explorer configured");
    }
  }

  async #explorer(path: string): Promise<unknown> {
    this.#requireExplorer();
    const attempts: string[] = [];
    for (const baseUrl of this.#explorerHealth.order(this.explorerUrls)) {
      const url = `${baseUrl}${path}`;
      try {
        return await this.#json(url, undefined, this.#explorerHealth, baseUrl);
      } catch (error) {
        attempts.push(`${url}: ${failureMessage(error)}`);
        if (!shouldFailOver(error)) throw error;
      }
    }
    throw new DogepartyQueryError("Dogeparty explorer request failed", attempts);
  }

  async #rpc(
    method: string,
    params: ProtocolParams = {},
    signal?: AbortSignal,
    fresh = false,
  ): Promise<unknown> {
    if (signal?.aborted) throw abortReason(signal);
    const attempts: string[] = [];
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: `partywallet-query-${++this.#rpcId}`,
      method,
      params,
    });
    const orderedUrls = this.#rpcHealth.order(this.nodeUrls);
    for (const [index, url] of orderedUrls.entries()) {
      try {
        const payload = await this.#json(
          url,
          {
            method: "POST",
            // PartyWallet fork seam: Skip retries when another ordered RPC server can fail over.
            partyWalletNoRetry: index < orderedUrls.length - 1,
            // PartyWallet fork seam: Bypass local read dedupe when verifying a crossed reply.
            cache: fresh ? "reload" : "no-store",
            headers: {
              authorization: this.#rpcAuthorization,
              "content-type": "application/json",
            },
            body,
            signal,
          },
          this.#rpcHealth,
          url,
        );
        if (!payload || typeof payload !== "object") {
          throw new Error(`${url} returned an invalid JSON-RPC response`);
        }
        const response = payload as JsonObject;
        if (response.error !== undefined && response.error !== null) {
          throw new DogepartyQueryError(
            `${method} returned JSON-RPC error ${JSON.stringify(response.error)}`,
          );
        }
        if (!("result" in response)) {
          throw new Error(`${url} returned JSON-RPC without a result`);
        }
        return response.result;
      } catch (error) {
        if (signal?.aborted) throw abortReason(signal);
        attempts.push(`${url}: ${failureMessage(error)}`);
        if (!shouldFailOver(error)) throw error;
      }
    }
    throw new DogepartyQueryError(`Dogeparty RPC ${method} failed`, attempts);
  }

  // PartyWallet fork seam: Refuse address-index rows that belong to another wallet.
  async #addressRowsRpc(
    method: string,
    params: ProtocolParams,
    address: string,
  ): Promise<unknown> {
    const matches = (result: unknown): boolean => {
      if (!Array.isArray(result)) return true;
      return result.every((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
        const row = entry as JsonObject;
        if (method === "get_mempool") {
          return typeof row.bindings === "string" && row.bindings.includes(address);
        }
        return row.address === address;
      });
    };
    let result = await this.#rpc(method, params);
    if (matches(result)) return result;
    result = await this.#rpc(method, params, undefined, true);
    if (matches(result)) return result;
    (this.#fetch as AddressInvalidatingFetch).invalidateAddress?.(address);
    throw new DogepartyQueryError(
      `${method} reply did not match the requested address`,
    );
  }

  // PartyWallet fork seam: Verify sampled UTXOs against immutable Core transaction outputs.
  async #utxosMatchAddress(result: unknown, address: string): Promise<boolean> {
    if (!Array.isArray(result)) return true;
    const sampled = sampledUtxos(result);
    if (sampled === null) return false;
    if (sampled.length === 0) return true;
    const expected = addressHash160(address);
    if (expected === null) return false;
    const txhashList = sampled.map((row) => row.txid as string);
    const transactions = await this.#rpc("getrawtransaction_batch", {
      txhash_list: txhashList,
      verbose: true,
      skip_missing: true,
    });
    if (!transactions || typeof transactions !== "object" || Array.isArray(transactions)) return false;
    const byTxid = transactions as JsonObject;
    return sampled.every((row) => {
      const txid = row.txid as string;
      return outputPaysHash160(byTxid[txid] ?? byTxid[txid.toLowerCase()], row.vout as number, expected);
    });
  }

  async #addressUtxos(address: string, unconfirmed: unknown): Promise<unknown> {
    const params = { address, unconfirmed };
    let result = await this.#rpc("get_unspent_txouts", params);
    if (await this.#utxosMatchAddress(result, address)) return result;
    result = await this.#rpc("get_unspent_txouts", params, undefined, true);
    if (await this.#utxosMatchAddress(result, address)) return result;
    (this.#fetch as AddressInvalidatingFetch).invalidateAddress?.(address);
    throw new DogepartyQueryError(
      "get_unspent_txouts reply did not match the requested address",
    );
  }

  async #nodeNativeBalance(address: string): Promise<DogepartyBalances["native"]> {
    const outputs = await this.#addressUtxos(address, true);
    if (!Array.isArray(outputs)) {
      throw new DogepartyQueryError("unrecognized unspent output");
    }
    let confirmedKoinu = 0n;
    let unconfirmedKoinu = 0n;
    for (const output of outputs) {
      const { value, confirmations } = (output ?? {}) as JsonObject;
      if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 0 ||
        typeof confirmations !== "number" ||
        !Number.isSafeInteger(confirmations) ||
        confirmations < 0
      ) {
        throw new DogepartyQueryError("unrecognized unspent output");
      }
      if (confirmations > 0) confirmedKoinu += BigInt(value);
      else unconfirmedKoinu += BigInt(value);
    }
    const quantityKoinu = confirmedKoinu + unconfirmedKoinu;
    return {
      asset: "DOGE",
      asset_longname: "",
      confirmedKoinu: confirmedKoinu.toString(),
      quantity: formatKoinu(quantityKoinu),
      quantityKoinu: quantityKoinu.toString(),
      source: "dogeparty-node",
      unconfirmedKoinu: unconfirmedKoinu.toString(),
    };
  }

  async getNativeBalance(params: ProtocolParams): Promise<DogepartyBalances["native"]> {
    const address = requiredString(params, "address");
    // Ask the Dogeparty node first: it is the user's chosen server and answers browsers.
    const attempts: string[] = [];
    try {
      return await this.#nodeNativeBalance(address);
    } catch (error) {
      if (this.nativeBalanceSources.length === 0) throw error;
      attempts.push(`dogeparty-node: ${failureMessage(error)}`);
    }
    for (const source of this.#nativeBalanceHealth.order(this.nativeBalanceSources)) {
      const url = sourceUrl(source, address);
      try {
        const balance = nativeBalance(await this.#json(url), source);
        if (balance === null) throw new Error("unrecognized balance response");
        this.#nativeBalanceHealth.markOk(source);
        const quantityKoinu = balance.confirmedKoinu + balance.unconfirmedKoinu;
        return {
          asset: "DOGE",
          asset_longname: "",
          confirmedKoinu: balance.confirmedKoinu.toString(),
          quantity: formatKoinu(quantityKoinu),
          quantityKoinu: quantityKoinu.toString(),
          source: source.id,
          unconfirmedKoinu: balance.unconfirmedKoinu.toString(),
        };
      } catch (error) {
        this.#nativeBalanceHealth.markFailed(source);
        attempts.push(`${url}: ${failureMessage(error)}`);
      }
    }
    throw new DogepartyQueryError("Native DOGE balance request failed", attempts);
  }

  async getBalances(params: ProtocolParams): Promise<DogepartyBalances> {
    const address = requiredString(params, "address");
    const pendingTokens = this.#tokenBalances(address);
    const pendingNative = this.getNativeBalance({ address });
    pendingNative.catch(() => {});
    const { payload: tokens, truncated } = await pendingTokens;
    const native = await pendingNative;
    return {
      address,
      data: [native, ...rows(tokens)],
      native,
      tokens,
      ...(truncated ? { truncated: true as const } : {}),
    };
  }

  // Read token balances alone, so a native-coin source outage cannot hide them.
  async getTokenBalances(params: ProtocolParams): Promise<{ address: string; data: unknown[]; tokens: unknown; truncated?: true }> {
    const address = requiredString(params, "address");
    const { payload: tokens, truncated } = await this.#tokenBalances(address);
    return { address, data: [...rows(tokens)], tokens, ...(truncated ? { truncated: true as const } : {}) };
  }

  async #pagedExplorer(path: string): Promise<PagedRows> {
    const first = await this.#explorer(path);
    const firstRows = rows(first);
    const total = first && typeof first === "object" ? (first as JsonObject).total : undefined;
    if (typeof total !== "number" || firstRows.length === 0 || total <= firstRows.length) {
      return { payload: first, truncated: false };
    }
    const limit = firstRows.length;
    const all = [...firstRows];
    let page = 1;
    while (all.length < total && page < EXPLORER_MAX_PAGES) {
      page += 1;
      const next = rows(await this.#explorer(`${path}/${page}/${limit}`));
      if (next.length === 0) break;
      all.push(...next);
    }
    const payload = Array.isArray(first) ? all : { ...(first as JsonObject), data: all };
    return { payload, truncated: all.length < total && page >= EXPLORER_MAX_PAGES };
  }

  async #tokenBalances(address: string): Promise<PagedRows> {
    if (this.explorerUrls.length === 0) {
      return this.#nodeTokenBalances(address);
    }
    try {
      return await this.#pagedExplorer(`/api/balances/${encodeURIComponent(address)}`);
    } catch (error) {
      if (!(error instanceof DogepartyQueryError) || error.attempts.length === 0) throw error;
      return this.#nodeTokenBalances(address, error);
    }
  }

  async #nodeTokenBalances(
    address: string,
    explorerError?: DogepartyQueryError,
  ): Promise<PagedRows> {
    let result: Awaited<ReturnType<typeof readAllNodeRows>>;
    try {
      result = await readAllNodeRows(
        (method, params) => this.#addressRowsRpc(method, params, address),
        "get_balances",
        { filters: { field: "address", op: "==", value: address } },
      );
    } catch (error) {
      if (error instanceof TypeError) {
        throw new DogepartyQueryError("get_balances returned an invalid result");
      }
      // PartyWallet fork seam: Preserve crossed-reply refusals over explorer fallback context.
      if (error instanceof DogepartyQueryError && error.message.includes("reply did not match")) {
        throw error;
      }
      throw explorerError ?? error;
    }
    const data = (await this.#withAssetLongnames(result.rows)).map(nodeBalanceRow);
    return {
      payload: { data, total: data.length, ...(result.truncated ? { truncated: true } : {}) },
      truncated: result.truncated,
    };
  }

  async getMempool(params: ProtocolParams): Promise<unknown> {
    const address = requiredString(params, "address");
    if (this.explorerUrls.length === 0) return (await this.#nodeHistory(address)).mempool;
    try {
      return await this.#explorer(`/api/mempool/${encodeURIComponent(address)}`);
    } catch (error) {
      if (!(error instanceof DogepartyQueryError) || error.attempts.length === 0) throw error;
      return (await this.#nodeHistory(address, error)).mempool;
    }
  }

  async getHistory(params: ProtocolParams): Promise<DogepartyHistory> {
    const address = requiredString(params, "address");
    if (this.explorerUrls.length === 0) return this.#nodeHistoryResult(address);
    const encoded = encodeURIComponent(address);
    try {
      const [{ payload: confirmed, truncated }, mempool] = await Promise.all([
        this.#pagedExplorer(`/api/history/${encoded}`),
        this.#explorer(`/api/mempool/${encoded}`),
      ]);
      return {
        address,
        data: [...rows(mempool), ...rows(confirmed)],
        confirmed,
        mempool,
        ...(truncated ? { truncated: true as const } : {}),
      };
    } catch (error) {
      if (!(error instanceof DogepartyQueryError) || error.attempts.length === 0) throw error;
      return this.#nodeHistoryResult(address, error);
    }
  }

  async #nodeHistory(address: string, explorerError?: DogepartyQueryError): Promise<NodeHistory> {
    try {
      // PartyWallet fork seam: Validate each address-index history page before transforming it.
      return await nodeHistory((method, params) => {
        if (method === "get_credits" || method === "get_debits" || method === "get_mempool") {
          return this.#addressRowsRpc(method, params, address);
        }
        return this.#rpc(method, params);
      }, address);
    } catch (error) {
      if (error instanceof TypeError) {
        throw new DogepartyQueryError("node history returned an invalid result");
      }
      // PartyWallet fork seam: Preserve crossed-reply refusals over explorer fallback context.
      if (error instanceof DogepartyQueryError && error.message.includes("reply did not match")) {
        throw error;
      }
      throw explorerError ?? error;
    }
  }

  async #nodeHistoryResult(
    address: string,
    explorerError?: DogepartyQueryError,
  ): Promise<DogepartyHistory> {
    const { confirmed, mempool, truncated } = await this.#nodeHistory(address, explorerError);
    return {
      address,
      data: [...mempool.data, ...confirmed.data],
      confirmed,
      mempool,
      ...(truncated ? { truncated: true as const } : {}),
    };
  }

  async isAddressUsed(params: ProtocolParams): Promise<DogepartyAddressUse> {
    const address = requiredString(params, "address");
    const encoded = encodeURIComponent(address);
    const answers =
      this.explorerUrls.length === 0
        ? []
        : await Promise.allSettled([
            this.#explorer(`/api/history/${encoded}`),
            this.#explorer(`/api/mempool/${encoded}`),
          ]);
    for (const answer of answers) {
      if (answer.status === "fulfilled" && rows(answer.value).length > 0) {
        return { used: true, source: "explorer" };
      }
    }
    const outputs = await this.#addressUtxos(address, true);
    if (!Array.isArray(outputs)) {
      throw new DogepartyQueryError("unrecognized unspent output");
    }
    return outputs.length > 0 ? { used: true, source: "node" } : { used: false, source: null };
  }

  getUtxos(params: ProtocolParams): Promise<unknown> {
    const address = requiredString(params, "address");
    return this.#addressUtxos(address, params.unconfirmed ?? true);
  }

  async getRawTransaction(params: ProtocolParams): Promise<string> {
    const txid = requiredString(params, "txid").trim();
    if (!/^[0-9a-f]{64}$/i.test(txid)) {
      throw new TypeError("txid must be a 32-byte hexadecimal string");
    }
    const previous = await this.#rpc("getrawtransaction", {
      tx_hash: txid,
      verbose: true,
    });
    const hex =
      typeof previous === "string"
        ? previous
        : previous && typeof previous === "object" && "hex" in previous
          ? (previous as { hex?: unknown }).hex
          : undefined;
    if (typeof hex !== "string") {
      throw new TypeError(`getrawtransaction returned no hex for ${txid}`);
    }
    if ((await transactionId(hex, `previous transaction ${txid}`)) !== txid.toLowerCase()) {
      throw new DogepartyQueryError(`getrawtransaction returned the wrong transaction for ${txid}`);
    }
    return hex;
  }

  async getTransactionStatus(
    params: Readonly<{ txid: string; signal?: AbortSignal }>,
  ): Promise<DogepartyTransactionStatus> {
    const txid = requiredString(params, "txid").trim();
    if (!/^[0-9a-f]{64}$/i.test(txid)) {
      throw new TypeError("txid must be a 32-byte hexadecimal string");
    }
    let transaction: unknown;
    try {
      transaction = await this.#rpc(
        "getrawtransaction",
        { tx_hash: txid, verbose: true },
        params.signal,
      );
    } catch (error) {
      if (isMissingTransaction(error)) return { status: "unknown" };
      throw error;
    }
    if (!transaction || typeof transaction !== "object" || Array.isArray(transaction)) {
      throw new DogepartyQueryError("getrawtransaction returned an invalid transaction");
    }
    const confirmations = (transaction as JsonObject).confirmations;
    if (confirmations === undefined || confirmations === 0) return { status: "mempool" };
    if (typeof confirmations === "number" && Number.isFinite(confirmations) && confirmations >= 1) {
      return { status: "confirmed", confirmations };
    }
    throw new DogepartyQueryError("getrawtransaction returned invalid confirmations");
  }

  async getAssetInfo(params: ProtocolParams): Promise<unknown> {
    const asset = requiredString(params, "asset");
    if (this.explorerUrls.length === 0) return this.#nodeAssetInfo(asset);
    let metadata: unknown;
    try {
      metadata = await this.#explorer(`/api/asset/${encodeURIComponent(asset)}`);
    } catch (error) {
      if (!(error instanceof DogepartyQueryError) || error.attempts.length === 0) throw error;
      return this.#nodeAssetInfo(asset);
    }
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return metadata;
    return this.#withIconUrl(metadata as JsonObject, asset);
  }

  async searchAssets(params: ProtocolParams): Promise<unknown[]> {
    const query = requiredString(params, "query").toUpperCase();
    const row = await this.getAssetInfo({ asset: query });
    return row && typeof row === "object" && !Array.isArray(row) ? [row] : [];
  }

  async getTransaction(params: ProtocolParams): Promise<unknown> {
    const txid = optionalString(params, "txid") ?? optionalString(params, "tx_hash");
    if (!txid || !/^[0-9a-f]{64}$/i.test(txid)) {
      throw new TypeError("txid must be a 32-byte hexadecimal string");
    }
    const transactions = await this.#nodeRows(
      "get_transactions",
      [nodeFilter("tx_hash", txid)],
    );
    return transactions[0] ?? null;
  }

  #withIconUrl(info: JsonObject, asset: string): JsonObject {
    const iconUrl = this.getAssetIconUrl(asset);
    return iconUrl === null ? { ...info } : { ...info, iconUrl };
  }

  async #nodeAssetInfo(asset: string): Promise<unknown> {
    const result = await this.#rpc("get_asset_info", { assets: [asset] });
    const match = rows(result).find(
      (row): row is JsonObject =>
        !!row &&
        typeof row === "object" &&
        ((row as JsonObject).asset === asset || (row as JsonObject).asset_longname === asset),
    );
    return match ? this.#withIconUrl(match, asset) : null;
  }

  /** Read many assets' node info in one get_asset_info call per 250 assets; unknown assets are left out. */
  async getAssetsInfo(params: ProtocolParams): Promise<unknown[]> {
    const value = params.assets;
    if (!Array.isArray(value)) throw new TypeError("assets must be an array");
    const assets = [...new Set(value.map((asset) => String(asset).trim()).filter(Boolean))];
    const found: unknown[] = [];
    for (let start = 0; start < assets.length; start += ASSET_INFO_BATCH) {
      const result = await this.#rpc("get_asset_info", { assets: assets.slice(start, start + ASSET_INFO_BATCH) });
      found.push(...rows(result));
    }
    return found;
  }

  async #withAssetLongnames(values: readonly unknown[]): Promise<unknown[]> {
    const assets = [...new Set(values.flatMap((row) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) return [];
      const record = row as JsonObject;
      return typeof record.asset === "string" && /^A\d+$/.test(record.asset)
        && !(typeof record.asset_longname === "string" && record.asset_longname !== "")
        ? [record.asset]
        : [];
    }))];
    if (assets.length === 0) return [...values];
    let infoRows: unknown[];
    try {
      infoRows = await this.getAssetsInfo({ assets });
    } catch {
      return [...values];
    }
    const longnameByAsset = new Map<string, string>();
    for (const info of infoRows) {
      if (!info || typeof info !== "object" || Array.isArray(info)) continue;
      const { asset, asset_longname: longname } = info as JsonObject;
      if (typeof asset === "string" && typeof longname === "string" && longname !== "") {
        longnameByAsset.set(asset, longname);
      }
    }
    return values.map((row) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) return row;
      const record = row as JsonObject;
      const longname = typeof record.asset === "string" ? longnameByAsset.get(record.asset) : undefined;
      return longname ? { ...record, asset_longname: longname } : row;
    });
  }

  getAssetIconUrl(asset: string): string | null {
    if (asset.trim() === "") throw new TypeError("asset must be a non-empty string");
    if (this.explorerUrls.length === 0) return null;
    return `${this.explorerUrls[0]}/icon/${encodeURIComponent(asset)}.png`;
  }

  async getAssetIcon(params: ProtocolParams): Promise<DogepartyAssetIcon> {
    const asset = requiredString(params, "asset");
    this.#requireExplorer();
    const path = `/icon/${encodeURIComponent(asset)}.png`;
    const attempts: string[] = [];
    for (const baseUrl of this.explorerUrls) {
      const url = `${baseUrl}${path}`;
      const controller = new AbortController();
      try {
        const response = await this.#raceTimeout(
          this.#fetch(url, { signal: controller.signal }),
        ).catch((error: unknown) => {
          controller.abort();
          throw error;
        });
        if (!response.ok) {
          throw new DogepartyQueryError(`${url} returned HTTP ${response.status}`);
        }
        return {
          data: new Uint8Array(await response.arrayBuffer()),
          contentType: response.headers.get("content-type") ?? "application/octet-stream",
        };
      } catch (error) {
        attempts.push(`${url}: ${failureMessage(error)}`);
        if (!shouldFailOver(error)) throw error;
      }
    }
    throw new DogepartyQueryError("Dogeparty asset icon request failed", attempts);
  }

  async #nodeRows(
    method: "get_balances" | "get_dispensers" | "get_issuances" | "get_order_matches" | "get_orders" | "get_transactions",
    filters: readonly NodeFilter[],
  ): Promise<unknown[]> {
    const { rows } = await readAllNodeRows(
      this.#rpc.bind(this),
      method,
      nodeFilterParams(filters),
    );
    return rows;
  }

  async #latestNodeRows(
    method: "get_order_matches",
    filters: readonly NodeFilter[],
    limit: number,
  ): Promise<unknown[]> {
    const result = await this.#rpc(method, {
      ...(filters.length > 0 ? nodeFilterParams(filters) : {}),
      order_by: "block_index",
      order_dir: "DESC",
      limit,
    });
    if (!Array.isArray(result)) throw new DogepartyQueryError(`${method} returned an invalid result`);
    return result;
  }

  async getIssuances(params: ProtocolParams): Promise<unknown[]> {
    const issuer = requiredString(params, "issuer");
    return this.#withAssetLongnames(
      await this.#nodeRows("get_issuances", [nodeFilter("issuer", issuer)]),
    );
  }

  async getAssetHolders(params: ProtocolParams): Promise<unknown[]> {
    const asset = requiredString(params, "asset");
    const result = await readAllNodeRows(
      this.#rpc.bind(this),
      "get_balances",
      nodeFilterParams([nodeFilter("asset", asset)]),
    );
    if (result.truncated) {
      throw new DogepartyQueryError("get_balances holder list exceeded the page limit");
    }
    return result.rows;
  }

  async getDispensers(params: ProtocolParams = {}): Promise<unknown[]> {
    const address = optionalString(params, "address");
    const protocolAddress = address
      ? walletToDogepartyAddress(address, this.network)
      : undefined;
    const asset = optionalString(params, "asset");
    const hash = optionalString(params, "hash") ?? optionalString(params, "tx_hash");
    if (hash) return this.#nodeRows("get_dispensers", [nodeFilter("tx_hash", hash)]);
    if (protocolAddress && asset) {
      return this.#nodeRows("get_dispensers", [
        nodeFilter("source", protocolAddress),
        nodeFilter("asset", asset),
      ]);
    }
    if (protocolAddress) return this.#nodeRows("get_dispensers", [nodeFilter("source", protocolAddress)]);
    if (asset) return this.#nodeRows("get_dispensers", [nodeFilter("asset", asset)]);
    return this.#nodeRows("get_dispensers", []);
  }

  async getDispenser(params: ProtocolParams): Promise<unknown> {
    const hash = requiredHash(params);
    const rows = await this.getDispensers({ hash });
    return rows[0] ?? null;
  }

  async getOrders(params: ProtocolParams = {}): Promise<unknown[]> {
    const address = optionalString(params, "address");
    const protocolAddress = address
      ? walletToDogepartyAddress(address, this.network)
      : undefined;
    const asset = optionalString(params, "asset");
    const asset1 = optionalString(params, "asset1");
    const asset2 = optionalString(params, "asset2");
    const status = optionalString(params, "status");
    const statusFilters = status ? [nodeFilter("status", status)] : [];
    const hash = optionalString(params, "hash") ?? optionalString(params, "tx_hash");
    if (hash) return this.#nodeRows("get_orders", [nodeFilter("tx_hash", hash)]);
    if (protocolAddress) return this.#nodeRows("get_orders", [nodeFilter("source", protocolAddress), ...statusFilters]);
    if (asset1 && asset2) {
      const [forward, reverse] = await Promise.all([
        this.#nodeRows("get_orders", [nodeFilter("give_asset", asset1), nodeFilter("get_asset", asset2), ...statusFilters]),
        this.#nodeRows("get_orders", [nodeFilter("give_asset", asset2), nodeFilter("get_asset", asset1), ...statusFilters]),
      ]);
      return uniqueNodeRows([...forward, ...reverse]);
    }
    if (asset) {
      const [giving, getting] = await Promise.all([
        this.#nodeRows("get_orders", [nodeFilter("give_asset", asset), ...statusFilters]),
        this.#nodeRows("get_orders", [nodeFilter("get_asset", asset), ...statusFilters]),
      ]);
      return uniqueNodeRows([...giving, ...getting]);
    }
    return this.#nodeRows("get_orders", statusFilters);
  }

  async getOrder(params: ProtocolParams): Promise<unknown> {
    const hash = requiredHash(params);
    const rows = await this.getOrders({ hash });
    return rows[0] ?? null;
  }

  async getBlocks(params: ProtocolParams): Promise<unknown[]> {
    const value = params.blockIndexes ?? params.block_indexes;
    if (!Array.isArray(value) || value.length === 0) {
      throw new TypeError("blockIndexes must be a non-empty array");
    }
    const blockIndexes = [...new Set(value.map((blockIndex) => Number(blockIndex)))];
    if (blockIndexes.some((blockIndex) => !Number.isSafeInteger(blockIndex) || blockIndex <= 0)) {
      throw new TypeError("blockIndexes must contain positive integers");
    }
    const result = await this.#rpc("get_blocks", { block_indexes: blockIndexes });
    if (!Array.isArray(result)) throw new DogepartyQueryError("get_blocks returned an invalid result");
    return result;
  }

  async getOrderMatches(params: ProtocolParams = {}): Promise<unknown[]> {
    const address = optionalString(params, "address");
    const protocolAddress = address
      ? walletToDogepartyAddress(address, this.network)
      : undefined;
    const status = optionalString(params, "status");
    const statusFilters = status ? [nodeFilter("status", status)] : [];
    const asset1 = optionalString(params, "asset1");
    const asset2 = optionalString(params, "asset2");
    const blockIndex = optionalFilterValue(params, "blockIndex")
      ?? optionalFilterValue(params, "block_index");
    const orderHash = optionalString(params, "orderHash")
      ?? optionalString(params, "order_hash");
    if (blockIndex) {
      return this.#nodeRows("get_order_matches", [
        nodeFilter("block_index", blockIndex),
        ...statusFilters,
      ]);
    }
    if (orderHash) {
      const [first, second] = await Promise.all([
        this.#nodeRows("get_order_matches", [nodeFilter("tx0_hash", orderHash), ...statusFilters]),
        this.#nodeRows("get_order_matches", [nodeFilter("tx1_hash", orderHash), ...statusFilters]),
      ]);
      return uniqueNodeRows([...first, ...second]);
    }
    if (asset1 && asset2) {
      const [forward, reverse] = await Promise.all([
        this.#nodeRows("get_order_matches", [
          nodeFilter("forward_asset", asset1),
          nodeFilter("backward_asset", asset2),
          ...statusFilters,
        ]),
        this.#nodeRows("get_order_matches", [
          nodeFilter("forward_asset", asset2),
          nodeFilter("backward_asset", asset1),
          ...statusFilters,
        ]),
      ]);
      const pair = newestOrderMatches(uniqueNodeRows([...forward, ...reverse]));
      return protocolAddress
        ? pair.filter((row) => row && typeof row === "object" && !Array.isArray(row)
          && ((row as JsonObject).tx0_address === protocolAddress
            || (row as JsonObject).tx1_address === protocolAddress))
        : pair;
    }
    const asset = optionalString(params, "asset");
    const latest = Number(params.latest);
    // Read only the newest matches, one request per filter, when the caller asks for a bounded page.
    if (!protocolAddress && Number.isSafeInteger(latest) && latest > 0) {
      const sides = asset
        ? [[nodeFilter("forward_asset", asset)], [nodeFilter("backward_asset", asset)]]
        : [[]];
      const pages = await Promise.all(sides.map((side) => this.#latestNodeRows(
        "get_order_matches",
        [...side, ...statusFilters],
        latest,
      )));
      return newestOrderMatches(uniqueNodeRows(pages.flat())).slice(0, latest);
    }
    if (!protocolAddress && asset) {
      const [forward, backward] = await Promise.all([
        this.#nodeRows("get_order_matches", [nodeFilter("forward_asset", asset), ...statusFilters]),
        this.#nodeRows("get_order_matches", [nodeFilter("backward_asset", asset), ...statusFilters]),
      ]);
      return newestOrderMatches(uniqueNodeRows([...forward, ...backward]));
    }
    if (!protocolAddress) return this.#nodeRows("get_order_matches", statusFilters);
    const [first, second] = await Promise.all([
      this.#nodeRows("get_order_matches", [
        nodeFilter("tx0_address", protocolAddress),
        ...statusFilters,
      ]),
      this.#nodeRows("get_order_matches", [
        nodeFilter("tx1_address", protocolAddress),
        ...statusFilters,
      ]),
    ]);
    return uniqueNodeRows([...first, ...second]);
  }

  /**
   * Dogecoin Core reports its fee estimate per kB; action screens read
   * fee_info in koinu per byte, so the estimate is rounded up to that unit.
   * An unavailable or invalid estimate yields no fee_info instead of an error.
   */
  async #nodeFeeInfo(): Promise<{ fee_info?: { optimal: string; low_priority: string } }> {
    let feePerKb: unknown;
    try {
      feePerKb = await this.#rpc("fee_per_kb");
    } catch {
      return {};
    }
    if (typeof feePerKb !== "number" || !Number.isSafeInteger(feePerKb) || feePerKb <= 0) {
      return {};
    }
    const rate = String(Math.ceil(feePerKb / 1000));
    return { fee_info: { optimal: rate, low_priority: rate } };
  }

  async getNetworkInfo(): Promise<unknown> {
    const [explorerResult, runningResult] = await Promise.allSettled([
      this.explorerUrls.length === 0 ? Promise.resolve(null) : this.#explorer("/api/network"),
      this.#rpc("get_running_info"),
    ]);
    if (runningResult.status === "rejected") throw runningResult.reason;
    const explorer = explorerResult.status === "fulfilled" ? explorerResult.value : null;
    const tipHeight = runningTipHeight(runningResult.value);
    if (!explorer || typeof explorer !== "object" || Array.isArray(explorer)) {
      return {
        ...(await this.#nodeFeeInfo()),
        explorer,
        block_height: tipHeight,
        tipHeight,
        explorerHeight: null,
        explorerLagBlocks: null,
        explorerStale: false,
      };
    }
    const result = explorer as JsonObject;
    const networkInfo = result.network_info;
    const networks =
      networkInfo && typeof networkInfo === "object" && !Array.isArray(networkInfo)
        ? (networkInfo as JsonObject)
        : {};
    const selected = networks[this.network];
    const selectedHeight =
      selected && typeof selected === "object" && !Array.isArray(selected)
        ? (selected as JsonObject).block_height
        : undefined;
    const explorerHeight = Number.isSafeInteger(selectedHeight)
      ? (selectedHeight as number)
      : Number.isSafeInteger(result.block_height)
        ? (result.block_height as number)
        : null;
    const explorerLagBlocks = explorerHeight === null ? null : tipHeight - explorerHeight;
    const nodeFee = result.fee_info == null ? await this.#nodeFeeInfo() : {};
    return {
      ...result,
      ...nodeFee,
      block_height: tipHeight,
      tipHeight,
      explorerHeight,
      explorerLagBlocks,
      explorerStale:
        explorerLagBlocks !== null && explorerLagBlocks > EXPLORER_STALE_BLOCKS,
      network_info: {
        ...networks,
        [this.network]: {
          ...(selected && typeof selected === "object" && !Array.isArray(selected)
            ? selected
            : {}),
          block_height: tipHeight,
        },
      },
    };
  }
}

export function createDogepartyQueryClient(
  options: DogepartyQueryClientOptions = {},
): DogepartyQueryClient {
  return new DogepartyQueryClient(options);
}
