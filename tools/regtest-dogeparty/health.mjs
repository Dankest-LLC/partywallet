#!/usr/bin/env node

import {
  dogepartyRpcPassword,
  dogepartyRpcUrl,
  dogepartyRpcUsername,
} from "./config.js";

const authorization = Buffer.from([
  dogepartyRpcUsername,
  dogepartyRpcPassword,
].join(":")).toString("base64");

const response = await fetch(dogepartyRpcUrl, {
  method: "POST",
  headers: {
    authorization: `Basic ${authorization}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: "partywallet-regtest-health",
    method: "get_running_info",
    params: {},
  }),
});

if (!response.ok) {
  throw new Error(`Dogeparty RPC returned HTTP ${response.status}`);
}

const payload = await response.json();
if (payload.error) {
  throw new Error(`Dogeparty RPC error: ${JSON.stringify(payload.error)}`);
}

if (payload.result?.running_regtest !== true) {
  throw new Error(`Expected running_regtest=true, received ${JSON.stringify(payload.result)}`);
}

console.log(JSON.stringify({
  running_regtest: payload.result.running_regtest,
  server_ready: payload.result.server_ready,
  dogecoin_block_count: payload.result.dogecoin_block_count,
  version: [
    payload.result.version_major,
    payload.result.version_minor,
    payload.result.version_revision,
  ].join("."),
}));
