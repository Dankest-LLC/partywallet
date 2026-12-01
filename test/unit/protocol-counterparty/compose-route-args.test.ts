import { describe, expect, it, vi } from "vitest";

import { CounterpartyComposeClient } from "../../../packages/protocol-counterparty/src/compose";
import {
  COUNTERPARTY_COMPOSE_ARGS,
  COUNTERPARTY_SHARED_COMPOSE_ARGS,
} from "../../../packages/protocol-counterparty/src/composeArgs";

const PUBLIC_KEY =
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

type RouteArgs = Record<string, boolean>;

const ADDRESS: RouteArgs = { address: true };

const ROUTE_ARGS: Record<string, RouteArgs> = {
  broadcast: {
    ...ADDRESS,
    timestamp: false,
    value: false,
    fee_fraction: false,
    text: false,
    mime_type: false,
  },
  detach: { utxo: true, destination: false, utxos: false },
  movetoutxo: { utxo: true, destination: true, utxo_value: false },
  order: {
    ...ADDRESS,
    give_asset: true,
    give_quantity: true,
    get_asset: true,
    get_quantity: true,
    expiration: true,
    fee_required: true,
  },
  bet: {
    ...ADDRESS,
    feed_address: true,
    bet_type: true,
    deadline: true,
    wager_quantity: true,
    counterwager_quantity: true,
    expiration: true,
    leverage: false,
    target_value: false,
  },
  send: {
    ...ADDRESS,
    destination: true,
    asset: true,
    quantity: true,
    memo: false,
    memo_is_hex: false,
    use_enhanced_send: false,
    no_dispense: false,
  },
};

const SHARED_ARGS = [
  "sat_per_vbyte",
  "confirmation_target",
  "exact_fee",
  "max_fee",
  "inputs_set",
  "allow_unconfirmed_inputs",
  "exclude_utxos",
  "use_utxos_with_balances",
  "exclude_utxos_with_balances",
  "disable_utxo_locks",
  "use_all_inputs_set",
  "change_address",
  "more_outputs",
  "pubkeys",
  "return_only_data",
  "segwit_dust_size",
  "inscription",
  "validate",
  "fee_per_kb",
  "fee_provided",
  "custom_inputs",
  "unspent_tx_hash",
  "regular_dust_size",
  "multisig_dust_size",
  "extended_tx_info",
  "old_style_api",
  "p2sh_pretx_txid",
  "segwit",
  "message_only",
  "encoding",
  "multisig_pubkey",
  "verbose",
  "dust_return_pubkey",
  "return_psbt",
];

const ACTIONS_WITH_ROUTE = [
  "send", "mpma", "issuance", "fairminter", "fairmint", "broadcast", "dividend",
  "burn", "destroy", "sweep", "order", "cancel", "btcpay", "dispenser",
  "dispense", "attach", "detach", "movetoutxo", "pooldeposit", "poolwithdraw",
  "bet",
];

function createClient(fetch: typeof globalThis.fetch) {
  return new CounterpartyComposeClient({
    servers: ["https://first.example"],
    signer: { kind: "software", publicKey: PUBLIC_KEY },
    fetch,
  });
}

describe("Counterparty compose route arguments", () => {
  it("matches the recorded Core 11.4.0 route arguments", () => {
    for (const [action, args] of Object.entries(ROUTE_ARGS)) {
      expect(
        [...(COUNTERPARTY_COMPOSE_ARGS as Record<string, readonly string[]>)[action]].sort(),
      ).toEqual(Object.keys(args).sort());
    }
    expect([...COUNTERPARTY_SHARED_COMPOSE_ARGS].sort()).toEqual([...SHARED_ARGS].sort());
    expect(COUNTERPARTY_SHARED_COMPOSE_ARGS).toHaveLength(34);
  });

  it("covers every action Core 11.4.0 exposes and no other", () => {
    expect(Object.keys(COUNTERPARTY_COMPOSE_ARGS).sort()).toEqual(
      [...ACTIONS_WITH_ROUTE].sort(),
    );
  });

  it("freezes the tables", () => {
    expect(Object.isFrozen(COUNTERPARTY_COMPOSE_ARGS)).toBe(true);
    expect(Object.isFrozen(COUNTERPARTY_SHARED_COMPOSE_ARGS)).toBe(true);
    for (const args of Object.values(COUNTERPARTY_COMPOSE_ARGS)) {
      expect(Object.isFrozen(args)).toBe(true);
    }
  });

  it("rejects a stray broadcast key before any request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createClient(fetch);

    await expect(
      client.broadcast({
        address: "source",
        text: "hello",
        source: "source",
      } as never),
    ).rejects.toThrow(
      new TypeError("Counterparty Core 11.4 does not accept source for broadcast"),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an address key on a UTXO route before any request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createClient(fetch);

    await expect(
      client.detach({ utxo: "txid:0", address: "source" } as never),
    ).rejects.toThrow(
      new TypeError("Counterparty Core 11.4 does not accept address for detach"),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends every shared argument on a send inside the route arguments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(JSON.stringify({ result: { rawtransaction: "00" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    const client = createClient(fetch);
    const shared = Object.fromEntries(
      SHARED_ARGS.map((name) => [name, "1"]),
    );

    await client.send({
      address: "source",
      destination: "destination",
      asset: "XCP",
      quantity: 1,
      ...shared,
    } as never);

    const url = new URL(String(fetch.mock.calls[0][0]));
    const allowed = new Set([...Object.keys(ROUTE_ARGS.send), ...SHARED_ARGS]);
    const keys = [...url.searchParams.keys()];
    expect(keys.length).toBeGreaterThan(SHARED_ARGS.length);
    for (const key of keys) expect(allowed.has(key)).toBe(true);
    expect(url.searchParams.has("address")).toBe(false);
  });
});
