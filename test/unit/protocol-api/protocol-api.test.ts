import { describe, expect, it } from 'vitest';
import {
    COMPOSE_ACTIONS,
    Capability,
    CapabilityError,
} from '../../../packages/protocol-api/src/index.ts';
import {
    composeClient,
    decoder,
    protocolDescriptor,
    queryClient,
} from './contract-fixtures.ts';

describe('protocol API', () => {
    it('exports the complete compose action union', () => {
        expect(COMPOSE_ACTIONS).toEqual([
            'attach', 'bet', 'broadcast', 'btcpay', 'burn', 'cancel',
            'destroy', 'detach', 'dispense', 'dispenser', 'dividend',
            'dogepay', 'fairmint', 'fairminter', 'issuance', 'movetoutxo',
            'mpma', 'order', 'pooldeposit', 'poolwithdraw', 'rps',
            'rpsresolve', 'send', 'sweep',
        ]);
        expect(new Set(COMPOSE_ACTIONS).size).toBe(COMPOSE_ACTIONS.length);
        expect(Object.isFrozen(COMPOSE_ACTIONS)).toBe(true);
    });

    it('exports every capability as its wire value', () => {
        expect(Object.values(Capability)).toEqual([
            'send', 'mpma', 'issuance', 'subassets', 'reset', 'lock',
            'broadcast', 'dividend', 'dex', 'btcpay', 'burn', 'destroy',
            'sweep', 'dispenser', 'dispense', 'oracleDispensers', 'bet',
            'fairminter', 'fairmint', 'utxoAttach', 'ammPools',
            'taprootEncoding', 'segwitAddresses', 'taprootAddresses',
        ]);
    });

    it('reports unsupported capabilities with structured context', () => {
        const error = new CapabilityError(Capability.fairmint, 'dogeparty');

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('CapabilityError');
        expect(error.capability).toBe(Capability.fairmint);
        expect(error.protocolId).toBe('dogeparty');
        expect(error.message).toContain('dogeparty');
        expect(error.message).toContain('fairmint');
    });

    it('provides every field in the protocol descriptor contract', () => {
        expect(protocolDescriptor).toMatchObject({
            id: 'fixture',
            name: 'Fixture Protocol',
            nativeAsset: 'NATIVE',
            protocolAsset: 'TOKEN',
            donationAddress: 'fixture-donation-address',
            donationTrigger: 100,
        });
        expect(protocolDescriptor.chainParams.mainnet?.network).toBe('mainnet');
        expect(protocolDescriptor.addressTypes).toEqual(['P2PKH', 'P2WPKH']);
        expect(protocolDescriptor.defaultServers).toHaveLength(2);
        expect(protocolDescriptor.explorer).toEqual(expect.objectContaining({
            url: 'https://explorer.example.test',
        }));
        expect(Object.keys(protocolDescriptor.capabilities)).toHaveLength(
            Object.values(Capability).length,
        );
    });

    it('provides one compose method per runtime action with the result contract', async () => {
        const params = { source: 'fixture-address' };

        for (const action of COMPOSE_ACTIONS) {
            await expect(composeClient[action](params)).resolves.toEqual({
                rawtransaction: '00',
                psbt: 'cHNidP8=',
                params,
                decoded: 'decoded transaction',
            });
        }
    });

    it('provides all query client operations', async () => {
        const params = { address: 'fixture-address' };
        const calls = [
            queryClient.getBalances(params),
            queryClient.getHistory(params),
            queryClient.getUtxos(params),
            queryClient.getAssetInfo(params),
            queryClient.getDispensers(params),
            queryClient.getOrders(params),
            queryClient.getNetworkInfo(),
        ];

        const results = await Promise.all(calls);
        expect(results.map((result) => (result as { query: string }).query)).toEqual([
            'balances',
            'history',
            'utxos',
            'asset info',
            'dispensers',
            'orders',
            'network info',
        ]);
    });

    it('provides the decoder contract', async () => {
        expect(await decoder.decode('00', { network: 'mainnet' })).toBe('00:mainnet');
    });
});
