#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SERVER = "https://cp20-api.tokenscan.io:14001";
const SOURCE_ADDRESS = "mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW";
const DESTINATION_ADDRESS = SOURCE_ADDRESS;
const SOURCE_ASSET = "A502692078271204081";
const DISPENSER_ADDRESS = "tb1qtq9cp89ky23fdde8e69u7xdctz5h0qkucy0tdk";
const FAIRMINTER_ASSET = "A3793747008166936717";
const SOURCE_UTXO =
  "3cdad7c22f811acfa0bbf4e0a3dff12d7ac8d2a646943cbff4ae0c1a16de02b4:1";
const MULTISIG_PUBLIC_KEY =
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const ZERO_HASH = "0".repeat(64);
const ZERO_MATCH_ID = ZERO_HASH.repeat(2);

const ACTIONS = {
  attach: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { asset: SOURCE_ASSET, quantity: 1, utxo_value: 1000 },
  },
  bet: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      feed_address: SOURCE_ADDRESS,
      bet_type: 2,
      deadline: 1893456000,
      wager_quantity: 1,
      counterwager_quantity: 1,
      expiration: 10,
      target_value: 1,
    },
  },
  broadcast: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      timestamp: 0,
      value: 0,
      fee_fraction: 0,
      text: "PartyWallet fixture capture",
    },
  },
  btcpay: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { order_match_id: ZERO_MATCH_ID },
  },
  burn: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { quantity: 1 },
  },
  cancel: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { offer_hash: ZERO_HASH },
  },
  destroy: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { asset: SOURCE_ASSET, quantity: 1, tag: "fixture" },
  },
  detach: {
    scope: "utxo",
    value: SOURCE_UTXO,
    params: { destination: DESTINATION_ADDRESS },
  },
  dispense: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { dispenser: DISPENSER_ADDRESS, quantity: 6500 },
  },
  dispenser: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      asset: SOURCE_ASSET,
      give_quantity: 1,
      escrow_quantity: 1,
      mainchainrate: 1000,
      status: 0,
    },
  },
  dividend: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { quantity_per_unit: 2, asset: SOURCE_ASSET, dividend_asset: "XCP" },
  },
  dogepay: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { order_match_id: ZERO_MATCH_ID },
  },
  fairmint: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { asset: FAIRMINTER_ASSET },
  },
  fairminter: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      asset: "A95428956661682555",
      lot_price: 0,
      lot_size: 1,
      max_mint_per_tx: 1,
      hard_cap: 10,
      divisible: false,
      description: "PartyWallet fixture capture",
    },
  },
  issuance: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      asset: SOURCE_ASSET,
      quantity: 1,
      divisible: true,
      description: "My First Token",
    },
  },
  movetoutxo: {
    scope: "utxo",
    value: SOURCE_UTXO,
    params: { destination: DESTINATION_ADDRESS, utxo_value: 1000 },
  },
  mpma: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      assets: `XCP,${SOURCE_ASSET}`,
      destinations: `${DESTINATION_ADDRESS},${DESTINATION_ADDRESS}`,
      quantities: "1,1",
    },
  },
  order: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      give_asset: "XCP",
      give_quantity: 1,
      get_asset: "BTC",
      get_quantity: 1,
      expiration: 10,
      fee_required: 0,
    },
  },
  pooldeposit: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      asset_a: "XCP",
      asset_b: SOURCE_ASSET,
      quantity_a: 1,
      quantity_b: 1,
      min_lp_quantity: 0,
    },
  },
  poolwithdraw: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      asset_a: "XCP",
      asset_b: SOURCE_ASSET,
      quantity: 1,
      min_quantity_a: 0,
      min_quantity_b: 0,
    },
  },
  rps: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      possible_moves: 3,
      wager: 1,
      move_random_hash: ZERO_HASH,
      expiration: 10,
    },
  },
  rpsresolve: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: { move: 1, random: ZERO_HASH, rps_match_id: ZERO_MATCH_ID },
  },
  send: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      destination: DESTINATION_ADDRESS,
      asset: "XCP",
      quantity: 1,
      memo: "PartyWallet fixture capture",
      use_enhanced_send: true,
    },
  },
  sweep: {
    scope: "address",
    value: SOURCE_ADDRESS,
    params: {
      destination: DISPENSER_ADDRESS,
      flags: 3,
      memo: "PartyWallet fixture capture",
    },
  },
};

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const fixtureDirectory = resolve(
  scriptDirectory,
  "../../test/fixtures/counterparty/compose",
);

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function appendParam(query, key, value) {
  if (Array.isArray(value)) {
    for (const item of value) query.append(key, String(item));
    return;
  }
  query.append(key, String(value));
}

