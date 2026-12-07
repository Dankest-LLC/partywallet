import {
  Capability,
  CapabilityError,
  COMPOSE_ACTIONS,
  type ComposeAction,
  type ComposeResult,
  type ProtocolParams,
  type ProtocolServer,
} from "@partywallet/protocol-api";

import { dogepartyWireParams } from "./composeParams.ts";
import { dogepartyDescriptor } from "./descriptor.ts";
import {
  hexBytes,
  parseUnsignedTransaction,
  psbtHexFromTransaction,
  type ParsedTransaction,
} from "./psbt.ts";
import {
  DogepartyRpcClient,
  DogepartyRpcError,
  type DogepartyRpcClientOptions,
} from "./rpc.ts";

const DEFAULT_FEE_PER_KB = 1_000_000;

export const DOGEPARTY_COMPOSE_ACTIONS = COMPOSE_ACTIONS;

export type DogepartyComposeAction = ComposeAction;
export type DogepartyInteger = number | bigint | string;

export interface DogepartyFeeSelection {
  readonly amount: DogepartyInteger;
  readonly unit: "koinu";
  readonly source: string;
}

export interface DogepartySigner {
  readonly kind: "software" | "ledger" | "trezor";
  readonly publicKey?: string;
}

export interface DogepartyComposeClientOptions {
  readonly network?: keyof typeof dogepartyDescriptor.defaultServers;
  readonly servers?: readonly (string | ProtocolServer)[];
  readonly nodeUrls?: readonly (string | ProtocolServer)[];
  readonly fetch?: typeof globalThis.fetch;
  readonly rpcAuthorization?: string;
  readonly authorization?: string;
  readonly rpc?: DogepartyRpcClient;
  readonly fee?: DogepartyInteger | DogepartyFeeSelection;
  readonly feeSource?: string;
  readonly regularDustSize?: DogepartyInteger;
  readonly multisigDustSize?: DogepartyInteger;
  readonly allowUnconfirmedInputs?: boolean;
  readonly disableUtxoLocks?: boolean;
  readonly signer?: DogepartySigner;
}

// PartyWallet fork seam: Preserve deterministic Dogeparty compose explanations like Counterparty.
export class DogepartyComposeError extends Error {
  readonly method: string;
  readonly server?: string;
  readonly status?: number;

  constructor(
    message: string,
    options: {
      readonly method: string;
      readonly server?: string;
      readonly status?: number;
      readonly cause?: unknown;
    },
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "DogepartyComposeError";
    this.method = options.method;
    this.server = options.server;
    this.status = options.status;
  }
}

export interface DogepartyDecodedCompose<Action extends DogepartyComposeAction> {
  readonly action: Action;
  readonly method: string;
  readonly params: ProtocolParams;
}

export type DogepartyComposeResult<Action extends DogepartyComposeAction> =
  ComposeResult<DogepartyDecodedCompose<Action>> & {
    readonly name: Action;
    readonly tx_hex: string;
    readonly doge_in?: number;
    readonly doge_out?: number;
    readonly doge_change?: number;
    readonly doge_fee?: number;
    readonly feeQuote: DogepartyFeeSelection;
    readonly [key: string]: unknown;
  };

export type DogepartyComposeParams = ProtocolParams & {
  readonly source?: string;
  readonly address?: string;
};

type ComposeMethods = {
  readonly [Action in DogepartyComposeAction]: (
    params: DogepartyComposeParams,
  ) => Promise<DogepartyComposeResult<Action>>;
};

const UNSUPPORTED_CAPABILITIES: Readonly<Partial<Record<ComposeAction, Capability>>> = {
  attach: Capability.utxoAttach,
  detach: Capability.utxoAttach,
  fairmint: Capability.fairmint,
  fairminter: Capability.fairminter,
  movetoutxo: Capability.utxoAttach,
  pooldeposit: Capability.ammPools,
  poolwithdraw: Capability.ammPools,
};

