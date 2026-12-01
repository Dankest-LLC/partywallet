export const COMPOSE_ACTIONS = Object.freeze([
    'attach',
    'bet',
    'broadcast',
    'btcpay',
    'burn',
    'cancel',
    'destroy',
    'detach',
    'dispense',
    'dispenser',
    'dividend',
    'dogepay',
    'fairmint',
    'fairminter',
    'issuance',
    'movetoutxo',
    'mpma',
    'order',
    'pooldeposit',
    'poolwithdraw',
    'rps',
    'rpsresolve',
    'send',
    'sweep',
] as const);

export type ComposeAction = (typeof COMPOSE_ACTIONS)[number];

export const PARTY_URI_SCHEMES = Object.freeze(['counterparty', 'dogeparty', 'partywallet'] as const);

export type PartyUriScheme = (typeof PARTY_URI_SCHEMES)[number];

export const Capability = {
    send: 'send',
    mpma: 'mpma',
    issuance: 'issuance',
    subassets: 'subassets',
    reset: 'reset',
    lock: 'lock',
    broadcast: 'broadcast',
    dividend: 'dividend',
    dex: 'dex',
    btcpay: 'btcpay',
    burn: 'burn',
    destroy: 'destroy',
    sweep: 'sweep',
    dispenser: 'dispenser',
    dispense: 'dispense',
    oracleDispensers: 'oracleDispensers',
    bet: 'bet',
    fairminter: 'fairminter',
    fairmint: 'fairmint',
    utxoAttach: 'utxoAttach',
    ammPools: 'ammPools',
    taprootEncoding: 'taprootEncoding',
    segwitAddresses: 'segwitAddresses',
    taprootAddresses: 'taprootAddresses',
} as const;

export type Capability = (typeof Capability)[keyof typeof Capability];

export type CapabilityFlags = Readonly<Record<Capability, boolean>>;
export type ProtocolParams = Readonly<Record<string, unknown>>;

export interface ComposeResult<Decoded = unknown> {
    rawtransaction: string;
    psbt?: string;
    params: ProtocolParams;
    decoded: Decoded;
}

export type ComposeMethod<Decoded = unknown> = (
    params: ProtocolParams,
) => Promise<ComposeResult<Decoded>>;

export type ComposeClient<Decoded = unknown> = Readonly<{
    [Action in ComposeAction]: ComposeMethod<Decoded>;
}>;

export interface ChainParams {
    readonly network: string;
    readonly pubKeyHash: number;
    readonly scriptHash: number;
    readonly wif: number;
    readonly bech32?: string;
    readonly bip32?: Readonly<{ public: number; private: number }>;
    readonly [key: string]: unknown;
}

export interface ProtocolServer {
    readonly url: string;
    readonly status?: string;
}

export interface ExplorerDescriptor {
    readonly url: string;
    readonly addressUrl?: string;
    readonly transactionUrl?: string;
}

export interface ProtocolNetwork {
    readonly chainParams: ChainParams;
    readonly defaultServers: readonly (string | ProtocolServer)[];
    readonly explorer: string | ExplorerDescriptor;
}

export interface ProtocolDescriptor {
    readonly id: string;
    readonly name: string;
    readonly nativeAsset: string;
    readonly protocolAsset: string;
    readonly chainParams: Readonly<Record<string, ChainParams>>;
    readonly addressTypes: readonly string[];
    readonly defaultServers: readonly (string | ProtocolServer)[];
    readonly explorer: string | ExplorerDescriptor;
    readonly donationAddress: string;
    readonly donationTrigger: number;
    readonly capabilities: CapabilityFlags;
    readonly networks?: Readonly<Record<string, ProtocolNetwork>>;
}

export interface QueryClient {
    getBalances(params: ProtocolParams): Promise<unknown>;
    getHistory(params: ProtocolParams): Promise<unknown>;
    getUtxos(params: ProtocolParams): Promise<unknown>;
    getAssetInfo(params: ProtocolParams): Promise<unknown>;
    getDispensers(params: ProtocolParams): Promise<unknown>;
    getOrders(params: ProtocolParams): Promise<unknown>;
    getNetworkInfo(params?: ProtocolParams): Promise<unknown>;
}

export interface Decoder<Decoded = unknown> {
    decode(rawtransaction: string, context?: ProtocolParams): Decoded | Promise<Decoded>;
}

export class CapabilityError extends Error {
    readonly capability: Capability;
    readonly protocolId: string;

    constructor(capability: Capability, protocolId: string) {
        super(`Protocol ${protocolId} does not support capability ${capability}`);
        this.name = 'CapabilityError';
        this.capability = capability;
        this.protocolId = protocolId;
    }
}
