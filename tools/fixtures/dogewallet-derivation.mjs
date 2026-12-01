import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const oldRepository = join(homedir(), "Sites", "dogewallet-desktop");
const oldLibraryDirectory = join(oldRepository, "js");
const libraryFiles = [
  "bitcore-lib.min.js",
  "bitcore-message.min.js",
  "mnemonic.js",
  "bip39.min.js",
  "bitcoinjs-lib.min.js",
  "util.dogecore.js",
  "util.dogecoinjslib.js",
];
const fixturePath = fileURLToPath(
  new URL("../../test/fixtures/dogewallet-derivation.json", import.meta.url),
);
const wallets = [
  ["counterwallet", "000102030405060708090a0b0c0d0e0f"],
  ["counterwallet", "101112131415161718191a1b1c1d1e1f"],
  ["counterwallet", "202122232425262728292a2b2c2d2e2f"],
  ["counterwallet", "303132333435363738393a3b3c3d3e3f"],
  ["counterwallet", "404142434445464748494a4b4c4d4e4f"],
  ["bip39", "808182838485868788898a8b8c8d8e8f"],
  ["bip39", "909192939495969798999a9b9c9d9e9f"],
  ["bip39", "a0a1a2a3a4a5a6a7a8a9aaabacadaeaf"],
  ["bip39", "b0b1b2b3b4b5b6b7b8b9babbbcbdbebf"],
  ["bip39", "c0c1c2c3c4c5c6c7c8c9cacbcccdcecf"],
];
const networks = [
  ["mainnet", "dogemainnet"],
  ["testnet", "dogetestnet"],
];

async function loadOldLibraries() {
  const context = vm.createContext({
    console,
    $: { trim: (value) => value.trim() },
  });
  context.window = context;
  context.self = context;
  context.global = context;

  for (const file of libraryFiles) {
    const path = join(oldLibraryDirectory, file);
    const source = await readFile(path, "utf8");
    new vm.Script(source, { filename: path }).runInContext(context);
  }

  const bitcore = context.require("bitcore-lib");
  if (!bitcore.Networks.dogemainnet || !bitcore.Networks.dogetestnet) {
    throw new Error("DogeWallet network parameters were not loaded");
  }
  if (!context.bitcoinjs.networks.dogemainnet) {
    throw new Error("DogeWallet bitcoinjs network parameters were not loaded");
  }

  return {
    bitcore,
    bip39: context.bip39,
    Mnemonic: context.Mnemonic,
  };
}

function getWalletWords(format, entropy, old) {
  if (format === "counterwallet") {
    const words = old.Mnemonic.fromHex(entropy).toWords();
    const roundTrip = old.Mnemonic.fromWords(words).toHex();
    if (roundTrip !== entropy) {
      throw new Error(`Counterwallet mnemonic did not round-trip for ${entropy}`);
    }
    return words.join(" ");
  }

  const words = old.bip39.entropyToMnemonic(entropy);
  if (!old.bip39.validateMnemonic(words)) {
    throw new Error(`BIP39 mnemonic is invalid for ${entropy}`);
  }
  if (old.bip39.mnemonicToEntropy(words) !== entropy) {
    throw new Error(`DogeWallet BIP39 wallet mismatch for ${entropy}`);
  }
  return words;
}

function getStoredWallet(format, words, old) {
  if (format === "counterwallet") {
    return old.Mnemonic.fromWords(words.split(" ")).toHex();
  }
  return old.bip39.mnemonicToEntropy(words);
}

function deriveWallet(format, entropy, position, old) {
  const words = getWalletWords(format, entropy, old);
  const storedWallet = getStoredWallet(format, words, old);
  if (storedWallet !== entropy) {
    throw new Error(`DogeWallet stored wallet mismatch for ${entropy}`);
  }

  const addresses = networks.flatMap(([network, oldNetworkName]) => {
    const oldNetwork = old.bitcore.Networks[oldNetworkName];
    const master = old.bitcore.HDPrivateKey.fromSeed(storedWallet, oldNetwork);
    return [...Array(10).keys()].map((index) => {
      const derived = master.derive(`m/0'/0/${index}`);
      return {
        network,
        index,
        address: old.bitcore.Address(derived.publicKey, oldNetwork).toString(),
        wif: derived.privateKey.toWIF(),
      };
    });
  });

  return {
    id: `${format}-${position}`,
    format,
    words,
    entropy,
    addresses,
  };
}

async function renderFixture() {
  const old = await loadOldLibraries();
  const formatCounts = { counterwallet: 0, bip39: 0 };
  const derivedWallets = wallets.map(([format, entropy]) => {
    formatCounts[format] += 1;
    return deriveWallet(format, entropy, formatCounts[format], old);
  });
  const fixture = {
    schemaVersion: 1,
    derivationPath: "m/0'/0/{index}",
    addressesPerWallet: 20,
    wallets: derivedWallets,
  };
  return `${JSON.stringify(fixture, null, 2)}\n`;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--check") || args.length > 1) {
    throw new Error(
      "Usage: node tools/fixtures/dogewallet-derivation.mjs [--check]",
    );
  }

  const rendered = await renderFixture();
  if (args[0] === "--check") {
    const existing = await readFile(fixturePath, "utf8");
    if (existing !== rendered) {
      throw new Error(
        "DogeWallet derivation fixture is stale. Regenerate it without --check.",
      );
    }
    console.log("DogeWallet derivation fixture is current.");
    return;
  }

  await writeFile(fixturePath, rendered);
  console.log(`Wrote ${fixturePath}`);
}

await main();