function requireSource(params: DogepartyComposeParams, action: ComposeAction): string {
  const source = params.source ?? params.address;
  if (typeof source !== "string" || source.trim() === "") {
    throw new TypeError(`source is required for ${action}`);
  }
  return source;
}

function safeInteger(value: DogepartyInteger, label: string): number {
  let parsed: bigint;
  try {
    if (typeof value === "bigint") {
      parsed = value;
    } else if (typeof value === "number") {
      if (!Number.isSafeInteger(value)) throw new TypeError();
      parsed = BigInt(value);
    } else if (/^(0|[1-9]\d*)$/.test(value)) {
      parsed = BigInt(value);
    } else {
      throw new TypeError();
    }
  } catch {
    throw new TypeError(`${label} must be a non-negative safe integer`);
  }
  const number = Number(parsed);
  if (parsed < 0n || !Number.isSafeInteger(number)) {
    throw new TypeError(`${label} must be a non-negative safe integer`);
  }
  return number;
}

function feeSelection(
  value: DogepartyComposeClientOptions["fee"],
  source: string,
): DogepartyFeeSelection {
  const selection =
    value && typeof value === "object"
      ? value
      : { amount: value ?? dogepartyDescriptor.feeMinimum, unit: "koinu" as const, source };
  if (selection.unit !== "koinu") {
    throw new TypeError("Dogeparty compose fee unit must be koinu");
  }
  if (typeof selection.source !== "string" || selection.source.trim() === "") {
    throw new TypeError("Dogeparty compose fee source is required");
  }
  return Object.freeze({
    amount: safeInteger(selection.amount, "fee"),
    unit: "koinu",
    source: selection.source,
  });
}

const KOINU_PER_KB_MULTIPLIER = 1000n;

function ratePerKilobyte(value: unknown, minimum: number): number {
  let text: string;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    text = value.toFixed(12);
  } else if (typeof value === "string" && /^(0|[1-9]\d*)(\.\d+)?$/.test(value)) {
    text = value;
  } else {
    throw new TypeError("sat_per_vbyte must be a non-negative decimal number");
  }
  const [whole, fraction = ""] = text.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const scaled = BigInt(whole + fraction) * KOINU_PER_KB_MULTIPLIER;
  const perKilobyte = safeInteger(((scaled + scale - 1n) / scale).toString(), "fee_per_kb");
  return Math.max(perKilobyte, minimum);
}

function rpcParams(value: unknown): unknown {
  if (typeof value === "bigint") return safeInteger(value, "compose integer");
  if (Array.isArray(value)) return value.map(rpcParams);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .map(([key, entry]) => [key, rpcParams(entry)]),
    );
  }
  return value;
}

function commaList(value: unknown): unknown {
  return typeof value === "string" ? value.split(",").map((entry) => entry.trim()) : value;
}

function mpmaQuantities(value: unknown): unknown {
  const list = commaList(value);
  return Array.isArray(list)
    ? list.map((entry) => safeInteger(entry as DogepartyInteger, "quantity"))
    : list === undefined
      ? list
      : safeInteger(list as DogepartyInteger, "quantity");
}

function sendQuantity(value: unknown): unknown {
  if (value === undefined) return value;
  return Array.isArray(value)
    ? value.map((entry) => safeInteger(entry as DogepartyInteger, "quantity"))
    : safeInteger(value as DogepartyInteger, "quantity");
}

function mpmaMemos(
  memos: unknown,
  memosAreHex: unknown,
  sends: number,
): { memo?: unknown[]; memo_is_hex?: boolean[] } {
  if (memos === undefined) return {};
  const memo = commaList(memos);
  if (!Array.isArray(memo) || memo.length !== sends) {
    throw new TypeError("memos must hold one memo per recipient");
  }
  const flags = Array.isArray(memosAreHex) ? memosAreHex : memo.map(() => memosAreHex ?? false);
  if (flags.length !== sends || flags.some((flag) => typeof flag !== "boolean")) {
    throw new TypeError("memos_are_hex must be a boolean or one boolean per recipient");
  }
  return { memo, memo_is_hex: flags as boolean[] };
}

