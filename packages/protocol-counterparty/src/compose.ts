import type {
  ComposeAction,
  ComposeResult,
  ProtocolParams,
  ProtocolServer,
} from "@partywallet/protocol-api";
import { COMPOSE_ACTIONS } from "@partywallet/protocol-api";

import { assertCounterpartyComposeArgs } from "./composeArgs.ts";
import {
  counterpartyDescriptor,
  counterpartyEncodingSupport,
} from "./descriptor.ts";
import {
  CounterpartyComposeError,
  parseCounterpartyError,
} from "./errors.ts";
import type { ComposeParamsByAction } from "./composeParams.ts";
import {
  createServerHealth,
  type ServerHealth,
  type ServerHealthOptions,
} from "./serverHealth.ts";

export const COUNTERPARTY_COMPOSE_ACTIONS = COMPOSE_ACTIONS;
export type CounterpartyComposeAction = ComposeAction;
export type CounterpartySignerKind = keyof typeof counterpartyEncodingSupport;
export type CounterpartyEncoding =
  keyof (typeof counterpartyEncodingSupport)[CounterpartySignerKind];
export type CounterpartyInteger = number | bigint;
export type { CommonComposeParams, ComposeParamsByAction } from "./composeParams.ts";

export interface CounterpartyComposeSigner {
  kind: CounterpartySignerKind;
  publicKey: string;
  encoding?: CounterpartyEncoding;
}
type EncodingSupport = Readonly<
  Record<CounterpartySignerKind, Readonly<Record<CounterpartyEncoding, string>>>
>;

export interface CounterpartyComposeClientOptions {
  signer: CounterpartyComposeSigner;
  servers?: readonly (string | ProtocolServer)[];
  network?: keyof typeof counterpartyDescriptor.networks;
  encodingSupport?: EncodingSupport;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  serverHealth?: ServerHealthOptions;
}

export interface CounterpartyDecodedCompose<Action extends CounterpartyComposeAction> {
  action: Action;
  params: ProtocolParams;
}

export type CounterpartyComposeResult<Action extends CounterpartyComposeAction> =
  ComposeResult<CounterpartyDecodedCompose<Action>> & {
    name: string;
    btc_in?: number;
    btc_out?: number;
    btc_change?: number;
    btc_fee?: number;
    data?: string | null;
    xcp_fee?: CounterpartyInteger;
    signed_reveal_rawtransaction?: string;
    envelope_script?: string;
    [key: string]: unknown;
  };

type CounterpartyComposeMethods = {
  readonly [Action in CounterpartyComposeAction]: (
    params: ComposeParamsByAction[Action],
  ) => Promise<CounterpartyComposeResult<Action>>;
};
function serverUrl(server: string | ProtocolServer): string {
  return typeof server === "string" ? server : server.url;
}

function activeEncoding(
  signer: CounterpartyComposeSigner,
  support: EncodingSupport,
): CounterpartyEncoding {
  const row = support[signer.kind];
  if (!row) throw new TypeError(`Unknown signer kind: ${signer.kind}`);

  if (signer.encoding) {
    if (!(signer.encoding in row) || row[signer.encoding] === "unsupported") {
      throw new TypeError(
        `Encoding ${signer.encoding} is not available for ${signer.kind}`,
      );
    }
    return signer.encoding;
  }

  const available = (Object.keys(row) as CounterpartyEncoding[]).find(
    (encoding) => row[encoding] !== "unsupported",
  );
  if (!available) {
    throw new TypeError(`No compose encoding is available for ${signer.kind}`);
  }
  return available;
}

function appendQueryValue(
  query: URLSearchParams,
  key: string,
  value: unknown,
): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) appendQueryValue(query, key, item);
    return;
  }
  query.append(key, String(value));
}

function counterpartyComposeTarget<Action extends CounterpartyComposeAction>(
  scopeKey: "address" | "utxo",
  scope: string,
  action: Action,
  params: ComposeParamsByAction[Action],
  encoding: CounterpartyEncoding,
  multisigPublicKey: string,
): string {
  assertCounterpartyComposeArgs(action, params);
  const query = new URLSearchParams();
  const own = new Set([scopeKey, "encoding", "multisig_pubkey", "verbose"]);
  for (const [key, value] of Object.entries(params)) {
    if (!own.has(key)) appendQueryValue(query, key, value);
  }
  query.set("encoding", encoding);
  query.set("multisig_pubkey", multisigPublicKey);
  query.set("verbose", "true");

  const scopeType = scopeKey === "utxo" ? "utxos" : "addresses";
  return `/v2/${scopeType}/${encodeURIComponent(scope)}/compose/${action}?${query}`;
}

