export type NodeRowsCaller = (method: string, params: Record<string, unknown>) => Promise<unknown>;

export interface NodeRowsOptions {
  readonly pageSize?: number;
  readonly maxPages?: number;
}

export interface NodeRows<Row = unknown> {
  readonly rows: Row[];
  readonly truncated: boolean;
}

/**
 * The node caps every table read at its row limit and returns the first page
 * by default, so a single call silently drops everything past it. This pages
 * with limit and offset until a short page arrives, and reports truncation
 * when the page budget ran out while pages were still full.
 */
export async function readAllNodeRows<Row = unknown>(
  call: NodeRowsCaller,
  method: string,
  params: Record<string, unknown>,
  { pageSize = 1000, maxPages = 20 }: NodeRowsOptions = {},
): Promise<NodeRows<Row>> {
  const rows: Row[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const result = await call(method, { ...params, limit: pageSize, offset: page * pageSize });
    if (!Array.isArray(result)) {
      throw new TypeError(`${method} returned a non-array result`);
    }
    rows.push(...(result as Row[]));
    if (result.length < pageSize) {
      return { rows, truncated: false };
    }
  }
  return { rows, truncated: true };
}
