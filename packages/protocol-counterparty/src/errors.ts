export interface ParsedCounterpartyError {
  message: string;
  detail: string;
}

const DEFAULT_ERROR_MESSAGE = "Counterparty request failed";
const UNEXPECTED_RESPONSE_MESSAGE =
  "Counterparty server returned an unexpected response";

function truncate(value: string, maximumLength: number): string {
  if (value.length <= maximumLength) return value;
  return `${value.slice(0, maximumLength - 1)}…`;
}

function isHtmlDocument(value: string): boolean {
  return /^\s*(?:<!doctype|<html)/i.test(value) || /<\/html>/i.test(value);
}

function parsePythonStringList(value: string): string[] | undefined {
  const source = value.trim();
  if (!source.startsWith("[") || !source.endsWith("]")) return undefined;

  const values: string[] = [];
  let index = 1;

  while (index < source.length - 1) {
    while (/\s|,/.test(source[index] ?? "")) index += 1;
    if (index >= source.length - 1) break;

    const quote = source[index];
    if (quote !== "'" && quote !== '"') return undefined;
    index += 1;

    let value = "";
    let closed = false;
    while (index < source.length - 1) {
      const character = source[index];
      index += 1;

      if (character === "\\") {
        const escaped = source[index];
        if (escaped === undefined) return undefined;
        index += 1;
        const escapeValues: Record<string, string> = {
          n: "\n",
          r: "\r",
          t: "\t",
          "\\": "\\",
          "'": "'",
          '"': '"',
        };
        value += escapeValues[escaped] ?? escaped;
        continue;
      }

      if (character === quote) {
        closed = true;
        break;
      }
      value += character;
    }

    if (!closed) return undefined;
    values.push(value);

    while (/\s/.test(source[index] ?? "")) index += 1;
    if (index < source.length - 1 && source[index] !== ",") return undefined;
  }

  return values;
}

function errorText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const nested = record.error ?? record.message ?? record.detail;
    if (nested !== undefined && nested !== value) return errorText(nested);
    try {
      return JSON.stringify(value);
    } catch {
      return DEFAULT_ERROR_MESSAGE;
    }
  }

  if (value === undefined || value === null) return DEFAULT_ERROR_MESSAGE;
  return String(value);
}

export function parseCounterpartyError(value: unknown): ParsedCounterpartyError {
  if (value && typeof value === "object" && !(value instanceof Error)) {
    const record = value as Record<string, unknown>;
    const nested = record.error ?? record.message ?? record.detail;

    if (nested === undefined) {
      let detail: string;
      try {
        detail = JSON.stringify(value) ?? "";
      } catch {
        return { message: DEFAULT_ERROR_MESSAGE, detail: "" };
      }
      return {
        message: DEFAULT_ERROR_MESSAGE,
        detail: truncate(detail, 2000),
      };
    }
  }

  const text = errorText(value).trim() || DEFAULT_ERROR_MESSAGE;
  if (isHtmlDocument(text)) {
    return { message: UNEXPECTED_RESPONSE_MESSAGE, detail: "" };
  }

  const parts = parsePythonStringList(text);

  if (!parts?.length) {
    return { message: truncate(text, 200), detail: "" };
  }

  return {
    message: truncate(parts[0] || DEFAULT_ERROR_MESSAGE, 200),
    detail: truncate(parts.slice(1).join("\n"), 2000),
  };
}

export class CounterpartyComposeError extends Error {
  readonly detail: string;
  readonly status?: number;
  readonly server?: string;

  constructor(
    parsed: ParsedCounterpartyError,
    options: { status?: number; server?: string; cause?: unknown } = {},
  ) {
    super(parsed.message, { cause: options.cause });
    this.name = "CounterpartyComposeError";
    this.detail = parsed.detail;
    this.status = options.status;
    this.server = options.server;
  }
}
