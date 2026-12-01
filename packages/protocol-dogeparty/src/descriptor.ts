import type { ProtocolNetwork } from "@partywallet/protocol-api";

export const DOGEPARTY_PROTOCOL_ID = "dogeparty";

export const PREFIX_SWITCH_HEIGHT = 3_829_071;

export const DOGEPARTY_PREFIX_SWITCH = {
  blockHeight: PREFIX_SWITCH_HEIGHT,
  before: {
    prefix: "CNTRPRTY",
    txid: "8946f8049ee495476c9af936f289f01ef5c6f53087d7eb77eba162be1e6e63c5",
  },
  from: {
    prefix: "DOGEPRTY",
    txid: "be8c2d719d254a439415f0420e4fda6774071368ccfe51d089b628df00d6cb09",
  },
} as const;

const MAINNET_SERVERS = [
  "https://public.tokenscan.io:4006",
  "https://api.dogeparty.net:4006",
] as const;

const TESTNET_SERVERS = ["https://public.tokenscan.io:14006"] as const;

const CAPABILITIES = {
  send: true,
  mpma: true,
  issuance: true,
  subassets: true,
  reset: true,
  lock: true,
  broadcast: true,
  dividend: true,
  dex: true,
  btcpay: true,
  burn: true,
  destroy: true,
  sweep: true,
  dispenser: true,
  dispense: true,
  oracleDispensers: true,
  bet: true,
  fairminter: false,
  fairmint: false,
  utxoAttach: false,
  ammPools: false,
  taprootEncoding: false,
  segwitAddresses: false,
  taprootAddresses: false,
} as const;

export const dogepartyDescriptor = {
  id: DOGEPARTY_PROTOCOL_ID,
  name: "Dogeparty",
  nativeAsset: "DOGE",
  protocolAsset: "XDP",
  chainParams: {
    mainnet: {
      pubKeyHash: 0x1e,
      scriptHash: 0x16,
      wif: 0x9e,
      unit: 100_000_000n,
    },
    testnet: {
      pubKeyHash: 0x71,
      scriptHash: 0xc4,
      wif: 0xf1,
      unit: 100_000_000n,
    },
  },
  addressTypes: ["p2pkh"],
  derivationPaths: {
    standard: {
      p2pkh: "m/44'/3'/0'/0/i",
    },
  },
  defaultServers: {
    mainnet: MAINNET_SERVERS,
    testnet: TESTNET_SERVERS,
  },
  serverPolicy: {
    strategy: "ordered-failover",
    retryOn: ["network-error", "http-5xx"],
  },
  explorer: {
    mainnet: "https://dogeparty.tokenscan.io",
    testnet: "https://dogeparty-testnet.tokenscan.io",
  },
  networks: {
    mainnet: {
      chainParams: {
        network: "mainnet",
        pubKeyHash: 0x1e,
        scriptHash: 0x16,
        wif: 0x9e,
        unit: 100_000_000n,
      },
      defaultServers: MAINNET_SERVERS,
      explorer: "https://dogeparty.tokenscan.io",
    },
    testnet: {
      chainParams: {
        network: "testnet",
        pubKeyHash: 0x71,
        scriptHash: 0xc4,
        wif: 0xf1,
        unit: 100_000_000n,
      },
      defaultServers: TESTNET_SERVERS,
      explorer: "https://dogeparty-testnet.tokenscan.io",
    },
  } as const satisfies Readonly<Record<string, ProtocolNetwork>>,
  endpointAvailability: {
    testnet: [
      {
        url: TESTNET_SERVERS[0],
        status: "unreachable",
        observedAt: "2026-09-23",
      },
      {
        url: "https://dogeparty-testnet.tokenscan.io",
        status: "unreachable",
        observedAt: "2026-09-23",
      },
    ],
  },
  nativeBalanceSources: [
    {
      id: "blockcypher",
      baseUrl: "https://api.blockcypher.com/v1/doge/main",
    },
    {
      id: "dogechain",
      baseUrl: "https://dogechain.info/api/v1",
    },
    {
      id: "dogeparty-addrindexrs",
      baseUrl: "https://api1.dogeparty.net:8096",
    },
  ],
  donation: {
    address: "DDonateSk9p1NNwH4dur1Kev3YvSv349hQ",
    defaultAmount: 1_000n,
    trigger: 2_500_000_000n,
  },
  feeMinimum: 1_000_000n,
  dust: {
    regular: 1_000_000n,
    multisig: 1_000_000n,
    unit: "koinu",
  },
  encodings: ["opreturn", "multisig"],
  capabilities: CAPABILITIES,
  labels: {
    btcpay: "DOGEPay",
  },
} as const;