function withoutKeys(
  params: DogepartyComposeParams,
  excluded: readonly string[],
): ProtocolParams {
  const keys = new Set(excluded);
  return Object.fromEntries(Object.entries(params).filter(([key]) => !keys.has(key)));
}

function composeFeeDetails(
  params: DogepartyComposeParams,
  defaultFee: DogepartyFeeSelection,
  feeChosen: boolean,
): {
  perKilobyte: number | undefined;
  selectedFee: DogepartyFeeSelection;
  wireFee: number;
} {
  const explicitFee = params.fee !== undefined || feeChosen;
  const exactFee = explicitFee ? undefined : (params.exact_fee ?? undefined);
  const rate =
    explicitFee || exactFee !== undefined ? undefined : (params.sat_per_vbyte ?? undefined);
  const perKilobyte = rate === undefined ? undefined : ratePerKilobyte(rate, DEFAULT_FEE_PER_KB);
  const selectedFee =
    exactFee !== undefined
      ? feeSelection(
          { amount: exactFee as DogepartyInteger, unit: "koinu", source: "exact_fee" },
          "exact_fee",
        )
      : feeSelection(
          params.fee === undefined
            ? defaultFee
            : params.fee as DogepartyInteger | DogepartyFeeSelection,
          defaultFee.source,
        );
  return {
    perKilobyte,
    selectedFee,
    wireFee: safeInteger(selectedFee.amount, "fee"),
  };
}

function composeFeeQuote(
  record: Record<string, unknown>,
  selectedFee: DogepartyFeeSelection,
  wireFee: number,
  perKilobyte: number | undefined,
): DogepartyFeeSelection {
  return perKilobyte === undefined
    ? Object.freeze({ ...selectedFee, amount: wireFee })
    : Object.freeze({
        amount: safeInteger(record.doge_fee as DogepartyInteger, "doge_fee"),
        unit: "koinu" as const,
        source: "sat_per_vbyte",
      });
}

const GENERIC_RPC_EXPLANATION = /^(?:internal|server)(?: rpc)? error$/i;

function composeExplanation(value: unknown, seen = new Set<object>()): string | undefined {
  if (typeof value === "string") {
    const text = value.trim();
    return text ? text.slice(0, 200) : undefined;
  }
  if (!value || typeof value !== "object" || seen.has(value)) return undefined;
  seen.add(value);
  const record = value as Record<string, unknown>;
  const message = composeExplanation(record.message, seen);
  const details = ["data", "detail", "reason", "error"]
    .map((key) => composeExplanation(record[key], seen))
    .find((entry) => entry && !GENERIC_RPC_EXPLANATION.test(entry));
  if (!message || GENERIC_RPC_EXPLANATION.test(message)) return details ?? message;
  return message;
}

function dogepartyComposeError(cause: unknown, method: string): unknown {
  if (!(cause instanceof DogepartyRpcError) || cause.rpcError === undefined) return cause;
  const message = composeExplanation(cause.rpcError);
  if (!message) return cause;
  return new DogepartyComposeError(message, {
    method,
    server: cause.server,
    status: cause.status,
    cause,
  });
}

export class DogepartyComposeClient implements ComposeMethods {
  readonly #rpc: DogepartyRpcClient;
  readonly #fee: DogepartyFeeSelection;
  readonly #feeChosen: boolean;
  readonly #regularDustSize: number;
  readonly #multisigDustSize: number;
  readonly #allowUnconfirmedInputs: boolean;
  readonly #disableUtxoLocks: boolean;
  readonly #encoding: "auto" | "opreturn";
  readonly #pubkey: string | undefined;

