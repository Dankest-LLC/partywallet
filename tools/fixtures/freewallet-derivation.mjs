import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const oldRepository = join(homedir(), "Sites", "freewallet-desktop");
const oldLibraryDirectory = join(oldRepository, "js");
const libraryFiles = [
  "bitcore-lib.min.js",
  "bitcore-message.min.js",
  "mnemonic.js",
  "bip39.min.js",
  "bitcoinjs-lib.min.js",
  "util.bitcore.js",
];
const fixturePath = fileURLToPath(
  new URL("../../test/fixtures/freewallet-derivation.json", import.meta.url),
);
const message = "PartyWallet FreeWallet derivation fixture";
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
const freewalletBip39WalletDigests = new Map([
  [
    "808182838485868788898a8b8c8d8e8f",
    "d895e1d4922b9acf806897c02af641db6bfd94b69c891e29c33d2c4d7a3df2f0",
  ],
  [
    "909192939495969798999a9b9c9d9e9f",
    "1e872799edd32e8c166575b61b63179c9b5e89a0d52a7ca1f36d7722dd5b4a2f",
  ],
  [
    "a0a1a2a3a4a5a6a7a8a9aaabacadaeaf",
    "f748c59faa385f77da16e9bf03ca8acb76d4409bbcf9b062d22899a9c3da8196",
  ],
  [
    "b0b1b2b3b4b5b6b7b8b9babbbcbdbebf",
    "3896de52c6ec2c8d326f03980caf97f1cc267688d78bbb57b507d0f7113fd821",
  ],
  [
    "c0c1c2c3c4c5c6c7c8c9cacbcccdcecf",
    "0455d4a56969f99e485767dd023c90a0f8866c4a4669365f620dd7c55f13b246",
  ],
]);

async function loadOldLibraries() {
  let randomCounter = 1;
  const context = vm.createContext({
    console,
    $: { trim: (value) => value.trim() },
    crypto: {
      getRandomValues: (values) => {
        for (let index = 0; index < values.length; index += 1) {
          values[index] = (randomCounter * 37 + index * 17) & 0xff;
        }
        randomCounter += 1;
        return values;
      },
    },
  });
  context.window = context;
  context.self = context;
  context.global = context;

  for (const file of libraryFiles) {
    const path = join(oldLibraryDirectory, file);
    const source = await readFile(path, "utf8");
    new vm.Script(source, { filename: path }).runInContext(context);
  }

  return {
    bitcore: context.require("bitcore-lib"),
    bitcoinjs: context.bitcoinjs,
    bip39: context.bip39,
    CWPrivateKey: context.CWPrivateKey,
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
    throw new Error(`BIP39 mnemonic did not round-trip for ${entropy}`);
  }
  return words;
}

function getFreewalletStoredWallet(format, words, entropy, old) {
  if (format === "counterwallet") {
    return old.Mnemonic.fromWords(words.split(" ")).toHex();
  }

  const storedWallet = old.bip39.mnemonicToEntropy(words);
  if (storedWallet !== entropy) {
    throw new Error(`FreeWallet BIP39 wallet mismatch for ${entropy}`);
  }
  return storedWallet;
}

function deriveAddresses(master, old) {
  const p2pkh = [];
  const bech32 = [];
  for (let index = 0; index < 20; index += 1) {
    const derived = master.derive(`m/0'/0/${index}`);
    const oldKey = new old.CWPrivateKey(derived.privateKey);
    const wif = oldKey.getWIF();
    p2pkh.push({ index, address: oldKey.getAddress(), wif });
    bech32.push({
      index,
      address: old.bitcoinjs.payments.p2wpkh({
        pubkey: derived.publicKey.toBuffer(),
        network: old.bitcoinjs.networks.bitcoin,
      }).address,
      wif,
    });
  }
  return { p2pkh, bech32 };
}

function deriveMessageSignature(master, old, expectedAddress, position) {
  const signature = new old.CWPrivateKey(
    master.derive("m/0'/0/0").privateKey,
  ).signMessage(message);
  const compactSignature = old.bitcore.deps.Buffer(signature, "base64");
  if (compactSignature.length !== 65 || compactSignature[0] < 31 || compactSignature[0] > 34) {
    throw new Error(`Legacy message signature has an invalid P2PKH header for wallet ${position}`);
  }
  const parsedSignature = old.bitcore.crypto.Signature.fromCompact(compactSignature);
  const messageHash = old.bitcore.deps.Buffer(
    old.bitcore.Message(message).magicHash().toString("hex"),
    "hex",
  );
  const verifier = new old.bitcore.crypto.ECDSA({ hashbuf: messageHash, sig: parsedSignature });
  const publicKey = verifier.toPublicKey();
  const recoveredAddress = old.bitcore.Address.fromPublicKey(
    publicKey,
    old.bitcore.Networks.livenet,
  ).toString();
  if (recoveredAddress !== expectedAddress
      || !old.bitcore.crypto.ECDSA.verify(messageHash, parsedSignature, publicKey)) {
    throw new Error(`Legacy message signature is invalid for wallet ${position}`);
  }
  return signature;
}

function deriveWallet(format, entropy, position, old) {
  const words = getWalletWords(format, entropy, old);
  const storedWallet = getFreewalletStoredWallet(format, words, entropy, old);
  const master = old.bitcore.HDPrivateKey.fromSeed(
    storedWallet,
    old.bitcore.Networks.livenet,
  );
  const { p2pkh, bech32 } = deriveAddresses(master, old);
  const signature = deriveMessageSignature(master, old, p2pkh[0].address, position);

  return {
    id: `${format}-${position}`,
    format,
    words,
    entropy,
    p2pkh,
    bech32,
    messageSignature: {
      format: "bip137",
      address: p2pkh[0].address,
      message,
      signature,
    },
  };
}

function assertFreewalletBip39Vectors(derivedWallets) {
  const bip39Wallets = derivedWallets.filter(({ format }) => format === "bip39");
  if (bip39Wallets.length !== freewalletBip39WalletDigests.size) {
    throw new Error("FreeWallet BIP39 vector count does not match fixed vectors");
  }

  for (const wallet of bip39Wallets) {
    const expected = freewalletBip39WalletDigests.get(wallet.entropy);
    const actual = createHash("sha256")
      .update(JSON.stringify(wallet))
      .digest("hex");
    if (actual !== expected) {
      throw new Error(`FreeWallet BIP39 vector mismatch for ${wallet.entropy}`);
    }
  }
}

async function renderFixture() {
  const old = await loadOldLibraries();
  const formatCounts = { counterwallet: 0, bip39: 0 };
  const derivedWallets = wallets.map(([format, entropy]) => {
    formatCounts[format] += 1;
    return deriveWallet(format, entropy, formatCounts[format], old);
  });
  assertFreewalletBip39Vectors(derivedWallets);
  const fixture = {
    schemaVersion: 1,
    network: "mainnet",
    derivationPath: "m/0'/0/{index}",
    wallets: derivedWallets,
  };
  return `${JSON.stringify(fixture, null, 2)}\n`;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--check") || args.length > 1) {
    throw new Error("Usage: node tools/fixtures/freewallet-derivation.mjs [--check]");
  }

  const rendered = await renderFixture();
  if (args[0] === "--check") {
    const existing = await readFile(fixturePath, "utf8");
    if (existing !== rendered) {
      throw new Error(
        "FreeWallet derivation fixture is stale. Regenerate it without --check.",
      );
    }
    console.log("FreeWallet derivation fixture is current.");
    return;
  }

  await writeFile(fixturePath, rendered);
  console.log(`Wrote ${fixturePath}`);
}

await main();
