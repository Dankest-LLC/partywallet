import { dogepartyDescriptor } from "./descriptor.ts";

type Fetch = typeof globalThis.fetch;
type JsonObject = Record<string, unknown>;
type Network = keyof typeof dogepartyDescriptor.explorer;

export interface DogepartyBroadcastMetadata<Spent = unknown, Change = unknown> {
  readonly source: string;
  readonly action?: string;
  readonly send?: Record<string, unknown> | null;
  readonly spent: Spent;
  readonly change: Change;
}

export interface DogepartyBroadcastRequest<Spent = unknown, Change = unknown>
  extends DogepartyBroadcastMetadata<Spent, Change> {
  readonly signedHex: string;
}

export interface DogepartyBroadcastEvent<Spent = unknown, Change = unknown>
  extends DogepartyBroadcastMetadata<Spent, Change> {
  readonly txid: string;
  readonly chain: "dogeparty";
  readonly network: Network;
}

export interface DogepartyPendingJournal<Spent = unknown, Change = unknown> {
  recordBroadcast(
    event: DogepartyBroadcastEvent<Spent, Change>,
  ): unknown | Promise<unknown>;
}

export interface DogepartyBroadcastClientOptions<
  Spent = unknown,
  Change = unknown,
> {
  readonly network?: Network;
  readonly explorerUrls?: readonly string[];
  readonly blockcypherUrl?: string;
  readonly coreRpcUrls?: readonly string[];
  readonly coreRpcAuthorization?: string;
  readonly descriptorExplorer?: boolean;
  readonly fetch?: Fetch;
  readonly timeoutMs?: number;
  readonly pendingJournal?: DogepartyPendingJournal<Spent, Change>;
  readonly onBroadcast?: (
    event: DogepartyBroadcastEvent<Spent, Change>,
  ) => void | Promise<void>;
}

export interface DogepartyBroadcastAttempt {
  readonly tier: "explorer" | "core" | "blockcypher";
  readonly url: string;
  readonly status?: number;
  readonly body?: unknown;
  readonly cause?: unknown;
}

export class DogepartyBroadcastError extends Error {
  readonly attempts: readonly DogepartyBroadcastAttempt[];

  constructor(message: string, attempts: readonly DogepartyBroadcastAttempt[]) {
    super(message, attempts.at(-1)?.cause === undefined
      ? undefined
      : { cause: attempts.at(-1)?.cause });
    this.name = "DogepartyBroadcastError";
    this.attempts = attempts;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

const DEFAULT_CORE_RPC_AUTHORIZATION = "Basic cnBjOnJwYw==";
const TRANSACTION_ID = /^[0-9a-fA-F]{64}$/;

function defaultBlockcypherUrl(network: Network): string | undefined {
  return network === "mainnet"
    ? "https://api.blockcypher.com/v1/doge/main/txs/push"
    : undefined;
}

async function responseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function explorerTransactionId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const record = payload as JsonObject;
  if (typeof record.tx_hash === "string" && record.tx_hash) return record.tx_hash;
  if (typeof record.txid === "string" && record.txid) return record.txid;
  return undefined;
}

function blockcypherTransactionId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const tx = (payload as JsonObject).tx;
  if (!tx || typeof tx !== "object" || Array.isArray(tx)) return undefined;
  const hash = (tx as JsonObject).hash;
  return typeof hash === "string" && hash ? hash : undefined;
}

function coreTransactionId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const record = payload as JsonObject;
  if (record.error !== null && record.error !== undefined) return undefined;
  const result = record.result;
  return typeof result === "string" && TRANSACTION_ID.test(result) ? result : undefined;
}

