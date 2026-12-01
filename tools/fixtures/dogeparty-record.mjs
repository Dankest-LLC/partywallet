#!/usr/bin/env node

import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import {
  dogecoinRpcCredentials,
  dogecoinRpcUrl,
  dogepartyRpcCredentials,
  dogepartyRpcUrls,
} from "./config.js";

const fixtureDirectory = fileURLToPath(
  new URL("../../test/fixtures/dogeparty/", import.meta.url),
);
const unit = 100_000_000;
const asset = "PWFIXTURE";
const composeDefaults = {
  allow_unconfirmed_inputs: false,
  disable_utxo_locks: true,
  encoding: "auto",
  extended_tx_info: true,
  fee: 1_000_000,
  multisig_dust_size: 1_000_000,
  regular_dust_size: 1_000_000,
};
const fixtureNames = [
  "get-running-info",
  "get-balances",
  "get-unspent-txouts",
  "get-dispensers",
  "get-orders",
  "get-asset-info",
  "fee-per-kb",
  "getrawtransaction-issuance",
  "getrawtransaction-dispenser",
  "getrawtransaction-order",
  "create-send",
  "create-issuance",
  "create-broadcast",
  "create-order",
  "create-dividend",
  "create-cancel",
  "create-burn",
  "create-destroy",
  "create-dogepay",
  "create-sweep",
  "create-dispenser",
];

function parseArguments(args) {
  const options = { check: false, endpoints: [] };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--check") {
      options.check = true;
    } else if (argument === "--endpoint" && args[index + 1]) {
      options.endpoints.push(args[index + 1]);
      index += 1;
    } else if (argument === "--dogecoin-endpoint" && args[index + 1]) {
      options.dogecoinEndpoint = args[index + 1];
      index += 1;
    } else if (argument === "--out" && args[index + 1]) {
      options.outputDirectory = args[index + 1];
      index += 1;
    } else {
      throw new Error(
        "Usage: node tools/fixtures/dogeparty-record.mjs [--check] [--endpoint URL] [--dogecoin-endpoint URL] [--out DIR]",
      );
    }
  }
  return options;
}

function authorization(username, password) {
  return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
}

async function postJson(endpoint, body, auth) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${endpoint} returned HTTP ${response.status}`);
  }
  return response.json();
}

function createDogepartyClient(endpoints, onAttempt = () => {}) {
  const { username, password } = dogepartyRpcCredentials();
  const auth = authorization(username, password);
  let requestNumber = 0;

  return async (method, params = {}, id) => {
    const request = {
      jsonrpc: "2.0",
      id: id ?? `dogeparty-record-${++requestNumber}`,
      method,
      params,
    };
    const failures = [];
    for (let attempt = 0; attempt < 8; attempt += 1) {
      for (const endpoint of endpoints) {
        try {
          const response = await postJson(endpoint, request, auth);
          if (response.error) {
            throw new Error(JSON.stringify(response.error));
          }
          onAttempt({ endpoint, method, outcome: "success" });
          return { request, response };
        } catch (error) {
          onAttempt({ endpoint, method, outcome: "failure" });
          failures.push(`${endpoint}: ${error.message}`);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Dogeparty RPC failed over all endpoints:\n${failures.join("\n")}`);
  };
}

function createDogecoinClient(endpoint, onCall = () => {}) {
  const { username, password } = dogecoinRpcCredentials();
  const auth = authorization(username, password);
  let requestNumber = 0;
  return async (method, params = []) => {
    onCall(method);
    const response = await postJson(
      endpoint,
      { jsonrpc: "1.0", id: `dogeparty-setup-${++requestNumber}`, method, params },
      auth,
    );
    if (response.error) {
      throw new Error(`Dogecoin RPC ${method}: ${JSON.stringify(response.error)}`);
    }
    return response.result;
  };
}

function decodeBase58(value) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = 0n;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error(`Invalid base58 character ${character}`);
    number = number * 58n + BigInt(digit);
  }
  let hex = number.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  const decoded = number === 0n ? Buffer.alloc(0) : Buffer.from(hex, "hex");
  let leadingZeroes = 0;
  while (value[leadingZeroes] === "1") leadingZeroes += 1;
  return Buffer.concat([Buffer.alloc(leadingZeroes), decoded]);
}

