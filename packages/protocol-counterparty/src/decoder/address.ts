import { base58Check, concatBytes } from "./binary.ts";
import type { CounterpartyNetwork } from "./types.ts";

const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const NETWORKS: Record<CounterpartyNetwork, { pubKeyHash: number; scriptHash: number; bech32: string }> = {
  mainnet: { pubKeyHash: 0x00, scriptHash: 0x05, bech32: "bc" },
  testnet4: { pubKeyHash: 0x6f, scriptHash: 0xc4, bech32: "tb" },
  regtest: { pubKeyHash: 0x6f, scriptHash: 0xc4, bech32: "bcrt" },
};

function polymod(values: number[]): number {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let checksum = 1;
  for (const value of values) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) checksum ^= generators[i];
  }
  return checksum >>> 0;
}

function hrpExpand(hrp: string): number[] {
  return [...hrp].map((char) => char.charCodeAt(0) >> 5).concat(0, [...hrp].map((char) => char.charCodeAt(0) & 31));
}

function convertBits(data: Uint8Array, from: number, to: number): number[] {
  let accumulator = 0;
  let bits = 0;
  const result: number[] = [];
  const mask = (1 << to) - 1;
  for (const value of data) {
    accumulator = (accumulator << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      result.push((accumulator >>> bits) & mask);
    }
  }
  if (bits > 0) result.push((accumulator << (to - bits)) & mask);
  return result;
}

function segwitAddress(version: number, program: Uint8Array, hrp: string): string {
  if (version < 0 || version > 16 || program.length < 2 || program.length > 40) throw new Error("invalid witness program");
  const values = [version, ...convertBits(program, 8, 5)];
  const constant = version === 0 ? 1 : 0x2bc830a3;
  const mod = polymod([...hrpExpand(hrp), ...values, 0, 0, 0, 0, 0, 0]) ^ constant;
  const checksum = Array.from({ length: 6 }, (unused, index) => {
    void unused;
    return (mod >>> (5 * (5 - index))) & 31;
  });
  return `${hrp}1${[...values, ...checksum].map((value) => BECH32[value]).join("")}`;
}

export function unpackAddress(data: Uint8Array, network: CounterpartyNetwork = "mainnet"): string {
  if (data.length === 0) throw new Error("empty address");
  const parameters = NETWORKS[network];
  if (data[0] === 3 && data.length >= 4) return segwitAddress(data[1], data.slice(2), parameters.bech32);
  if (data[0] === 1 && data.length === 21) return base58Check(concatBytes(Uint8Array.of(parameters.pubKeyHash), data.slice(1)));
  if (data[0] === 2 && data.length === 21) return base58Check(concatBytes(Uint8Array.of(parameters.scriptHash), data.slice(1)));
  if (data[0] >= 0x80 && data[0] <= 0x8f) return segwitAddress(data[0] - 0x80, data.slice(1), parameters.bech32);
  if (data.length === 21) return base58Check(data);
  throw new Error("unsupported packed address");
}

export function scriptAddress(script: Uint8Array, network: CounterpartyNetwork = "mainnet"): string | null {
  const parameters = NETWORKS[network];
  if (script.length === 25 && script[0] === 0x76 && script[1] === 0xa9 && script[2] === 0x14 && script[23] === 0x88 && script[24] === 0xac) {
    return base58Check(concatBytes(Uint8Array.of(parameters.pubKeyHash), script.slice(3, 23)));
  }
  if (script.length === 23 && script[0] === 0xa9 && script[1] === 0x14 && script[22] === 0x87) {
    return base58Check(concatBytes(Uint8Array.of(parameters.scriptHash), script.slice(2, 22)));
  }
  if ((script[0] === 0 || script[0] >= 0x51 && script[0] <= 0x60) && script.length >= 4 && script[1] === script.length - 2) {
    return segwitAddress(script[0] === 0 ? 0 : script[0] - 0x50, script.slice(2), parameters.bech32);
  }
  return null;
}