export class DogepartyBroadcastClient<Spent = unknown, Change = unknown> {
  readonly network: Network;
  readonly explorerUrls: readonly string[];
  readonly blockcypherUrl: string | undefined;
  readonly coreRpcUrls: readonly string[];
  readonly #coreRpcAuthorization: string;
  readonly #fetch: Fetch;
  readonly #timeoutMs: number;
  readonly #pendingJournal?: DogepartyPendingJournal<Spent, Change>;
  readonly #onBroadcast?: (
    event: DogepartyBroadcastEvent<Spent, Change>,
  ) => void | Promise<void>;

  constructor(options: DogepartyBroadcastClientOptions<Spent, Change> = {}) {
    this.network = options.network ?? "mainnet";
    const explorerUrls = [
      ...(options.explorerUrls ?? []),
      ...(options.descriptorExplorer === false
        ? []
        : [dogepartyDescriptor.explorer[this.network]]),
    ].map(trimTrailingSlash);
    this.explorerUrls = [...new Set(explorerUrls)];
    this.coreRpcUrls = [...new Set((options.coreRpcUrls ?? []).map(trimTrailingSlash))];
    this.#coreRpcAuthorization =
      options.coreRpcAuthorization ?? DEFAULT_CORE_RPC_AUTHORIZATION;
    const blockcypherUrl = options.blockcypherUrl ?? defaultBlockcypherUrl(this.network);
    this.blockcypherUrl =
      blockcypherUrl === undefined ? undefined : trimTrailingSlash(blockcypherUrl);
    this.#fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    const timeoutMs = options.timeoutMs ?? 30_000;
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
    this.#timeoutMs = timeoutMs;
    this.#pendingJournal = options.pendingJournal;
    this.#onBroadcast = options.onBroadcast;

    if (typeof this.#fetch !== "function") throw new TypeError("fetch is required");
  }

  async broadcast(
    request: DogepartyBroadcastRequest<Spent, Change>,
  ): Promise<string> {
    if (
      typeof request.signedHex !== "string" ||
      !/^(?:[0-9a-fA-F]{2})+$/.test(request.signedHex)
    ) {
      throw new TypeError("signedHex must be non-empty even-length hexadecimal");
    }
    if (typeof request.source !== "string" || request.source.trim() === "") {
      throw new TypeError("source is required");
    }

    const attempts: DogepartyBroadcastAttempt[] = [];
    const explorerTxid = await this.#broadcastToExplorers(request.signedHex, attempts);
    if (explorerTxid) return this.#record(explorerTxid, request);
    const coreTxid = await this.#broadcastToCore(request.signedHex, attempts);
    if (coreTxid) return this.#record(coreTxid, request);
    const blockcypherTxid = await this.#broadcastToBlockcypher(request.signedHex, attempts);
    if (blockcypherTxid) return this.#record(blockcypherTxid, request);

    throw new DogepartyBroadcastError("Dogeparty broadcast failed", attempts);
  }

  async #broadcastToExplorers(
    signedHex: string,
    attempts: DogepartyBroadcastAttempt[],
  ): Promise<string | undefined> {
    for (const explorerUrl of this.explorerUrls) {
      const url = `${explorerUrl}/api/send_tx`;
      const txid = await this.#attempt(
        "explorer",
        url,
        {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          },
          body: new URLSearchParams({ tx_hex: signedHex }),
        },
        explorerTransactionId,
        attempts,
      );
      if (txid) return txid;
    }
    return undefined;
  }

  async #broadcastToCore(
    signedHex: string,
    attempts: DogepartyBroadcastAttempt[],
  ): Promise<string | undefined> {
    for (const coreUrl of this.coreRpcUrls) {
      const txid = await this.#attempt(
        "core",
        coreUrl,
        {
          method: "POST",
          headers: {
            accept: "application/json",
            authorization: this.#coreRpcAuthorization,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            jsonrpc: "1.0",
            id: "partywallet-broadcast",
            method: "sendrawtransaction",
            params: [signedHex],
          }),
        },
        coreTransactionId,
        attempts,
      );
      if (txid) return txid;
    }
    return undefined;
  }

  #broadcastToBlockcypher(
    signedHex: string,
    attempts: DogepartyBroadcastAttempt[],
  ): Promise<string | undefined> {
    if (this.blockcypherUrl === undefined) return Promise.resolve(undefined);
    return this.#attempt(
      "blockcypher",
      this.blockcypherUrl,
      {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({ tx: signedHex }),
      },
      blockcypherTransactionId,
      attempts,
    );
  }

  async #attempt(
    tier: DogepartyBroadcastAttempt["tier"],
    url: string,
    init: RequestInit,
    transactionId: (payload: unknown) => string | undefined,
    attempts: DogepartyBroadcastAttempt[],
  ): Promise<string | undefined> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.#timeoutMs);
    let response: Response;
    try {
      response = await this.#fetch(url, { ...init, signal: controller.signal });
    } catch (cause) {
      attempts.push({
        tier,
        url,
        cause: timedOut
          ? new Error(`timed out after ${this.#timeoutMs} ms`)
          : cause,
      });
      return undefined;
    } finally {
      clearTimeout(timer);
    }

    let body: unknown;
    try {
      body = await responseBody(response);
    } catch (cause) {
      attempts.push({ tier, url, status: response.status, cause });
      return undefined;
    }
    const txid = response.ok ? transactionId(body) : undefined;
    if (txid) return txid;
    attempts.push({ tier, url, status: response.status, body });
    return undefined;
  }

  async #record(
    txid: string,
    request: DogepartyBroadcastRequest<Spent, Change>,
  ): Promise<string> {
    const event: DogepartyBroadcastEvent<Spent, Change> = {
      txid,
      source: request.source,
      chain: "dogeparty",
      network: this.network,
      action: request.action ?? "send",
      send: request.send ?? null,
      spent: request.spent,
      change: request.change,
    };
    await this.#pendingJournal?.recordBroadcast(event);
    await this.#onBroadcast?.(event);
    return txid;
  }
}