function encodeBase58(value) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = value.length ? BigInt(`0x${value.toString("hex")}`) : 0n;
  let encoded = "";
  while (number > 0n) {
    encoded = alphabet[Number(number % 58n)] + encoded;
    number /= 58n;
  }
  let leadingZeroes = 0;
  while (value[leadingZeroes] === 0) leadingZeroes += 1;
  return `${"1".repeat(leadingZeroes)}${encoded}`;
}

function convertAddress(address, version) {
  const decoded = decodeBase58(address);
  if (decoded.length !== 25) throw new Error(`Unexpected address length for ${address}`);
  const payload = Buffer.concat([Buffer.from([version]), decoded.subarray(1, -4)]);
  const first = createHash("sha256").update(payload).digest();
  const checksum = createHash("sha256").update(first).digest().subarray(0, 4);
  return encodeBase58(Buffer.concat([payload, checksum]));
}

function toDogepartyAddress(coreAddress) {
  return convertAddress(coreAddress, 0x71);
}

function toCoreAddress(dogepartyAddress) {
  return convertAddress(dogepartyAddress, 0x6f);
}

function filter(field, value) {
  return { field, op: "==", value };
}

async function waitForDogeparty(dogeparty, expectedHeight) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const { response } = await dogeparty("get_running_info");
    if (
      response.result?.server_ready === true &&
      response.result?.db_caught_up === true &&
      response.result?.last_block?.block_index >= expectedHeight
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Dogeparty did not reach Dogecoin block ${expectedHeight}`);
}

async function resolveSetupAddresses(dogeparty, dogecoin) {
  const { response: xdpResponse } = await dogeparty("get_balances", {
    filters: filter("asset", "XDP"),
    order_by: "quantity",
    order_dir: "DESC",
  });
  const source = xdpResponse.result?.[0]?.address;
  if (!source) throw new Error("The regtest node has no funded XDP address");

  let coreDestinations = await dogecoin("getaddressesbyaccount", [
    "partywallet-fixture-recorder",
  ]);
  if (coreDestinations.length === 0) {
    coreDestinations = [
      await dogecoin("getnewaddress", ["partywallet-fixture-recorder"]),
    ];
  }
  const destination = toDogepartyAddress(coreDestinations[0]);
  const miningAddresses = await dogecoin("getaddressesbyaccount", [
    "partywallet-regtest",
  ]);
  if (miningAddresses.length === 0) {
    throw new Error("The regtest mining account has no address");
  }
  return { destination, miningAddress: miningAddresses[0], source, xdpResponse };
}

function createSetupOperations(dogeparty, dogecoin, source, miningAddress) {
  const customInputs = async () => {
    const unspent = await dogecoin("listunspent", [
      1,
      9_999_999,
      [toCoreAddress(source)],
    ]);
    const input = unspent
      .filter((candidate) => candidate.spendable)
      .sort((left, right) => right.amount - left.amount)[0];
    if (!input) throw new Error("The funded fixture address has no spendable input");
    return [
      {
        txid: input.txid,
        vout: input.vout,
        amount: input.amount,
        value: Math.round(input.amount * unit),
        scriptPubKey: input.scriptPubKey,
        confirmations: input.confirmations,
      },
    ];
  };

  const mineComposed = async (method, params) => {
    const { response } = await dogeparty(method, {
      ...params,
      ...composeDefaults,
      custom_inputs: await customInputs(),
    });
    const txHex = response.result?.tx_hex;
    if (!txHex) throw new Error(`${method} did not return extended transaction info`);
    const signed = await dogecoin("signrawtransaction", [txHex]);
    if (!signed.complete) {
      throw new Error(
        `Dogecoin Core could not sign ${method}: ${JSON.stringify(signed.errors ?? [])}`,
      );
    }
    const txid = await dogecoin("sendrawtransaction", [signed.hex]);
    const hashes = await dogecoin("generatetoaddress", [1, miningAddress]);
    const height = await dogecoin("getblockcount");
    await waitForDogeparty(dogeparty, height);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    if (hashes.length !== 1) throw new Error(`Mining ${method} did not return a block`);
    return txid;
  };

  const rows = async (method, filters, extra = {}) => {
    const { response } = await dogeparty(method, { filters, ...extra });
    return response.result;
  };
  return { customInputs, mineComposed, rows };
}

async function ensureXdpBalance(context) {
  const { dogecoin, dogeparty, mineComposed, miningAddress, source, xdpResponse } = context;
  if (xdpResponse.result[0].quantity < unit) {
    await dogecoin("sendtoaddress", [toCoreAddress(source), 20]);
    await dogecoin("generatetoaddress", [1, miningAddress]);
    await waitForDogeparty(dogeparty, await dogecoin("getblockcount"));
    await mineComposed("create_burn", {
      source,
      quantity: 10 * unit,
      overburn: false,
    });
    const { response } = await dogeparty("get_balances", {
      filters: [filter("address", source), filter("asset", "XDP")],
    });
    if ((response.result?.[0]?.quantity ?? 0) < unit) {
      throw new Error("Fixture setup did not create enough XDP");
    }
  }
}

async function ensureIssuance(rows, mineComposed, source) {
  let issuances = await rows("get_issuances", filter("asset", asset), {
    order_by: "tx_index",
    order_dir: "ASC",
  });
  let issuanceTxid = issuances.find((row) => row.status === "valid")?.tx_hash;
  if (!issuanceTxid) {
    issuanceTxid = await mineComposed("create_issuance", {
      source,
      transfer_destination: null,
      asset,
      quantity: 100_000 * unit,
      divisible: true,
      lock: false,
      reset: false,
      description: "PartyWallet Dogeparty fixture",
    });
    issuances = await rows("get_issuances", filter("tx_hash", issuanceTxid));
    if (issuances[0]?.status !== "valid") throw new Error("Fixture issuance is not valid");
  }
  return issuanceTxid;
}

async function ensureDestinationBalance(rows, mineComposed, source, destination) {
  const destinationBalance = await rows("get_balances", [
    filter("address", destination),
    filter("asset", asset),
  ]);
  if (!destinationBalance[0]?.quantity) {
    await mineComposed("create_send", {
      source,
      destination,
      asset,
      quantity: 100 * unit,
      memo: "fixture holder",
      memo_is_hex: false,
    });
  }
}

async function ensureDispenser(rows, mineComposed, source) {
  let dispensers = await rows("get_dispensers", [
    filter("source", source),
    filter("asset", asset),
    filter("status", 0),
  ]);
  let dispenserTxid = dispensers[0]?.tx_hash;
  if (!dispenserTxid) {
    dispenserTxid = await mineComposed("create_dispenser", {
      source,
      asset,
      give_quantity: unit,
      escrow_quantity: 10 * unit,
      mainchainrate: unit,
      status: 0,
    });
    dispensers = await rows("get_dispensers", filter("tx_hash", dispenserTxid));
    if (dispensers[0]?.status !== 0) throw new Error("Fixture dispenser is not open");
  }
  return dispenserTxid;
}

async function ensureOrder(rows, mineComposed, source) {
  let openOrders = await rows("get_orders", [
    filter("source", source),
    filter("give_asset", "XDP"),
    filter("get_asset", asset),
    filter("status", "open"),
  ]);
  let orderTxid = openOrders[0]?.tx_hash;
  if (!orderTxid) {
    orderTxid = await mineComposed("create_order", {
      source,
      give_asset: "XDP",
      give_quantity: unit,
      get_asset: asset,
      get_quantity: unit,
      expiration: 1000,
      fee_required: 0,
    });
    openOrders = await rows("get_orders", filter("tx_hash", orderTxid));
    if (openOrders[0]?.status !== "open") throw new Error("Fixture order is not open");
  }
  return orderTxid;
}

async function ensureDogepayMatch(rows, mineComposed, source) {
  let matches = await rows("get_order_matches", [
    filter("status", "pending"),
    filter("forward_asset", "DOGE"),
    filter("backward_asset", asset),
  ]);
  if (matches.length === 0) {
    await mineComposed("create_order", {
      source,
      give_asset: asset,
      give_quantity: unit,
      get_asset: "DOGE",
      get_quantity: unit,
      expiration: 1000,
      fee_required: 0,
    });
    await mineComposed("create_order", {
      source,
      give_asset: "DOGE",
      give_quantity: unit,
      get_asset: asset,
      get_quantity: unit,
      expiration: 1000,
      fee_required: 0,
    });
    matches = await rows("get_order_matches", filter("status", "pending"));
  }
  const dogepayMatch = matches.find(
    (row) =>
      (row.forward_asset === "DOGE" && row.backward_asset === asset) ||
      (row.backward_asset === "DOGE" && row.forward_asset === asset),
  );
  if (!dogepayMatch) throw new Error("Fixture DOGE order match was not created");
  return dogepayMatch.id;
}

async function setupState(dogeparty, dogecoin) {
  const addresses = await resolveSetupAddresses(dogeparty, dogecoin);
  const { destination, miningAddress, source, xdpResponse } = addresses;
  const operations = createSetupOperations(dogeparty, dogecoin, source, miningAddress);
  const { customInputs, mineComposed, rows } = operations;
  await ensureXdpBalance({ dogecoin, dogeparty, mineComposed, miningAddress, source, xdpResponse });
  const issuanceTxid = await ensureIssuance(rows, mineComposed, source);
  await ensureDestinationBalance(rows, mineComposed, source, destination);
  const dispenserTxid = await ensureDispenser(rows, mineComposed, source);
  const orderTxid = await ensureOrder(rows, mineComposed, source);
  const orderMatchId = await ensureDogepayMatch(rows, mineComposed, source);
  return {
    source,
    destination,
    issuanceTxid,
    dispenserTxid,
    orderTxid,
    orderMatchId,
    customInputs: await customInputs(),
  };
}

function defineCases(state) {
  const compose = (params) => ({
    ...params,
    ...composeDefaults,
    custom_inputs: state.customInputs,
  });
  return [
    ["get-running-info", "get_running_info", {}],
    ["get-balances", "get_balances", { filters: filter("address", state.source) }],
    ["get-unspent-txouts", "get_unspent_txouts", { address: state.source }],
    ["get-dispensers", "get_dispensers", { filters: filter("source", state.source) }],
    ["get-orders", "get_orders", { filters: filter("source", state.source) }],
    ["get-asset-info", "get_asset_info", { assets: ["DOGE", "XDP", asset] }],
    ["fee-per-kb", "fee_per_kb", {}],
    ["getrawtransaction-issuance", "getrawtransaction", { tx_hash: state.issuanceTxid, verbose: true }],
    ["getrawtransaction-dispenser", "getrawtransaction", { tx_hash: state.dispenserTxid, verbose: true }],
    ["getrawtransaction-order", "getrawtransaction", { tx_hash: state.orderTxid, verbose: true }],
    ["create-send", "create_send", compose({ source: state.source, destination: state.destination, asset: "XDP", quantity: unit, memo: "fixture send", memo_is_hex: false })],
    ["create-issuance", "create_issuance", compose({ source: state.source, transfer_destination: null, asset, quantity: unit, divisible: true, lock: false, reset: false, description: "fixture reissuance" })],
    ["create-broadcast", "create_broadcast", compose({ source: state.source, timestamp: 1_700_000_000, value: 1.25, fee_fraction: 0, text: "PartyWallet fixture" })],
    ["create-order", "create_order", compose({ source: state.source, give_asset: "XDP", give_quantity: unit, get_asset: "DOGE", get_quantity: unit, expiration: 100, fee_required: 0 })],
    ["create-dividend", "create_dividend", compose({ source: state.source, quantity_per_unit: 1_000_000, asset, dividend_asset: "XDP" })],
    ["create-cancel", "create_cancel", compose({ source: state.source, offer_hash: state.orderTxid })],
    ["create-burn", "create_burn", compose({ source: state.source, quantity: unit, overburn: false })],
    ["create-destroy", "create_destroy", compose({ source: state.source, asset, quantity: unit, tag: "fixture" })],
    ["create-dogepay", "create_dogepay", compose({ source: state.source, order_match_id: state.orderMatchId })],
    ["create-sweep", "create_sweep", compose({ source: state.source, destination: state.destination, flags: 3, memo: "fixture sweep" })],
    ["create-dispenser", "create_dispenser", compose({ source: state.source, asset, give_quantity: unit, escrow_quantity: unit, mainchainrate: unit, status: 0 })],
  ];
}

async function recordFixtures(
  dogeparty,
  dogecoin,
  outputDirectory = fixtureDirectory,
  onSetupComplete = () => {},
) {
  const state = await setupState(dogeparty, dogecoin);
  onSetupComplete(state);
  const cases = defineCases(state);
  await mkdir(outputDirectory, { recursive: true });
  for (let index = 0; index < cases.length; index += 1) {
    const [name, method, params] = cases[index];
    const { request, response } = await dogeparty(method, params, name);
    const fixture = { schemaVersion: 1, name, request, response };
    const path = join(outputDirectory, `${name}.json`);
    await writeFile(path, `${JSON.stringify(fixture, null, 2)}\n`);
  }
  console.log(`Wrote ${cases.length} Dogeparty fixtures to ${outputDirectory}`);
}

async function readFixtureInventory(directory) {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const expectedFiles = fixtureNames.map((name) => `${name}.json`).sort();
  if (JSON.stringify(files) !== JSON.stringify(expectedFiles)) {
    throw new Error(
      `Fixture inventory differs. Expected ${expectedFiles.join(", ")}; received ${files.join(", ")}`,
    );
  }

  const fixtures = await Promise.all(
    files.map(async (file) => JSON.parse(await readFile(join(directory, file), "utf8"))),
  );
  return fixtures;
}

function validateCreateFixtures(fixtures) {
  const createMethods = [
    "create_send",
    "create_issuance",
    "create_broadcast",
    "create_order",
    "create_dividend",
    "create_cancel",
    "create_burn",
    "create_destroy",
    "create_dogepay",
    "create_sweep",
    "create_dispenser",
  ];
  for (const method of createMethods) {
    const fixture = fixtures.find((candidate) => candidate.request?.method === method);
    if (!fixture) throw new Error(`Missing fixture for ${method}`);
    if (fixture.request.params?.extended_tx_info !== true) {
      throw new Error(`${method} does not request extended_tx_info`);
    }
    if (typeof fixture.response.result?.tx_hex !== "string") {
      throw new Error(`${method} did not return extended transaction info`);
    }
  }
}

function validateRawTransactions(fixtures) {
  const rawTransactions = fixtures.filter(
    (fixture) => fixture.request?.method === "getrawtransaction",
  );
  if (
    rawTransactions.length !== 3 ||
    new Set(rawTransactions.map((fixture) => fixture.request.params.tx_hash)).size !== 3
  ) {
    throw new Error("Expected three distinct getrawtransaction fixtures");
  }
}

function validateRequestResponses(fixtures) {
  for (const fixture of fixtures) {
    if (
      fixture.schemaVersion !== 1 ||
      fixture.name !== fixture.request?.id ||
      fixture.response?.id !== fixture.request.id ||
      fixture.response?.error ||
      !("result" in fixture.response)
    ) {
      throw new Error(`Invalid request/response fixture ${fixture.name ?? "unnamed"}`);
    }
  }
}

async function validateFixtures(directory) {
  const fixtures = await readFixtureInventory(directory);
  validateCreateFixtures(fixtures);
  validateRawTransactions(fixtures);
  validateRequestResponses(fixtures);
  const methods = fixtures.map((fixture) => fixture.request?.method);
  if (methods.includes("sendrawtransaction")) {
    throw new Error("Broadcast RPC calls must never be fixture cases");
  }
  return fixtures;
}

function configuredEndpoints(options) {
  return options.endpoints.length
    ? options.endpoints
    : dogepartyRpcUrls()
        .split(",")
        .map((endpoint) => endpoint.trim())
        .filter(Boolean);
}

function configuredDogecoinEndpoint(options) {
  return options.dogecoinEndpoint ?? dogecoinRpcUrl();
}

function createFailureServer() {
  return createServer((request, response) => {
    response.writeHead(503, {
      connection: "close",
      "content-type": "application/json",
    });
    response.end(JSON.stringify({ error: "intentional failover check" }));
  });
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
}

function assertCheckCalls(attempts, dogecoinCalls, unavailableEndpoint) {
  const failedOver = attempts.some(
    (attempt) => attempt.endpoint === unavailableEndpoint && attempt.outcome === "failure",
  ) && attempts.some(
    (attempt) => attempt.endpoint !== unavailableEndpoint && attempt.outcome === "success",
  );
  if (!failedOver) throw new Error("Live check did not exercise ordered endpoint failover");
  if (dogecoinCalls.some(({ method, phase }) => phase === "fixtures" && method === "sendrawtransaction")) {
    throw new Error("A recorded compose action was broadcast");
  }
  if (attempts.some(({ method }) => method === "sendrawtransaction")) {
    throw new Error("The recorder sent a transaction through Dogeparty RPC");
  }
}

function assertLiveState(liveFixtures) {
  const byName = new Map(liveFixtures.map((fixture) => [fixture.name, fixture]));
  const assets = byName.get("get-asset-info")?.response.result ?? [];
  const dispensers = byName.get("get-dispensers")?.response.result ?? [];
  const orders = byName.get("get-orders")?.response.result ?? [];
  if (!assets.some((entry) => entry.asset === asset)) {
    throw new Error(`Live setup did not issue ${asset}`);
  }
  if (!dispensers.some((entry) => entry.asset === asset && entry.status === 0)) {
    throw new Error(`Live setup did not leave an open ${asset} dispenser`);
  }
  if (!orders.some((entry) => entry.give_asset === "XDP"
      && entry.get_asset === asset && entry.status === "open")) {
    throw new Error(`Live setup did not leave an open XDP/${asset} order`);
  }
}

async function runCheck(options) {
  const checkedInFixtures = await validateFixtures(fixtureDirectory);
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "partywallet-dogeparty-check-"));
  const failureServer = createFailureServer();
  await listen(failureServer);
  const failureAddress = failureServer.address();
  const unavailableEndpoint = `http://127.0.0.1:${failureAddress.port}/rpc/`;
  const attempts = [];
  const dogecoinCalls = [];
  let phase = "setup";

  try {
    await recordFixtures(
      createDogepartyClient(
        [unavailableEndpoint, ...configuredEndpoints(options)],
        (attempt) => attempts.push(attempt),
      ),
      createDogecoinClient(configuredDogecoinEndpoint(options), (method) => {
        dogecoinCalls.push({ method, phase });
      }),
      temporaryDirectory,
      () => {
        phase = "fixtures";
      },
    );
    const liveFixtures = await validateFixtures(temporaryDirectory);
    assertCheckCalls(attempts, dogecoinCalls, unavailableEndpoint);
    assertLiveState(liveFixtures);
    console.log(
      `Dogeparty fixture check passed (${checkedInFixtures.length} checked-in and ${liveFixtures.length} live request/response pairs, failover and no-broadcast verified).`,
    );
  } finally {
    await new Promise((resolve, reject) => {
      failureServer.close((error) => (error ? reject(error) : resolve()));
    });
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

const options = parseArguments(process.argv.slice(2));
if (options.check) {
  if (options.outputDirectory) {
    throw new Error("--out cannot be combined with --check");
  }
  await runCheck(options);
} else {
  await recordFixtures(
    createDogepartyClient(configuredEndpoints(options)),
    createDogecoinClient(configuredDogecoinEndpoint(options)),
    options.outputDirectory,
  );
}