async function responseBody(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Expected JSON from ${url}, received HTTP ${response.status}`);
  }
}

async function assertFunded(server) {
  const encodedAddress = encodeURIComponent(SOURCE_ADDRESS);
  const [balance, utxos] = await Promise.all([
    responseBody(`${server}/v2/addresses/${encodedAddress}/balances/XCP`),
    responseBody(`${server}/v2/bitcoin/addresses/${encodedAddress}/utxos`),
  ]);
  const balanceRows = Array.isArray(balance.result) ? balance.result : [balance.result];
  const xcp = balanceRows.find((row) => row?.asset === "XCP");
  if (!xcp || Number(xcp.quantity) <= 0) {
    throw new Error(`${SOURCE_ADDRESS} does not hold XCP`);
  }
  if (!Array.isArray(utxos.result) || !utxos.result.some((utxo) => utxo.value > 0)) {
    throw new Error(`${SOURCE_ADDRESS} does not hold BTC`);
  }
}

async function recordAction(server, action, definition) {
  const scopePlural = definition.scope === "utxo" ? "utxos" : "addresses";
  const pathname = `/v2/${scopePlural}/${encodeURIComponent(definition.value)}/compose/${action}`;
  const params = {
    ...definition.params,
    sat_per_vbyte: 1,
    disable_utxo_locks: true,
    encoding: "opreturn",
    multisig_pubkey: MULTISIG_PUBLIC_KEY,
    verbose: true,
  };
  const url = new URL(pathname, server);
  for (const [key, value] of Object.entries(params)) appendParam(url.searchParams, key, value);

  const response = await responseBody(url);
  const fixture = {
    source: server,
    request: { scope: definition.scope, source: definition.value, params },
    response,
  };
  await writeFile(
    resolve(fixtureDirectory, `${action}.json`),
    `${JSON.stringify(fixture, null, 2)}\n`,
  );
  console.log(`${action}: ${response?.result?.rawtransaction ? "transaction" : "error"}`);
  return Boolean(response?.result?.rawtransaction);
}

function fixtureReadme(server) {
  return `# Counterparty compose recordings

These fixtures were recorded by \`tools/fixtures/counterparty-record.mjs\` from
\`${server}\`. The public Bitcoin testnet4 source address is
\`${SOURCE_ADDRESS}\`; the recorder verifies that it holds both BTC and XCP
before issuing compose requests. Compose requests use
\`disable_utxo_locks=true\` and are never signed or broadcast.

Record them with:

\`\`\`sh
../../.nvm/versions/node/v22.22.3/bin/node tools/fixtures/counterparty-record.mjs
\`\`\`

Each JSON file contains the API origin, the request parameters, and the parsed
response body returned by the API. Some actions intentionally contain the
server error body because the public address cannot perform them or the action
is not exposed by Counterparty Core.
`;
}

async function main() {
  const server = option("--server", DEFAULT_SERVER).replace(/\/+$/, "");
  await assertFunded(server);
  await mkdir(fixtureDirectory, { recursive: true });

  let successes = 0;
  for (const [action, definition] of Object.entries(ACTIONS)) {
    if (await recordAction(server, action, definition)) successes += 1;
  }

  if (successes < 5) throw new Error(`Expected at least 5 transactions, received ${successes}`);
  await writeFile(resolve(fixtureDirectory, "README.md"), fixtureReadme(server));
  console.log(`recorded ${Object.keys(ACTIONS).length} fixtures (${successes} transactions)`);
}

await main();
