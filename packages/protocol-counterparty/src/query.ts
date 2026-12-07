import type { ProtocolParams, QueryClient } from "@partywallet/protocol-api";

import { legacyJsonToCip25 } from "./cip25.ts";
import { counterpartyDescriptor } from "./descriptor.ts";
import {
  createServerHealth,
  type ServerHealth,
  type ServerHealthOptions,
} from "./serverHealth.ts";

export const COUNTERPARTY_CORE_FEE_ESTIMATE_PATH =
  "/v2/bitcoin/estimatesmartfee";

type UnknownRecord = Record<string, unknown>;
type QueryParams = ProtocolParams & Readonly<{ signal?: AbortSignal }>;
export type QueryFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface CounterpartyQueryClientOptions {
  servers?: readonly string[];
  coreUrls?: readonly string[];
  explorer?: string;
  explorers?: readonly string[];
  reputationUrl?: string;
  fetch?: QueryFetch;
  timeoutMs?: number;
  serverHealth?: ServerHealthOptions;
}

export interface AssetIcon {
  data: Uint8Array;
  contentType: string;
}

export interface AddressUsage {
  used: boolean;
  source: "events" | "utxos" | null;
}

export type TransactionStatus =
  | Readonly<{ status: "confirmed"; confirmations: number }>
  | Readonly<{ status: "mempool" }>
  | Readonly<{ status: "unknown" }>;

export class QueryHttpError extends Error {
  readonly status: number;
  readonly url: string;
  readonly body: unknown;

  constructor(status: number, url: string, body: unknown) {
    super(`Query request failed with HTTP ${status}: ${url}`);
    this.name = "QueryHttpError";
    this.status = status;
    this.url = url;
    this.body = body;
  }
}

export class QueryTimeoutError extends Error {
  readonly url: string;
  readonly timeoutMs: number;

  constructor(url: string, timeoutMs: number) {
    super(`${url}: timed out after ${timeoutMs} ms`);
    this.name = "QueryTimeoutError";
    this.url = url;
    this.timeoutMs = timeoutMs;
  }
}

function isRecord(value: unknown): value is UnknownRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function resultList(body: unknown): readonly unknown[] {
  const list = isRecord(body) ? body.result : body;
  return Array.isArray(list) ? list : [];
}

function trimBase(value: string): string {
  return value.replace(/\/+$/, "");
}