export function buildCounterpartyMpmaComposeTarget(
  params: ComposeParamsByAction["mpma"],
): string {
  if (typeof params.address !== "string" || params.address.length === 0) {
    throw new TypeError("address is required for mpma");
  }
  return counterpartyComposeTarget(
    "address",
    params.address,
    "mpma",
    params,
    "multisig",
    "0".repeat(130),
  );
}

function errorFromPayload(
  payload: unknown,
  status: number,
  server: string,
): CounterpartyComposeError {
  const error =
    payload && typeof payload === "object" && "error" in payload
      ? (payload as { error: unknown }).error
      : payload;
  return new CounterpartyComposeError(parseCounterpartyError(error), {
    status,
    server,
  });
}

function buildComposeRequest<Action extends CounterpartyComposeAction>(
  action: Action,
  params: ComposeParamsByAction[Action],
  encoding: CounterpartyEncoding,
  publicKey: string,
): string {
  const scopeKey = action === "detach" || action === "movetoutxo" ? "utxo" : "address";
  const scope = (params as unknown as Record<string, unknown>)[scopeKey];
  if (typeof scope !== "string" || !scope) {
    throw new TypeError(`${scopeKey} is required for ${action}`);
  }
  return counterpartyComposeTarget(scopeKey, scope, action, params, encoding, publicKey);
}

function requestFailure(
  cause: unknown,
  timedOut: boolean,
  server: string,
  timeoutMs: number,
): CounterpartyComposeError {
  const error = timedOut
    ? {
        message: "Counterparty server timed out",
        detail: `${server}: timed out after ${timeoutMs} ms`,
      }
    : {
        message: "Counterparty server is unavailable",
        detail: cause instanceof Error ? cause.message : String(cause),
      };
  return new CounterpartyComposeError(error, { server, cause });
}

type ServerAttempt =
  | { response: Response; payload: unknown }
  | { error: CounterpartyComposeError };
async function runServerAttempt(
  fetch: typeof globalThis.fetch,
  timeoutMs: number,
  serverHealth: ServerHealth,
  server: string,
  target: string,
): Promise<ServerAttempt> {
  const url = `${server.replace(/\/$/, "")}${target}`;
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
  } catch (cause) {
    serverHealth.markFailed(server);
    return { error: requestFailure(cause, timedOut, server, timeoutMs) };
  } finally {
    clearTimeout(timeout);
  }

  if (response.status >= 500) serverHealth.markFailed(server);
  else serverHealth.markOk(server);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause) {
    payload = await response.text().catch(() => "");
    if (response.ok) {
      throw new CounterpartyComposeError(
        {
          message: "Counterparty server returned invalid JSON",
          detail: typeof payload === "string" ? payload : "",
        },
        { status: response.status, server, cause },
      );
    }
  }
  if (!response.ok) {
    const error = errorFromPayload(payload, response.status, server);
    if (response.status >= 500) return { error };
    throw error;
  }
  return { response, payload };
}

function shapeComposeResult<Action extends CounterpartyComposeAction>(
  action: Action,
  response: Response,
  payload: unknown,
  server: string,
): CounterpartyComposeResult<Action> {
  if (payload && typeof payload === "object" && "error" in payload) {
    throw errorFromPayload(payload, response.status, server);
  }
  const result =
    payload && typeof payload === "object" && "result" in payload
      ? (payload as { result: unknown }).result
      : payload;
  if (!result || typeof result !== "object") {
    throw new CounterpartyComposeError(
      { message: "Counterparty server returned an invalid compose result", detail: "" },
      { status: response.status, server },
    );
  }
  const record = result as Record<string, unknown>;
  if (typeof record.rawtransaction !== "string") {
    throw new CounterpartyComposeError(
      { message: "Counterparty compose result has no raw transaction", detail: "" },
      { status: response.status, server },
    );
  }
  const resultParams =
    record.params && typeof record.params === "object"
      ? (record.params as ProtocolParams)
      : {};
  return {
    ...record,
    rawtransaction: record.rawtransaction,
    ...(typeof record.psbt === "string" ? { psbt: record.psbt } : {}),
    params: resultParams,
    name: typeof record.name === "string" ? record.name : action,
    decoded: { action, params: resultParams },
  } as CounterpartyComposeResult<Action>;
}

export class CounterpartyComposeClient implements CounterpartyComposeMethods {
  readonly #servers: readonly string[];
  readonly #signer: CounterpartyComposeSigner;
  readonly #encoding: CounterpartyEncoding;
  readonly #fetch: typeof globalThis.fetch;
  readonly #timeoutMs: number;
  readonly #serverHealth: ServerHealth;

