import type { ProtocolParams, ProtocolServer } from "@partywallet/protocol-api";

import { dogepartyDescriptor } from "./descriptor.ts";
import { createServerHealth } from "./serverHealth.ts";

type Fetch = typeof globalThis.fetch;
type JsonObject = Record<string, unknown>;
type Network = keyof typeof dogepartyDescriptor.defaultServers;
type ServerAttempt<Result> =
  | { readonly result: Result }
  | { readonly error: DogepartyRpcError };
type ServerResponse =
  | { readonly response: Response }
  | { readonly error: DogepartyRpcError };

export interface DogepartyRpcClientOptions {
  readonly network?: Network;
  readonly servers?: readonly (string | ProtocolServer)[];
  readonly nodeUrls?: readonly (string | ProtocolServer)[];
  readonly fetch?: Fetch;
  readonly authorization?: string;
  readonly rpcAuthorization?: string;
  readonly idPrefix?: string;
  readonly timeoutMs?: number;
}

export interface DogepartyRpcErrorOptions {
  readonly method: string;
  readonly server?: string;
  readonly status?: number;
  readonly rpcError?: unknown;
  readonly attempts?: readonly string[];
  readonly cause?: unknown;
}

export class DogepartyRpcError extends Error {
  readonly method: string;
  readonly server?: string;
  readonly status?: number;
  readonly rpcError?: unknown;
  readonly attempts: readonly string[];

  constructor(message: string, options: DogepartyRpcErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "DogepartyRpcError";
    this.method = options.method;
    this.server = options.server;
    this.status = options.status;
    this.rpcError = options.rpcError;
    this.attempts = options.attempts ?? [];
  }
}

function serverUrl(server: string | ProtocolServer): string {
  const url = typeof server === "string" ? server : server.url;
  return url.endsWith("/rpc") ? `${url}/` : url;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function rpcErrorMessage(method: string, rpcError: unknown): string {
  if (rpcError && typeof rpcError === "object") {
    const record = rpcError as JsonObject;
    if (typeof record.message === "string" && record.message) {
      return `${method} returned JSON-RPC error: ${record.message}`;
    }
  }
  return `${method} returned JSON-RPC error ${JSON.stringify(rpcError)}`;
}

function jsonValue(key: string, value: unknown): unknown {
  void key;
  if (typeof value !== "bigint") return value;
  const number = Number(value);
  if (!Number.isSafeInteger(number)) {
    throw new TypeError("Dogeparty RPC integer exceeds the JSON safe-integer range");
  }
  return number;
}

export class DogepartyRpcClient {
  readonly servers: readonly string[];
  readonly #fetch: Fetch;
  readonly #authorization: string;
  readonly #idPrefix: string;
  readonly #timeoutMs: number;
  readonly #serverHealth = createServerHealth<string>();
  #requestId = 0;

  constructor(options: DogepartyRpcClientOptions = {}) {
    const network = options.network ?? "mainnet";
    this.servers = (
      options.servers ?? options.nodeUrls ?? dogepartyDescriptor.defaultServers[network]
    ).map(serverUrl);
    this.#fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.#authorization =
      options.authorization ?? options.rpcAuthorization ?? "Basic cnBjOnJwYw==";
    this.#idPrefix = options.idPrefix ?? "partywallet-dogeparty";
    this.#timeoutMs = options.timeoutMs ?? 15000;
    if (this.servers.length === 0) throw new TypeError("At least one server is required");
    if (typeof this.#fetch !== "function") throw new TypeError("fetch is required");
    if (!Number.isInteger(this.#timeoutMs) || this.#timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
  }

  async call<Result = unknown>(
    method: string,
    params: ProtocolParams = {},
    id: string | number = `${this.#idPrefix}-${++this.#requestId}`,
  ): Promise<Result> {
    if (typeof method !== "string" || method.trim() === "") {
      throw new TypeError("Dogeparty RPC method is required");
    }
    const body = JSON.stringify({ jsonrpc: "2.0", id, method, params }, jsonValue);
    const attempts: string[] = [];
    let lastError: DogepartyRpcError | undefined;

    for (const server of this.#serverHealth.order(this.servers)) {
      const attempt = await this.#attemptServer<Result>(server, method, body, attempts);
      if ("result" in attempt) return attempt.result;
      lastError = attempt.error;
    }

    throw new DogepartyRpcError(`Dogeparty RPC ${method} failed`, {
      method,
      server: lastError?.server,
      status: lastError?.status,
      rpcError: lastError?.rpcError,
      attempts,
      cause: lastError,
    });
  }

  async #post(
    server: string,
    method: string,
    body: string,
    attempts: string[],
  ): Promise<ServerResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.#timeoutMs);
    try {
      const response = await this.#fetch(server, {
        method: "POST",
        headers: {
          authorization: this.#authorization,
          "content-type": "application/json",
        },
        body,
        signal: controller.signal,
      });
      return { response };
    } catch (cause) {
      this.#serverHealth.markFailed(server);
      const timedOut = controller.signal.aborted;
      attempts.push(
        timedOut
          ? `${server}: timed out after ${this.#timeoutMs} ms`
          : `${server}: ${errorMessage(cause)}`,
      );
      const error = new DogepartyRpcError(
        timedOut ? "Dogeparty server request timed out" : "Dogeparty server is unavailable",
        { method, server, attempts: [...attempts], cause },
      );
      return { error };
    } finally {
      clearTimeout(timer);
    }
  }

  async #attemptServer<Result>(
    server: string,
    method: string,
    body: string,
    attempts: string[],
  ): Promise<ServerAttempt<Result>> {
    const serverResponse = await this.#post(server, method, body, attempts);
    if ("error" in serverResponse) return serverResponse;
    const { response } = serverResponse;
    if (response.status >= 500) this.#serverHealth.markFailed(server);
    else this.#serverHealth.markOk(server);

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (cause) {
      const error = new DogepartyRpcError(`${method} returned invalid JSON`, {
        method, server, status: response.status, attempts: [...attempts], cause,
      });
      if (response.status < 500) throw error;
      attempts.push(`${server}: ${error.message}`);
      return { error };
    }

    if (!response.ok) {
      const error = new DogepartyRpcError(`${method} returned HTTP ${response.status}`, {
        method, server, status: response.status, rpcError: payload, attempts: [...attempts],
      });
      if (response.status < 500) throw error;
      attempts.push(`${server}: ${error.message}`);
      return { error };
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new DogepartyRpcError(`${method} returned an invalid JSON-RPC response`, {
        method, server, status: response.status, attempts,
      });
    }
    const rpcResponse = payload as JsonObject;
    if (rpcResponse.error !== undefined && rpcResponse.error !== null) {
      throw new DogepartyRpcError(rpcErrorMessage(method, rpcResponse.error), {
        method, server, status: response.status, rpcError: rpcResponse.error, attempts,
      });
    }
    if (!("result" in rpcResponse)) {
      throw new DogepartyRpcError(`${method} returned JSON-RPC without a result`, {
        method, server, status: response.status, attempts,
      });
    }
    return { result: rpcResponse.result as Result };
  }
}

export function createDogepartyRpcClient(
  options: DogepartyRpcClientOptions = {},
): DogepartyRpcClient {
  return new DogepartyRpcClient(options);
}
