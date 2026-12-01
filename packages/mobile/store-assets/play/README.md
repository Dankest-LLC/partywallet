# Play listing assets

The committed icon and feature graphic are generated from PartyWallet's source
mark. Listing copy is maintained with the release submission material.

## What is here

| File | Play field | Notes |
|---|---|---|
| `icon-512.png` | App icon, 512x512 | PartyWallet mark centred on white, matching the shipped launcher icon. |
| `feature-graphic-1024x500.png` | Feature graphic | PartyWallet mark and Counterparty/Dogeparty positioning at 1024x500 with no alpha. |
| `screenshots/01-balances.png` | Phone screenshot | Balances over the demo wallet |
| `screenshots/02-receive.png` | Phone screenshot | Address + QR |
| `screenshots/03-confirm.png` | Phone screenshot | Send form (uploaded to Play as `03-send.png`; the repo name is kept) |
| `screenshots/04-biometric.png` | Phone screenshot | Security settings: password, auto-lock, biometric unlock, sending safeguards (uploaded to Play as `04-security.png`; the repo name is kept) |

All four screenshots are 1080x1920 (9:16), captured off the API 36 emulator
with the system UI in demo mode so the status bar reads a clean 9:30 with no
notification clutter.

## Provenance, stated because it matters for review

- **The v0.343.0 set shows the demo wallet dataset**, the same seeded data the
  other listing captures use: priced fiat totals, no real funds and no live
  addresses. The three notes below describe the first set (2026-08-01) and are
  kept as its record.
- **The wallet in these shots is a regtest wallet**, holding 3 LTC on the local
  regtest chain. No screenshot shows a mainnet address and none shows real
  funds, per the demo-data convention.
- They were taken from a **`store`-profile build**, which is what Play users
  get: that is why there is no Exchange tile on the balances screen. Screenshots
  from a `default` build would show a surface the store build does not ship.
- The fiat total reads **$0.00** because regtest coins carry no price feed. It
  is honest for this build and it is not what a mainnet user sees. If the
  listing wants fiat figures, the shots need re-taking against a priced chain;
  that is a deliberate open choice, not an oversight.

## Still missing before submission

- **Tablet screenshots** (7-inch and 10-inch) IF the listing claims tablet
  support. It should not claim it until someone has actually run the shell on a
  tablet.
- Nothing here is affected by D8 (country availability), which blocks listing
  TEXT only.

## Regenerating

The icon and feature graphic are derived, not hand-drawn, so they can be
rebuilt exactly with the same `sharp` recipe as every native density:

```bash
node packages/party/src/mobile/generate-assets.cjs
```
