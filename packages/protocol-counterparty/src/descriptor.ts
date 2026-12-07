import {
  Capability,
  type ChainParams,
  type ProtocolDescriptor,
} from "@partywallet/protocol-api";

export const COUNTERPARTY_PROTOCOL_ID = "counterparty";

const BITCOIN_MAINNET_PARAMS = {
  network: "mainnet",
  messagePrefix: "\u0018Bitcoin Signed Message:\n",
  bech32: "bc",
  bip32: {
    public: 0x0488b21e,
    private: 0x0488ade4,
  },
  pubKeyHash: 0x00,
  scriptHash: 0x05,
  wif: 0x80,
} as const satisfies ChainParams;

const BITCOIN_TESTNET4_PARAMS = {
  network: "testnet4",
  messagePrefix: "\u0018Bitcoin Signed Message:\n",
  bech32: "tb",
  bip32: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  pubKeyHash: 0x6f,
  scriptHash: 0xc4,
  wif: 0xef,
} as const satisfies ChainParams;

const MAINNET_SERVERS = [
  "https://cp20-api.tokenscan.io:4001",
  "https://api.counterparty.io:4000",
] as const;

const TESTNET4_SERVERS = ["https://cp20-api.tokenscan.io:14001"] as const;

const MAINNET_EXPLORER = "https://cp20.tokenscan.io";
const TESTNET4_EXPLORER = "https://cp20-testnet.tokenscan.io";
const MAINNET_DONATION_ADDRESS =
  "bc1qd0nateja8l9am8tqpzjn9uazhf6dlp9qer2tra";
const TESTNET4_DONATION_ADDRESS = "mvThcDEbeqog2aJ7JNj1FefUPaNdYYGqHt";
const DONATION_TRIGGER = 25_000;

export const counterpartyEncodingSupport = {
  software: {
    opreturn: "unmeasured",
    multisig: "unmeasured",
    taproot: "supported",
  },
  trezor: {
    opreturn: "supported",
    multisig: "unsupported",
    taproot: "supported",
  },
  ledger: {
    opreturn: "supported",
    multisig: "unsupported",
    taproot: "supported",
  },
} as const;

const capabilities = {
  [Capability.send]: true,
  [Capability.mpma]: true,
  [Capability.issuance]: true,
  [Capability.subassets]: true,
  [Capability.reset]: true,
  [Capability.lock]: true,
  [Capability.broadcast]: true,
  [Capability.dividend]: true,
  [Capability.dex]: true,
  [Capability.btcpay]: true,
  [Capability.burn]: true,
  [Capability.destroy]: true,
  [Capability.sweep]: true,
  [Capability.dispenser]: true,
  [Capability.dispense]: true,
  [Capability.oracleDispensers]: true,
  [Capability.bet]: true,
  [Capability.fairminter]: true,
  [Capability.fairmint]: true,
  [Capability.utxoAttach]: true,
  [Capability.ammPools]: true,
  [Capability.taprootEncoding]: true,
  [Capability.segwitAddresses]: true,
  [Capability.taprootAddresses]: true,
} as const;

const networks = {
  mainnet: {
    chainParams: BITCOIN_MAINNET_PARAMS,
    defaultServers: MAINNET_SERVERS,
    explorer: MAINNET_EXPLORER,
    donation: {
      address: MAINNET_DONATION_ADDRESS,
      trigger: DONATION_TRIGGER,
    },
  },
  testnet4: {
    chainParams: BITCOIN_TESTNET4_PARAMS,
    defaultServers: TESTNET4_SERVERS,
    explorer: TESTNET4_EXPLORER,
    donation: {
      address: TESTNET4_DONATION_ADDRESS,
      trigger: DONATION_TRIGGER,
    },
  },
} as const;

type CounterpartyDescriptor = ProtocolDescriptor & {
  readonly networks: typeof networks;
  readonly encodingSupport: typeof counterpartyEncodingSupport;
  readonly orderExpiration: {
    readonly defaultBlocks: number;
    readonly maxBlocks: number;
    readonly blockSeconds: number;
  };
};

export const counterpartyDescriptor = {
  id: COUNTERPARTY_PROTOCOL_ID,
  name: "Counterparty",
  nativeAsset: "BTC",
  protocolAsset: "XCP",
  chainParams: {
    mainnet: BITCOIN_MAINNET_PARAMS,
    testnet4: BITCOIN_TESTNET4_PARAMS,
  },
  addressTypes: ["P2PKH", "P2WPKH", "P2TR"],
  defaultServers: MAINNET_SERVERS,
  explorer: MAINNET_EXPLORER,
  donationAddress: MAINNET_DONATION_ADDRESS,
  donationTrigger: DONATION_TRIGGER,
  orderExpiration: {
    defaultBlocks: 8_064,
    maxBlocks: 65_535,
    blockSeconds: 600,
  },
  capabilities,
  networks,
  encodingSupport: counterpartyEncodingSupport,
} as const satisfies CounterpartyDescriptor;
