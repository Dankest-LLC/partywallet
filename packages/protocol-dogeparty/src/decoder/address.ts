import { base58Check, concatBytes } from "./binary.ts";
import type { DogepartyNetwork } from "./types.ts";

const NETWORKS: Record<DogepartyNetwork, { pubKeyHash: number; scriptHash: number }> = {
  mainnet: { pubKeyHash: 0x1e, scriptHash: 0x16 },
  testnet: { pubKeyHash: 0x71, scriptHash: 0xc4 },
  regtest: { pubKeyHash: 0x6f, scriptHash: 0xc4 },
};

export function unpackAddress(data: Uint8Array): string {
  if (data.length !== 21) throw new Error("unsupported packed address");
  return base58Check(data);
}

export function scriptAddress(script: Uint8Array, network: DogepartyNetwork = "mainnet"): string | null {
  const parameters = NETWORKS[network];
  if (script.length === 25 && script[0] === 0x76 && script[1] === 0xa9 && script[2] === 0x14 && script[23] === 0x88 && script[24] === 0xac) {
    return base58Check(concatBytes(Uint8Array.of(parameters.pubKeyHash), script.slice(3, 23)));
  }
  if (script.length === 23 && script[0] === 0xa9 && script[1] === 0x14 && script[22] === 0x87) {
    return base58Check(concatBytes(Uint8Array.of(parameters.scriptHash), script.slice(2, 22)));
  }
  return null;
}