function stringParam(params: ProtocolParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function stringList(params: ProtocolParams, singular: string, plural: string): string[] {
  const multiple = params[plural];
  if (Array.isArray(multiple)) {
    return multiple.filter((value): value is string => typeof value === "string" && value.length > 0);
  }
  if (typeof multiple === "string" && multiple.length > 0) return multiple.split(",").filter(Boolean);
  const one = stringParam(params, singular);
  return one ? [one] : [];
}

function requireValue(value: string | undefined, name: string): string {
  if (!value) throw new TypeError(`${name} is required`);
  return value;
}

function describeFailure(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotFoundError(error: unknown): boolean {
  if (!(error instanceof QueryHttpError)) return false;
  if (error.status === 404) return true;
  if (error.status !== 400 && error.status !== 503) return false;
  const body = isRecord(error.body) && typeof error.body.error === "string"
    ? error.body.error
    : typeof error.body === "string"
      ? error.body
      : "";
  return /(?:no such (?:mempool (?:or blockchain )?)?transaction|transaction (?:not found|not in mempool))/i.test(body);
}

function responseResult(body: unknown): unknown {
  return isRecord(body) && "result" in body ? body.result : body;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted", "AbortError");
}

const QUERY_NAMES: Readonly<Record<string, string>> = {
  eventName: "event_name",
  orderHash: "order_hash",
  blockIndex: "block_index",
  getAsset: "get_asset",
  giveAsset: "give_asset",
  excludeWithOracle: "exclude_with_oracle",
};

function addQuery(url: URL, params: ProtocolParams, allowed: readonly string[]): URL {
  for (const key of allowed) {
    const value = params[key];
    if (value === undefined || value === null || value === "") continue;
    const name = QUERY_NAMES[key] ?? key;
    url.searchParams.set(name, Array.isArray(value) ? value.join(",") : String(value));
  }
  return url;
}

function addVerbose(url: URL, params: ProtocolParams): URL {
  if (params.verbose === false || params.verbose === "false") url.searchParams.delete("verbose");
  else url.searchParams.set("verbose", "true");
  return url;
}

async function errorBody(response: Response): Promise<unknown> {
  const type = response.headers.get("content-type") ?? "";
  try {
    return type.includes("json") ? await response.json() : await response.text();
  } catch {
    return undefined;
  }
}

export class CounterpartyQueryClient implements QueryClient {
  readonly servers: readonly string[];
  readonly explorers: readonly string[];
  readonly reputationUrl: string;
  readonly fetch: QueryFetch;
  readonly timeoutMs: number;
  private readonly serverHealth: ServerHealth;
  private readonly explorerHealth: ServerHealth;

  constructor(options: CounterpartyQueryClientOptions = {}) {
    const timeoutMs = options.timeoutMs ?? 15_000;
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
    this.servers = (options.servers ?? options.coreUrls ?? counterpartyDescriptor.defaultServers).map(trimBase);
    this.explorers = (options.explorers ?? [options.explorer ?? String(counterpartyDescriptor.explorer)]).map(trimBase);
    this.reputationUrl = trimBase(options.reputationUrl ?? "https://reputation.coindaddy.io");
    this.fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = timeoutMs;
    this.serverHealth = createServerHealth(options.serverHealth);
    this.explorerHealth = createServerHealth(options.serverHealth);
    if (this.servers.length === 0) throw new TypeError("At least one Counterparty server is required");
  }

  private async response(
    bases: readonly string[],
    path: string,
    health?: ServerHealth,
    signal?: AbortSignal,
  ): Promise<Response> {
    if (signal?.aborted) throw abortError();
    let lastError: unknown;
    for (const base of health?.order(bases) ?? bases) {
      if (signal?.aborted) throw abortError();
      const url = `${base}${path}`;
      const controller = new AbortController();
      let abortCause: "caller" | "timeout" | undefined;
      const onCallerAbort = () => {
        if (abortCause) return;
        abortCause = "caller";
        controller.abort();
      };
      signal?.addEventListener("abort", onCallerAbort, { once: true });
      const timer = setTimeout(() => {
        if (abortCause) return;
        abortCause = "timeout";
        controller.abort();
      }, this.timeoutMs);
      try {
        const mutableRead = path.startsWith("/v2/orders")
          || path.startsWith("/v2/order_matches")
          || /^\/v2\/addresses\/[^/]+\/orders(?:[/?]|$)/.test(path)
          || /^\/v2\/transactions\/[^/?]+(?:[/?]|$)/.test(path)
          || /^\/v2\/bitcoin\/transactions\/[^/?]+(?:[/?]|$)/.test(path)
          || /^\/v2\/bitcoin\/addresses\/(?:[^/]+\/)?utxos(?:[/?]|$)/.test(path)
          || /^\/v2\/addresses\/[^/]+\/dispensers(?:[/?]|$)/.test(path)
          || /^\/v2\/dispensers\/[^/?]+(?:[/?]|$)/.test(path)
          || /^\/v2\/addresses\/(?:[^/]+\/balances|balances)(?:[/?]|$)/.test(path);
        // PartyWallet fork seam: Keep block-sensitive reads out of browser caches.
        const init: RequestInit = {
          ...(mutableRead ? { cache: "no-store" as const } : {}),
          headers: { accept: "application/json" },
        };
        Object.defineProperty(init, "signal", { value: controller.signal });
        const response = await this.fetch(url, init);
        if (abortCause === "caller") throw abortError();
        if (abortCause === "timeout") throw new QueryTimeoutError(url, this.timeoutMs);
        clearTimeout(timer);
        if (response.status >= 500) health?.markFailed(base);
        else health?.markOk(base);
        if (response.status >= 200 && response.status < 300) return response;
        const body = await errorBody(response);
        const error = new QueryHttpError(response.status, url, body);
        if (response.status < 500) throw error;
        lastError = error;
      } catch (error) {
        if (abortCause === "caller") throw abortError();
        if (error instanceof QueryHttpError && error.status < 500) throw error;
        health?.markFailed(base);
        lastError = abortCause === "timeout" ? new QueryTimeoutError(url, this.timeoutMs) : error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onCallerAbort);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`Query request failed: ${path}`);
  }

  private async json(
    bases: readonly string[],
    path: string,
    health?: ServerHealth,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await this.response(bases, path, health, signal);
    return response.json();
  }

  private core(path: string, signal?: AbortSignal): Promise<unknown> {
    return this.json(this.servers, path, this.serverHealth, signal);
  }

  private explorer(path: string, signal?: AbortSignal): Promise<unknown> {
    return this.json(this.explorers, path, this.explorerHealth, signal);
  }

  private async explorerOrCore(
    explorerPath: string,
    corePath: string,
    signal: AbortSignal | undefined,
    fromCore: (result: unknown) => unknown,
  ): Promise<unknown> {
    if (this.explorers.length === 0) {
      if (signal?.aborted) throw abortError();
      const body = await this.core(corePath, signal);
      return fromCore(isRecord(body) && "result" in body ? body.result : body);
    }
    let explorerError: unknown;
    try {
      return await this.explorer(explorerPath, signal);
    } catch (error) {
      if (signal?.aborted || error instanceof QueryTimeoutError) throw error;
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      explorerError = error;
    }
    let coreError: unknown;
    try {
      const body = await this.core(corePath, signal);
      return fromCore(isRecord(body) && "result" in body ? body.result : body);
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
      coreError = error;
    }
    throw new Error(
      `Explorer and Core both failed: explorer ${explorerPath}: ${describeFailure(explorerError)}; core ${corePath}: ${describeFailure(coreError)}`,
      { cause: new AggregateError([explorerError, coreError]) },
    );
  }

  getBalances(params: QueryParams): Promise<unknown> {
    const addresses = stringList(params, "address", "addresses");
    if (addresses.length === 0) throw new TypeError("address or addresses is required");
    const asset = stringParam(params, "asset");
    let path: string;
    let url: URL;
    if (addresses.length === 1) {
      path = `/v2/addresses/${encodeURIComponent(addresses[0])}/balances${asset ? `/${encodeURIComponent(asset)}` : ""}`;
      url = new URL(path, "https://query.invalid");
    } else {
      path = "/v2/addresses/balances";
      url = new URL(path, "https://query.invalid");
      url.searchParams.set("addresses", addresses.join(","));
      if (asset) url.searchParams.set("asset", asset);
    }
    const allowed = addresses.length === 1 && !asset
      ? ["type", "cursor", "limit", "offset", "sort", "verbose"]
      : ["type", "cursor", "limit", "offset", "verbose"];
    addQuery(url, params, allowed);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getUtxos(params: QueryParams): Promise<unknown> {
    const addresses = stringList(params, "address", "addresses");
    if (addresses.length === 0) throw new TypeError("address or addresses is required");
    const path = addresses.length === 1
      ? `/v2/bitcoin/addresses/${encodeURIComponent(addresses[0])}/utxos`
      : "/v2/bitcoin/addresses/utxos";
    const url = new URL(path, "https://query.invalid");
    if (addresses.length > 1) url.searchParams.set("addresses", addresses.join(","));
    addQuery(url, params, ["unconfirmed"]);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getHistory(params: QueryParams): Promise<unknown> {
    const addresses = stringList(params, "address", "addresses");
    if (addresses.length === 0) throw new TypeError("address or addresses is required");
    const url = new URL("/v2/addresses/events", "https://query.invalid");
    url.searchParams.set("addresses", addresses.join(","));
    addQuery(url, params, ["eventName", "event_name", "cursor", "limit", "offset"]);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  async isAddressUsed(params: QueryParams): Promise<AddressUsage> {
    const address = requireValue(stringParam(params, "address"), "address");
    const { signal } = params;
    const events = await this.getHistory({ address, limit: 1, verbose: false, signal });
    if (resultList(events).length > 0) return { used: true, source: "events" };
    const utxos = await this.getUtxos({ address, unconfirmed: true, signal });
    if (resultList(utxos).length > 0) return { used: true, source: "utxos" };
    return { used: false, source: null };
  }

  getHistoryPage(params: QueryParams): Promise<unknown> {
    return this.getHistory(params);
  }

  getOrders(params: QueryParams): Promise<unknown> {
    const address = stringParam(params, "address");
    const asset = stringParam(params, "asset");
    const asset1 = stringParam(params, "asset1");
    const asset2 = stringParam(params, "asset2");
    let path = "/v2/orders";
    if (address) path = `/v2/addresses/${encodeURIComponent(address)}/orders`;
    else if (asset1 && asset2) path = `/v2/orders/${encodeURIComponent(asset1)}/${encodeURIComponent(asset2)}`;
    else if (asset) path = `/v2/assets/${encodeURIComponent(asset)}/orders`;
    const url = new URL(path, "https://query.invalid");
    addQuery(url, params, ["status", "getAsset", "get_asset", "giveAsset", "give_asset", "cursor", "limit", "offset", "sort"]);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getOrder(params: QueryParams): Promise<unknown> {
    const hash = requireValue(
      stringParam(params, "hash") ?? stringParam(params, "order_hash") ?? stringParam(params, "tx_hash"),
      "hash",
    );
    if (!/^[0-9a-fA-F]{64}$/.test(hash)) throw new TypeError("hash must be 64 hex characters");
    const url = new URL(`/v2/orders/${hash}`, "https://query.invalid");
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  async getTransaction(params: QueryParams): Promise<unknown> {
    const txid = requireValue(
      stringParam(params, "txid") ?? stringParam(params, "tx_hash"),
      "txid",
    );
    if (!/^[0-9a-fA-F]{64}$/.test(txid)) throw new TypeError("txid must be 64 hex characters");
    const encoded = encodeURIComponent(txid);
    try {
      return await this.core(`/v2/transactions/${encoded}?verbose=true`, params.signal);
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
      return this.core(
        `/v2/bitcoin/transactions/${encoded}?result_format=json`,
        params.signal,
      );
    }
  }

  async searchAssets(params: QueryParams): Promise<unknown[]> {
    const query = requireValue(stringParam(params, "query"), "query").toUpperCase();
    try {
      const row = await this.getAssetInfo({ asset: query, signal: params.signal });
      return isRecord(row) ? [row] : [];
    } catch (error) {
      if (isNotFoundError(error)) return [];
      throw error;
    }
  }

  // Read an address's order matches from the global list: Counterparty v2 has no per-address match route.
  private async addressMatches(address: string, params: QueryParams): Promise<unknown> {
    const status = stringParam(params, "status") ?? "pending";
    const rows: unknown[] = [];
    let cursor: unknown = null;
    for (let page = 0; page < 20; page += 1) {
      const url = new URL("/v2/order_matches", "https://query.invalid");
      url.searchParams.set("status", status);
      url.searchParams.set("limit", "1000");
      if (cursor !== null && cursor !== undefined) url.searchParams.set("cursor", String(cursor));
      addVerbose(url, params);
      const body = await this.core(`${url.pathname}${url.search}`, params.signal);
      const result = isRecord(body) && Array.isArray(body.result) ? body.result : [];
      rows.push(...result.filter((row) => isRecord(row) && (row.tx0_address === address || row.tx1_address === address)));
      cursor = isRecord(body) ? body.next_cursor : null;
      if (cursor === null || cursor === undefined || result.length === 0) {
        return { result: rows, next_cursor: null, result_count: rows.length };
      }
    }
    throw new Error("Counterparty order matches did not fit in 20 pages");
  }

  async getMatches(params: QueryParams = {}): Promise<unknown> {
    const address = stringParam(params, "address");
    const orderHash = stringParam(params, "orderHash") ?? stringParam(params, "order_hash");
    const asset1 = stringParam(params, "asset1");
    const asset2 = stringParam(params, "asset2");
    const asset = stringParam(params, "asset");
    if (address && !(asset1 && asset2)) return this.addressMatches(address, params);
    let path = "/v2/order_matches";
    if (orderHash) path = `/v2/orders/${encodeURIComponent(orderHash)}/matches`;
    else if (asset1 && asset2) path = `/v2/orders/${encodeURIComponent(asset1)}/${encodeURIComponent(asset2)}/matches`;
    else if (asset) path = `/v2/assets/${encodeURIComponent(asset)}/matches`;
    const url = new URL(path, "https://query.invalid");
    addQuery(url, params, ["status", "blockIndex", "block_index", "cursor", "limit", "offset", "sort"]);
    addVerbose(url, params);
    const response = await this.core(`${url.pathname}${url.search}`, params.signal);
    if (!address || !(asset1 && asset2) || !isRecord(response) || !Array.isArray(response.result)) {
      return response;
    }
    const result = response.result.filter(
      (row) => isRecord(row) && (row.tx0_address === address || row.tx1_address === address),
    );
    return { ...response, result, result_count: result.length };
  }

  getDispensers(params: QueryParams): Promise<unknown> {
    const address = stringParam(params, "address");
    const asset = stringParam(params, "asset");
    let path = "/v2/dispensers";
    if (address && asset) path = `/v2/addresses/${encodeURIComponent(address)}/dispensers/${encodeURIComponent(asset)}`;
    else if (address) path = `/v2/addresses/${encodeURIComponent(address)}/dispensers`;
    else if (asset) path = `/v2/assets/${encodeURIComponent(asset)}/dispensers`;
    const url = new URL(path, "https://query.invalid");
    const allowed = address && asset
      ? []
      : ["status", "excludeWithOracle", "exclude_with_oracle", "cursor", "limit", "offset", "sort"];
    addQuery(url, params, allowed);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getDispenser(params: QueryParams): Promise<unknown> {
    const hash = requireValue(
      stringParam(params, "hash") ?? stringParam(params, "dispenser_hash") ?? stringParam(params, "tx_hash"),
      "hash",
    );
    if (!/^[0-9a-fA-F]{64}$/.test(hash)) throw new TypeError("hash must be 64 hex characters");
    const url = new URL(`/v2/dispensers/${hash}`, "https://query.invalid");
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getOwnedAssets(params: QueryParams): Promise<unknown> {
    const address = requireValue(stringParam(params, "address"), "address");
    const url = new URL(`/v2/addresses/${encodeURIComponent(address)}/assets/owned`, "https://query.invalid");
    addQuery(url, params, ["named", "cursor", "limit", "offset"]);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getAssetHolders(params: QueryParams): Promise<unknown> {
    const asset = requireValue(stringParam(params, "asset"), "asset");
    const url = new URL(`/v2/assets/${encodeURIComponent(asset)}/holders`, "https://query.invalid");
    addQuery(url, params, ["cursor", "limit", "offset", "sort"]);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getDispensersByAddress(address: string, params: QueryParams = {}): Promise<unknown> {
    return this.getDispensers({ ...params, address });
  }

  getDispensersByAsset(asset: string, params: QueryParams = {}): Promise<unknown> {
    return this.getDispensers({ ...params, asset });
  }

  async getAssetInfo(params: QueryParams | string): Promise<unknown> {
    const values: QueryParams = typeof params === "string" ? { asset: params } : params;
    const asset = requireValue(stringParam(values, "asset"), "asset");
    const encoded = encodeURIComponent(asset);
    const response = await this.explorerOrCore(
      `/api/asset/${encoded}`,
      `/v2/assets/${encoded}?verbose=true`,
      values.signal,
      (result) => {
        if (!isRecord(result)) return result;
        const { supply_normalized: supplyNormalized, ...rest } = result;
        const info = { ...rest, divisible: Boolean(result.divisible), source: "core" };
        if (supplyNormalized === undefined || supplyNormalized === null) return info;
        return { ...info, supply: supplyNormalized, supply_atomic: result.supply };
      },
    );
    if (!isRecord(response)) return legacyJsonToCip25(response);
    const metadata = legacyJsonToCip25(response);
    return { ...response, ...metadata };
  }

  async getAssetIcon(params: QueryParams | string): Promise<AssetIcon> {
    const values: QueryParams = typeof params === "string" ? { asset: params } : params;
    const asset = requireValue(stringParam(values, "asset"), "asset");
    if (this.explorers.length === 0) throw new Error("no explorer configured");
    const response = await this.response(
      this.explorers,
      `/icon/${encodeURIComponent(asset.toUpperCase())}.png`,
      this.explorerHealth,
      values.signal,
    );
    return {
      data: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
    };
  }

  getIcon(params: QueryParams | string): Promise<AssetIcon> {
    return this.getAssetIcon(params);
  }

  getReputation(params: QueryParams | string): Promise<unknown> {
    const values: QueryParams = typeof params === "string" ? { asset: params } : params;
    const asset = requireValue(stringParam(values, "asset"), "asset");
    return this.json([this.reputationUrl], `/api/asset/xcp/${encodeURIComponent(asset)}`, undefined, values.signal);
  }

  getAssetReputation(params: QueryParams | string): Promise<unknown> {
    return this.getReputation(params);
  }

  getNetworkInfo(params: QueryParams = {}): Promise<unknown> {
    return this.explorerOrCore("/api/network", "/v2/", params.signal, (result) => {
      const info = isRecord(result) ? result : {};
      return {
        block_height: info.counterparty_height,
        backend_height: info.backend_height,
        network: info.network,
        source: "core",
      };
    });
  }

  async getTransactionStatus(
    params: Readonly<{ txid: string; signal?: AbortSignal }>,
  ): Promise<TransactionStatus> {
    const txid = requireValue(params.txid, "txid");
    if (!/^[0-9a-fA-F]{64}$/.test(txid)) throw new TypeError("txid must be 64 hex characters");
    const encoded = encodeURIComponent(txid);

    try {
      const body = await this.core(
        `/v2/bitcoin/transactions/${encoded}?result_format=json`,
        params.signal,
      );
      const transaction = responseResult(body);
      if (transaction === null || transaction === undefined) {
        return this.getMempoolTransactionStatus(encoded, params.signal);
      }
      if (!isRecord(transaction)) throw new Error("Transaction response did not contain an object");
      const confirmations = transaction.confirmations;
      if (typeof confirmations === "number" && Number.isFinite(confirmations) && confirmations >= 1) {
        return { status: "confirmed", confirmations };
      }
      return { status: "mempool" };
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
      return this.getMempoolTransactionStatus(encoded, params.signal);
    }
  }

  private async getMempoolTransactionStatus(
    encodedTxid: string,
    signal?: AbortSignal,
  ): Promise<TransactionStatus> {
    try {
      const body = await this.core(`/v2/mempool/transactions/${encodedTxid}/events`, signal);
      const events = responseResult(body);
      if (!Array.isArray(events)) throw new Error("Mempool response did not contain an event list");
      return events.length > 0 ? { status: "mempool" } : { status: "unknown" };
    } catch (error) {
      if (isNotFoundError(error)) return { status: "unknown" };
      throw error;
    }
  }

  getMempool(params: QueryParams): Promise<unknown> {
    const addresses = stringList(params, "address", "addresses");
    if (addresses.length === 0) throw new TypeError("address or addresses is required");
    const url = new URL("/v2/addresses/mempool", "https://query.invalid");
    url.searchParams.set("addresses", addresses.join(","));
    addQuery(url, params, ["eventName", "event_name", "cursor", "limit"]);
    addVerbose(url, params);
    return this.core(`${url.pathname}${url.search}`, params.signal);
  }

  getMempoolEvents(params: QueryParams): Promise<unknown> {
    return this.getMempool(params);
  }

  getOrderMatches(params: QueryParams = {}): Promise<unknown> {
    return this.getMatches(params);
  }
}

export function createCounterpartyQueryClient(
  options: CounterpartyQueryClientOptions = {},
): CounterpartyQueryClient {
  return new CounterpartyQueryClient(options);
}
