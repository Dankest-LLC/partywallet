const apiPort = process.env.COUNTERPARTY_API_PORT ?? "24000";

export const counterpartyApiUrl = process.env.COUNTERPARTY_API_URL
  ?? `http://127.0.0.1:${apiPort}/v2/`;