  constructor(options: DogepartyComposeClientOptions = {}) {
    const rpcOptions: DogepartyRpcClientOptions = {
      network: options.network,
      servers: options.servers ?? options.nodeUrls,
      fetch: options.fetch,
      authorization: options.rpcAuthorization ?? options.authorization,
    };
    this.#rpc = options.rpc ?? new DogepartyRpcClient(rpcOptions);
    this.#fee = feeSelection(options.fee, options.feeSource ?? "dogeparty-descriptor");
    this.#feeChosen = options.fee !== undefined;
    this.#regularDustSize = safeInteger(
      options.regularDustSize ?? dogepartyDescriptor.dust.regular,
      "regularDustSize",
    );
    this.#multisigDustSize = safeInteger(
      options.multisigDustSize ?? dogepartyDescriptor.dust.multisig,
      "multisigDustSize",
    );
    this.#allowUnconfirmedInputs = options.allowUnconfirmedInputs ?? false;
    this.#disableUtxoLocks = options.disableUtxoLocks ?? true;
    const signer = options.signer;
    this.#encoding = signer?.kind === "ledger" || signer?.kind === "trezor" ? "opreturn" : "auto";
    this.#pubkey =
      typeof signer?.publicKey === "string" && signer.publicKey.trim() !== ""
        ? signer.publicKey.trim()
        : undefined;
  }

  attach(params: DogepartyComposeParams) { return this.#unsupported("attach", params); }
  bet(params: DogepartyComposeParams) { return this.#compose("bet", "bet", params); }
  broadcast(params: DogepartyComposeParams) {
    return this.#compose("broadcast", "broadcast", params);
  }
  btcpay(params: DogepartyComposeParams) { return this.#compose("btcpay", "dogepay", params); }
  burn(params: DogepartyComposeParams) { return this.#compose("burn", "burn", params); }
  cancel(params: DogepartyComposeParams) { return this.#compose("cancel", "cancel", params); }
  destroy(params: DogepartyComposeParams) { return this.#compose("destroy", "destroy", params); }
  detach(params: DogepartyComposeParams) { return this.#unsupported("detach", params); }
  dispense(params: DogepartyComposeParams) {
    const dispenser = params.dispenser ?? params.destination;
    if (typeof dispenser !== "string" || dispenser.trim() === "") {
      return Promise.reject(new TypeError("dispenser is required for dispense"));
    }
    const rest = withoutKeys(params, ["dispenser"]);
    return this.#compose("dispense", "send", {
      ...rest,
      destination: dispenser,
      asset: "DOGE",
    });
  }
  dispenser(params: DogepartyComposeParams) {
    return this.#compose("dispenser", "dispenser", params);
  }
  dividend(params: DogepartyComposeParams) {
    return this.#compose("dividend", "dividend", params);
  }
  dogepay(params: DogepartyComposeParams) { return this.#compose("dogepay", "dogepay", params); }
  fairmint(params: DogepartyComposeParams) { return this.#unsupported("fairmint", params); }
  fairminter(params: DogepartyComposeParams) { return this.#unsupported("fairminter", params); }
  issuance(params: DogepartyComposeParams) {
    return this.#compose("issuance", "issuance", params);
  }
  movetoutxo(params: DogepartyComposeParams) { return this.#unsupported("movetoutxo", params); }
  async mpma(params: DogepartyComposeParams) {
    const { assets, destinations, quantities, memos, memos_are_hex: memosAreHex, ...rest } = params;
    const destination = commaList(destinations);
    const sends = Array.isArray(destination) ? destination.length : 1;
    return this.#compose("mpma", "send", {
      ...rest,
      asset: commaList(assets),
      destination,
      quantity: mpmaQuantities(quantities),
      ...mpmaMemos(memos, memosAreHex, sends),
    });
  }
  order(params: DogepartyComposeParams) { return this.#compose("order", "order", params); }
  pooldeposit(params: DogepartyComposeParams) {
    return this.#unsupported("pooldeposit", params);
  }
  poolwithdraw(params: DogepartyComposeParams) {
    return this.#unsupported("poolwithdraw", params);
  }
  rps(params: DogepartyComposeParams) { return this.#compose("rps", "rps", params); }
  rpsresolve(params: DogepartyComposeParams) {
    return this.#compose("rpsresolve", "rpsresolve", params);
  }
  send(params: DogepartyComposeParams) { return this.#compose("send", "send", params); }
  sweep(params: DogepartyComposeParams) { return this.#compose("sweep", "sweep", params); }

  async #unsupported<Action extends ComposeAction>(
    action: Action,
    params: DogepartyComposeParams,
  ): Promise<DogepartyComposeResult<Action>> {
    void params;
    throw new CapabilityError(UNSUPPORTED_CAPABILITIES[action]!, dogepartyDescriptor.id);
  }

  async #compose<Action extends ComposeAction>(
    action: Action,
    rpcAction: string,
    params: DogepartyComposeParams,
  ): Promise<DogepartyComposeResult<Action>> {
    const source = requireSource(params, action);
    const actionParams = withoutKeys(params, [
      "address",
      "source",
      "encoding",
      "extended_tx_info",
    ]);
    const normalizedActionParams = rpcAction === "send"
      ? { ...actionParams, quantity: sendQuantity(actionParams.quantity) }
      : actionParams;
    const { perKilobyte, selectedFee, wireFee } = composeFeeDetails(
      params,
      this.#fee,
      this.#feeChosen,
    );
    const wireParams = dogepartyWireParams(rpcAction, rpcParams({
      source,
      ...normalizedActionParams,
      ...(this.#pubkey === undefined ? {} : { pubkey: this.#pubkey }),
      allow_unconfirmed_inputs:
        params.allow_unconfirmed_inputs ?? this.#allowUnconfirmedInputs,
      disable_utxo_locks: params.disable_utxo_locks ?? this.#disableUtxoLocks,
      encoding: this.#encoding,
      extended_tx_info: true,
      ...(perKilobyte === undefined ? { fee: wireFee } : { fee_per_kb: perKilobyte }),
      multisig_dust_size: safeInteger(
        (params.multisig_dust_size as DogepartyInteger | undefined) ?? this.#multisigDustSize,
        "multisig_dust_size",
      ),
      regular_dust_size: safeInteger(
        (params.regular_dust_size as DogepartyInteger | undefined) ?? this.#regularDustSize,
        "regular_dust_size",
      ),
    }) as ProtocolParams);
    const method = `create_${rpcAction}`;
    let result: unknown;
    try {
      result = await this.#rpc.call<unknown>(method, wireParams);
    } catch (cause) {
      // PartyWallet fork seam: Expose server compose refusals without RPC method prefixes.
      throw dogepartyComposeError(cause, method);
    }
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new TypeError(`create_${rpcAction} returned an invalid compose result`);
    }
    const record = result as Record<string, unknown>;
    if (typeof record.tx_hex !== "string") {
      throw new TypeError(`create_${rpcAction} returned no tx_hex`);
    }
    const feeQuote = composeFeeQuote(record, selectedFee, wireFee, perKilobyte);
    const transaction = parseUnsignedTransaction(record.tx_hex);
    const previousTransactions = await this.#previousTransactions(transaction);
    return {
      ...record,
      tx_hex: record.tx_hex,
      rawtransaction: record.tx_hex,
      psbt: psbtHexFromTransaction(transaction, previousTransactions),
      params: wireParams,
      name: action,
      feeQuote,
      decoded: { action, method, params: wireParams },
    } as DogepartyComposeResult<Action>;
  }

  #previousTransactions(transaction: ParsedTransaction): Promise<Uint8Array[]> {
    return Promise.all(transaction.inputTxids.map(async (txHash) => {
      const previous = await this.#rpc.call<unknown>("getrawtransaction", {
        tx_hash: txHash,
        verbose: true,
      });
      const hex =
        typeof previous === "string"
          ? previous
          : previous && typeof previous === "object" && "hex" in previous
            ? (previous as { hex?: unknown }).hex
            : undefined;
      if (typeof hex !== "string") {
        throw new TypeError(`getrawtransaction returned no hex for ${txHash}`);
      }
      return hexBytes(hex, `previous transaction ${txHash}`);
    }));
  }
}

export function createDogepartyComposeClient(
  options: DogepartyComposeClientOptions = {},
): DogepartyComposeClient {
  return new DogepartyComposeClient(options);
}
