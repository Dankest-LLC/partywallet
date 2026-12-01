#!/usr/bin/env node

import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import { dogepartyRpcCredentials } from "./config.js";

const fixtureDirectory = fileURLToPath(
  new URL("../../test/fixtures/dogeparty/", import.meta.url),
);

function shape(value) {
  if (value === null) return { type: "null" };
  if (Array.isArray(value)) {
    const variants = new Map();
    for (const item of value) {
      const itemShape = shape(item);
      variants.set(JSON.stringify(itemShape), itemShape);
    }
    return {
      type: "array",
      items: [...variants.values()].sort((left, right) =>
        JSON.stringify(left).localeCompare(JSON.stringify(right)),
      ),
    };
  }
  if (typeof value === "object") {
    return {
      type: "object",
      properties: Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, shape(value[key])]),
      ),
    };
  }
  return { type: typeof value };
}

function structuralDifferences(expected, actual, path = "$") {
  const differences = [];
  if (expected.type !== actual.type) {
    return [`${path}: expected ${expected.type}, received ${actual.type}`];
  }
  if (expected.type === "object") {
    const expectedKeys = Object.keys(expected.properties);
    const actualKeys = Object.keys(actual.properties);
    for (const key of expectedKeys.filter((candidate) => !actualKeys.includes(candidate))) {
      differences.push(`${path}.${key}: missing property`);
    }
    for (const key of actualKeys.filter((candidate) => !expectedKeys.includes(candidate))) {
      differences.push(`${path}.${key}: unexpected property`);
    }
    for (const key of expectedKeys.filter((candidate) => actualKeys.includes(candidate))) {
      differences.push(
        ...structuralDifferences(
          expected.properties[key],
          actual.properties[key],
          `${path}.${key}`,
        ),
      );
    }
  } else if (expected.type === "array") {
    const actualVariants = new Set(actual.items.map((item) => JSON.stringify(item)));
    const expectedVariants = new Set(expected.items.map((item) => JSON.stringify(item)));
    for (const variant of expectedVariants) {
      if (!actualVariants.has(variant)) differences.push(`${path}[]: missing item shape ${variant}`);
    }
    for (const variant of actualVariants) {
      if (!expectedVariants.has(variant)) differences.push(`${path}[]: unexpected item shape ${variant}`);
    }
  }
  return differences;
}

function assertComparatorCases(cases) {
  for (const testCase of cases) {
    const differences = structuralDifferences(shape(testCase.expected), shape(testCase.actual));
    if (differences.length !== testCase.differences) {
      throw new Error(
        `${testCase.name}: expected ${testCase.differences} differences, received ${differences.length}`,
      );
    }
  }
}

async function loadFixtures() {
  const files = (await readdir(fixtureDirectory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (files.length < 21) throw new Error(`Expected at least 21 fixtures, found ${files.length}`);
  return Promise.all(
    files.map(async (file) => JSON.parse(await readFile(join(fixtureDirectory, file), "utf8"))),
  );
}

function replayRequestHandler(fixturesById, state) {
  return (request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        const rpcRequest = JSON.parse(body);
        const fixture = fixturesById.get(rpcRequest.id);
        if (!fixture || JSON.stringify(rpcRequest) !== JSON.stringify(fixture.request)) {
          response.writeHead(400, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "unexpected fixture request" }));
          return;
        }
        state.requestCount += 1;
        const rpcResponse = structuredClone(fixture.response);
        if (state.mismatch && state.requestCount === state.fixtureCount + 1) {
          rpcResponse.unexpected = true;
        }
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(rpcResponse));
      } catch (error) {
        response.writeHead(500, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: error.message }));
      }
    });
  };
}

function runCli(endpoint) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), endpoint], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
}

async function close(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function runSelfTest() {
  const cases = [
    {
      name: "ignores scalar values and array length",
      expected: { result: [{ height: 1, ready: true }] },
      actual: { result: [{ height: 2, ready: false }, { height: 3, ready: true }] },
      differences: 0,
    },
    {
      name: "detects a missing property",
      expected: { result: { tx_hex: "00", fee: 1 } },
      actual: { result: { tx_hex: "11" } },
      differences: 1,
    },
    {
      name: "detects a changed type",
      expected: { result: { fee: 1 } },
      actual: { result: { fee: "1" } },
      differences: 1,
    },
    {
      name: "detects an unexpected array variant",
      expected: { result: [{ value: 1 }] },
      actual: { result: [{ value: 1 }, "bad"] },
      differences: 1,
    },
  ];
  assertComparatorCases(cases);
  const fixtures = await loadFixtures();
  const fixturesById = new Map(fixtures.map((fixture) => [fixture.request.id, fixture]));
  const state = { fixtureCount: fixtures.length, mismatch: false, requestCount: 0 };
  const server = createServer(replayRequestHandler(fixturesById, state));
  await listen(server);
  const address = server.address();
  const endpoint = `http://127.0.0.1:${address.port}/rpc/`;
  try {
    const matchingRun = await runCli(endpoint);
    if (matchingRun.code !== 0 || state.requestCount !== fixtures.length) {
      throw new Error(
        `Matching endpoint replay failed with exit ${matchingRun.code}: ${matchingRun.stderr || matchingRun.stdout}`,
      );
    }
    state.mismatch = true;
    const mismatchingRun = await runCli(endpoint);
    if (mismatchingRun.code === 0 || state.requestCount !== fixtures.length * 2) {
      throw new Error(
        `Mismatching endpoint replay exited ${mismatchingRun.code}: ${mismatchingRun.stderr || mismatchingRun.stdout}`,
      );
    }
    if (!mismatchingRun.stderr.includes("unexpected property")) {
      throw new Error("Mismatching endpoint replay did not report a structural difference");
    }
  } finally {
    await close(server);
  }

  console.log(
    `Dogeparty diff self-test passed (${cases.length} comparator cases and 2 endpoint replays).`,
  );
}

async function replay(endpoint) {
  const { username, password } = dogepartyRpcCredentials();
  const auth = `Basic ${Buffer.from(
    `${username}:${password}`,
  ).toString("base64")}`;
  const files = (await readdir(fixtureDirectory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (files.length < 21) throw new Error(`Expected at least 21 fixtures, found ${files.length}`);

  let failed = 0;
  for (const file of files) {
    const fixture = JSON.parse(await readFile(join(fixtureDirectory, file), "utf8"));
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify(fixture.request),
    });
    if (!response.ok) {
      console.error(`${fixture.name}: HTTP ${response.status}`);
      failed += 1;
      continue;
    }
    const actual = await response.json();
    const differences = structuralDifferences(shape(fixture.response), shape(actual));
    if (differences.length) {
      failed += 1;
      console.error(`${fixture.name}:`);
      for (const difference of differences) console.error(`  ${difference}`);
    } else {
      console.log(`${fixture.name}: match`);
    }
  }
  if (failed) throw new Error(`${failed} fixture responses have structural differences`);
  console.log(`All ${files.length} Dogeparty fixture responses match structurally.`);
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--self-test") {
  await runSelfTest();
} else if (args.length === 1 && !args[0].startsWith("--")) {
  await replay(args[0]);
} else {
  throw new Error(
    "Usage: node tools/fixtures/dogeparty-diff.mjs --self-test | <rewrite-rpc-url>",
  );
}
