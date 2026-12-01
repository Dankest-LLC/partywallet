import type { ProtocolServer } from "@partywallet/protocol-api";

import { counterpartyDescriptor } from "./descriptor.ts";

export interface CounterpartyBroadcastMetadata<Spent = unknown, Change = unknown> {
  spent: Spent;
  change: Change;
}

export interface CounterpartyBroadcastRequest<Spent = unknown, Change = unknown>
  extends CounterpartyBroadcastMetadata<Spent, Change> {
  signedHex: string;
}

export interface CounterpartyBroadcastEvent<Spent = unknown, Change = unknown>
  extends CounterpartyBroadcastMetadata<Spent, Change> {
  txid: string;
}

export interface CounterpartyBroadcastClientOptions<
  Spent = unknown,
  Change = unknown,
> {
  servers?: readonly (string | ProtocolServer)[];
  network?: keyof typeof counterpartyDescriptor.networks;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  onBroadcast?: (
    event: CounterpartyBroadcastEvent<Spent, Change>,
  ) => void | Promise<void>;
}

export class CounterpartyBroadcastError extends Error {
  readonly status?: number;
  readonly server: string;
  readonly body?: unknown;

  constructor(
    message: string,
    options: {
      status?: number;
      server: string;
      body?: unknown;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "CounterpartyBroadcastError";
    this.status = options.status;
    this.server = options.server;
    this.body = options.body;
  }
}

function serverUrl(server: string | ProtocolServer): string {
  return (typeof server === "string" ? server : server.url).replace(/\/+$/, "");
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

function transactionId(payload: unknown): string | undefined {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return undefined;

  const record = payload as Record<string, unknown>;
  if (typeof record.txid === "string") return record.txid;
  if (typeof record.result === "string") return record.result;
  if (
    record.result &&
    typeof record.result === "object" &&
    typeof (record.result as Record<string, unknown>).txid === "string"
  ) {
    return (record.result as { txid: string }).txid;
  }
  return undefined;
}

function errorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error: unknown }).error;
    if (typeof error === "string" && error) {
      const firstLine = error.split(/\r\n|\r|\n/, 1)[0];
      if (firstLine) {
        return firstLine.length > 200
          ? `${firstLine.slice(0, 199)}…`
          : firstLine;
      }
    }
  }
  return `Counterparty broadcast failed with HTTP ${status}`;
}

export class CounterpartyBroadcastClient<Spent = unknown, Change = unknown> {
  readonly #servers: readonly string[];
  readonly #fetch: typeof globalThis.fetch;
  readonly #timeoutMs: number;
  readonly #onBroadcast?: (
    event: CounterpartyBroadcastEvent<Spent, Change>,
  ) => void | Promise<void>;

  constructor(
    options: CounterpartyBroadcastClientOptions<Spent, Change> = {},
  ) {
    const network = options.network ?? "mainnet";
    const servers =
      options.servers ?? counterpartyDescriptor.networks[network].defaultServers;
    if (servers.length === 0) {
      throw new TypeError("At least one Counterparty server is required");
    }

    this.#servers = servers.map(serverUrl);
    this.#fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    if (!this.#fetch) throw new TypeError("A fetch implementation is required");
    const timeoutMs = options.timeoutMs ?? 30_000;
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
    this.#timeoutMs = timeoutMs;
    this.#onBroadcast = options.onBroadcast;
  }

  async broadcast(
    request: CounterpartyBroadcastRequest<Spent, Change>,
  ): Promise<string> {
    if (
      typeof request.signedHex !== "string" ||
      !/^(?:[0-9a-fA-F]{2})+$/.test(request.signedHex)
    ) {
      throw new TypeError("signedHex must be non-empty even-length hexadecimal");
    }

    const body = new URLSearchParams({ signedhex: request.signedHex });
    let lastError: CounterpartyBroadcastError | undefined;

    for (const server of this.#servers) {
      let txid: string;
      try {
        txid = await this.#broadcastToServer(server, body);
      } catch (error) {
        if (
          !(error instanceof CounterpartyBroadcastError) ||
          (error.status !== undefined && error.status < 500)
        ) {
          throw error;
        }
        lastError = error;
        continue;
      }

      await this.#onBroadcast?.({
        txid,
        spent: request.spent,
        change: request.change,
      });
      return txid;
    }

    throw (
      lastError ??
      new CounterpartyBroadcastError("Counterparty broadcast failed", {
        server: this.#servers[this.#servers.length - 1],
      })
    );
  }

  async #broadcastToServer(
    server: string,
    body: URLSearchParams,
  ): Promise<string> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.#timeoutMs);
    let response: Response;

    try {
      response = await this.#fetch(`${server}/v2/bitcoin/transactions`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body,
        signal: controller.signal,
      });
    } catch (cause) {
      throw new CounterpartyBroadcastError(
        timedOut
          ? `Counterparty server timed out after ${this.#timeoutMs} ms`
          : "Counterparty server is unavailable",
        { server, cause },
      );
    } finally {
      clearTimeout(timer);
    }

    const payload = await responseBody(response);
    if (!response.ok) {
      throw new CounterpartyBroadcastError(
        errorMessage(payload, response.status),
        { status: response.status, server, body: payload },
      );
    }

    const txid = transactionId(payload);
    if (!txid) {
      throw new CounterpartyBroadcastError(
        "Counterparty server returned an invalid broadcast result",
        { status: response.status, server, body: payload },
      );
    }
    return txid;
  }
}
