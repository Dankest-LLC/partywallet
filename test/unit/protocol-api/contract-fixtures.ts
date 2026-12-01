import {
    Capability,
    type ComposeClient,
    type ComposeResult,
    type Decoder,
    type ProtocolDescriptor,
    type ProtocolParams,
    type QueryClient,
} from '../../../packages/protocol-api/src/index.ts';

const compose = async (params: ProtocolParams): Promise<ComposeResult<string>> => ({
    rawtransaction: '00',
    psbt: 'cHNidP8=',
    params,
    decoded: 'decoded transaction',
});

export const composeClient: ComposeClient<string> = {
    attach: compose,
    bet: compose,
    broadcast: compose,
    btcpay: compose,
    burn: compose,
    cancel: compose,
    destroy: compose,
    detach: compose,
    dispense: compose,
    dispenser: compose,
    dividend: compose,
    dogepay: compose,
    fairmint: compose,
    fairminter: compose,
    issuance: compose,
    movetoutxo: compose,
    mpma: compose,
    order: compose,
    pooldeposit: compose,
    poolwithdraw: compose,
    rps: compose,
    rpsresolve: compose,
    send: compose,
    sweep: compose,
};

export const protocolDescriptor: ProtocolDescriptor = {
    id: 'fixture',
    name: 'Fixture Protocol',
    nativeAsset: 'NATIVE',
    protocolAsset: 'TOKEN',
    chainParams: {
        mainnet: {
            network: 'mainnet',
            pubKeyHash: 0,
            scriptHash: 5,
            wif: 128,
            bech32: 'bc',
            bip32: { public: 0x0488b21e, private: 0x0488ade4 },
        },
    },
    addressTypes: ['P2PKH', 'P2WPKH'],
    defaultServers: [
        'https://api.example.test',
        { url: 'https://backup.example.test', status: 'fallback' },
    ],
    explorer: {
        url: 'https://explorer.example.test',
        addressUrl: 'https://explorer.example.test/address/{address}',
        transactionUrl: 'https://explorer.example.test/tx/{txid}',
    },
    donationAddress: 'fixture-donation-address',
    donationTrigger: 100,
    capabilities: {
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
    },
};

export const queryClient: QueryClient = {
    async getBalances(params) {
        return { query: 'balances', params };
    },
    async getHistory(params) {
        return { query: 'history', params };
    },
    async getUtxos(params) {
        return { query: 'utxos', params };
    },
    async getAssetInfo(params) {
        return { query: 'asset info', params };
    },
    async getDispensers(params) {
        return { query: 'dispensers', params };
    },
    async getOrders(params) {
        return { query: 'orders', params };
    },
    async getNetworkInfo(params = {}) {
        return { query: 'network info', params };
    },
};

export const decoder: Decoder<string> = {
    decode(rawtransaction, context) {
        return `${rawtransaction}:${String(context?.network ?? 'unknown')}`;
    },
};
