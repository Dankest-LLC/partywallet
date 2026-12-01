#!/usr/bin/env node

import { counterpartyApiUrl } from "./config.js";

const response = await fetch(counterpartyApiUrl);

if (!response.ok) {
  throw new Error(`Counterparty API returned HTTP ${response.status}`);
}

const payload = await response.json();
if (payload.error) {
  throw new Error(`Counterparty API error: ${JSON.stringify(payload.error)}`);
}

const result = payload.result;
if (result?.network !== "regtest") {
  throw new Error(`Expected network=regtest, received ${JSON.stringify(result)}`);
}
if (!Number.isInteger(result.counterparty_height) || result.counterparty_height < 0) {
  throw new Error(`Expected a Counterparty tip height, received ${JSON.stringify(result)}`);
}
if (result.server_ready !== true) {
  throw new Error(`Expected server_ready=true, received ${JSON.stringify(result)}`);
}

console.log(JSON.stringify({
  network: result.network,
  server_ready: result.server_ready,
  counterparty_height: result.counterparty_height,
  backend_height: result.backend_height,
  version: result.version,
}));
