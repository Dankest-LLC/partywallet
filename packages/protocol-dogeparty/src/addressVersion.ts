// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { base58Check } from "./decoder/binary.ts";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const CORE_REGTEST_P2PKH = 0x6f;
const DOGEPARTY_TESTNET_P2PKH = 0x71;

function decodeBase58Check(value: string): Uint8Array | null {
  let number = 0n;
  for (const character of value) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit < 0) return null;
    number = number * 58n + BigInt(digit);
  }
  let encoded = number.toString(16);
  if (encoded.length % 2) encoded = `0${encoded}`;
  const decoded = encoded === "00"
    ? []
    : Array.from(encoded.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  for (const character of value) {
    if (character !== "1") break;
    decoded.unshift(0);
  }
  if (decoded.length !== 25) return null;
  const payload = Uint8Array.from(decoded.slice(0, 21));
  return base58Check(payload) === value ? payload : null;
}

// PartyWallet fork seam: Expose version-neutral hash160 bytes for crossed-reply checks.
export function addressHash160(value: string): Uint8Array | null {
  const payload = decodeBase58Check(value);
  return payload?.slice(1) ?? null;
}

function replaceVersion(value: string, from: number, to: number): string {
  const payload = decodeBase58Check(value);
  if (!payload || payload[0] !== from) return value;
  return base58Check(Uint8Array.from([to, ...payload.slice(1)]));
}

export function walletToDogepartyAddress(value: string, networkKind?: string): string {
  if (networkKind === "mainnet") return value;
  return replaceVersion(value, CORE_REGTEST_P2PKH, DOGEPARTY_TESTNET_P2PKH);
}

export function dogepartyToWalletAddress(value: string, networkKind?: string): string {
  if (networkKind !== "regtest") return value;
  return replaceVersion(value, DOGEPARTY_TESTNET_P2PKH, CORE_REGTEST_P2PKH);
}