  constructor(options: CounterpartyComposeClientOptions) {
    const network = options.network ?? "mainnet";
    const servers =
      options.servers ?? counterpartyDescriptor.networks[network].defaultServers;
    const timeoutMs = options.timeoutMs ?? 15_000;
    if (servers.length === 0) throw new TypeError("At least one server is required");
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be a positive integer");
    }
    if (!options.signer.publicKey) {
      throw new TypeError("The active signer public key is required");
    }

    this.#servers = servers.map(serverUrl);
    this.#signer = options.signer;
    this.#encoding = activeEncoding(
      options.signer,
      options.encodingSupport ?? counterpartyEncodingSupport,
    );
    this.#fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    this.#timeoutMs = timeoutMs;
    this.#serverHealth = createServerHealth(options.serverHealth);
    if (!this.#fetch) throw new TypeError("A fetch implementation is required");
  }

  attach(params: ComposeParamsByAction["attach"]) { return this.#compose("attach", params); }
  bet(params: ComposeParamsByAction["bet"]) { return this.#compose("bet", params); }
  broadcast(params: ComposeParamsByAction["broadcast"]) { return this.#compose("broadcast", params); }
  btcpay(params: ComposeParamsByAction["btcpay"]) { return this.#compose("btcpay", params); }
  burn(params: ComposeParamsByAction["burn"]) { return this.#compose("burn", params); }
  cancel(params: ComposeParamsByAction["cancel"]) { return this.#compose("cancel", params); }
  destroy(params: ComposeParamsByAction["destroy"]) { return this.#compose("destroy", params); }
  detach(params: ComposeParamsByAction["detach"]) { return this.#compose("detach", params); }
  dispense(params: ComposeParamsByAction["dispense"]) { return this.#compose("dispense", params); }
  dispenser(params: ComposeParamsByAction["dispenser"]) { return this.#compose("dispenser", params); }
  dividend(params: ComposeParamsByAction["dividend"]) { return this.#compose("dividend", params); }
  dogepay(params: ComposeParamsByAction["dogepay"]) { return this.#compose("dogepay", params); }
  fairmint(params: ComposeParamsByAction["fairmint"]) { return this.#compose("fairmint", params); }
  fairminter(params: ComposeParamsByAction["fairminter"]) { return this.#compose("fairminter", params); }
  issuance(params: ComposeParamsByAction["issuance"]) { return this.#compose("issuance", params); }
  movetoutxo(params: ComposeParamsByAction["movetoutxo"]) { return this.#compose("movetoutxo", params); }
  mpma(params: ComposeParamsByAction["mpma"]) { return this.#compose("mpma", params); }
  order(params: ComposeParamsByAction["order"]) { return this.#compose("order", params); }
  pooldeposit(params: ComposeParamsByAction["pooldeposit"]) { return this.#compose("pooldeposit", params); }
  poolwithdraw(params: ComposeParamsByAction["poolwithdraw"]) { return this.#compose("poolwithdraw", params); }
  rps(params: ComposeParamsByAction["rps"]) { return this.#compose("rps", params); }
  rpsresolve(params: ComposeParamsByAction["rpsresolve"]) { return this.#compose("rpsresolve", params); }
  send(params: ComposeParamsByAction["send"]) { return this.#compose("send", params); }
  sweep(params: ComposeParamsByAction["sweep"]) { return this.#compose("sweep", params); }

  async #compose<Action extends CounterpartyComposeAction>(
    action: Action,
    params: ComposeParamsByAction[Action],
  ): Promise<CounterpartyComposeResult<Action>> {
    const target = buildComposeRequest(
      action,
      params,
      this.#encoding,
      this.#signer.publicKey,
    );
    let lastError: CounterpartyComposeError | undefined;
    for (const server of this.#serverHealth.order(this.#servers)) {
      const attempt = await runServerAttempt(
        this.#fetch,
        this.#timeoutMs,
        this.#serverHealth,
        server,
        target,
      );
      if ("error" in attempt) {
        lastError = attempt.error;
        continue;
      }
      return shapeComposeResult(action, attempt.response, attempt.payload, server);
    }
    throw (
      lastError ??
      new CounterpartyComposeError({
        message: "Counterparty request failed",
        detail: "No server accepted the request",
      })
    );
  }
}

export function createCounterpartyComposeClient(
  options: CounterpartyComposeClientOptions,
): CounterpartyComposeClient {
  return new CounterpartyComposeClient(options);
}
