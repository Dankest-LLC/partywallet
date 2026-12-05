<!--
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).
-->

# Apple App Store listing

This copy covers the iPhone and iPad app, its Apple Watch companion, and the Mac App Store build.

## Listing fields

### Name
<!-- listing:name:start -->
The PartyWallet
<!-- listing:name:end -->

### Short description (subtitle)
<!-- listing:subtitle:start -->
Counterparty and Dogeparty
<!-- listing:subtitle:end -->

### Promotional text
<!-- listing:promotionalText:start -->
Keep your keys on your device. Send BTC, DOGE, and protocol tokens, trade on decentralized markets, scan payment QR codes, and check balances from your watch.
<!-- listing:promotionalText:end -->

### Keywords
<!-- listing:keywords:start -->
bitcoin,dogecoin,counterparty,dogeparty,xcp,xdp,token,crypto,send,receive,dex,qr,selfcustody
<!-- listing:keywords:end -->

### Full description
<!-- listing:fullDescription:start -->
PartyWallet is a self-custodial wallet for Counterparty on Bitcoin and Dogeparty on Dogecoin. Your recovery phrase and private keys stay on your device. There is no PartyWallet account, and Dankest, LLC never takes custody of your funds.

What you can do:

- Hold, send, and receive BTC, DOGE, and protocol tokens
- Issue and manage Counterparty and Dogeparty tokens
- Place decentralized exchange orders and use token dispensers
- Scan QR codes to receive payments and review transactions before signing
- Add watch-only addresses and export an encrypted wallet backup
- Unlock on iPhone or iPad with Face ID or Touch ID after you enable biometric unlock
- View synced balances and receive QR codes with the Apple Watch companion

The Mac app provides the same self-custodial wallet for desktop use. Each installation keeps its own wallet storage. Use an encrypted backup or recovery phrase when moving a wallet between devices.

Blockchain reads and transaction construction use public or user-selected protocol servers. Price and token information can contact third-party services. See the privacy policy for details and controls.

PartyWallet is free and open source under AGPL-3.0-or-later. Published by Dankest, LLC.
<!-- listing:fullDescription:end -->

### Category
<!-- listing:category:start -->
Finance; secondary category Utilities
<!-- listing:category:end -->

### Support URL
<!-- listing:supportUrl:start -->
https://partywallet.io/support/
<!-- listing:supportUrl:end -->

### Privacy URL
<!-- listing:privacyUrl:start -->
https://partywallet.io/privacy/
<!-- listing:privacyUrl:end -->

### Contact
<!-- listing:contact:start -->
support@partywallet.io
<!-- listing:contact:end -->

### Publisher
<!-- listing:publisher:start -->
Dankest, LLC
<!-- listing:publisher:end -->

## Privacy nutrition label draft

This is a conservative draft. It does not reuse the upstream "Data Not Collected" answer because retention by PartyWallet's default public protocol API operators has not been verified.

### Tracking

- Does this app track users: No.
- App Tracking Transparency prompt required: No.
- Reason: No advertising, attribution, cross-app tracking, data broker transfer, or analytics SDK is used.

### Data types

| Apple data type | Collected | Linked to identity | Tracking | Purpose |
|---|---:|---:|---:|---|
| Other Financial Info | Yes | Yes, through a public wallet address | No | App Functionality |
| Other Data Types | Yes | No | No | App Functionality |
| User Content | Yes | Yes, if published with a wallet transaction | No | App Functionality |
| Contact Info | No | No | No | Not applicable |
| Health and Fitness | No | No | No | Not applicable |
| Payment Info | No | No | No | Not applicable |
| Precise or Coarse Location | No | No | No | Not applicable |
| Sensitive Info | No | No | No | Not applicable |
| Contacts | No | No | No | Not applicable |
| Photos and Videos | No | No | No | The camera decodes QR frames without uploading or storing photos. |
| Browsing History | No | No | No | Not applicable |
| Search History | No | No | No | Not applicable |
| Identifiers | No | No | No | No account, advertising ID, or device ID is read or sent. |
| Purchases | No | No | No | Not applicable |
| Usage Data | No | No | No | No analytics or product-interaction collection. |
| Diagnostics | No | No | No | No crash or performance-reporting SDK. |

"Other Financial Info" covers wallet-address balance and history queries plus transaction inputs sent to the Counterparty and Dogeparty APIs. "Other Data Types" covers the requesting IP and requested coin or token identifiers seen by registry, price, and token-information services. "User Content" covers user-entered transaction memos or broadcasts sent for construction and public blockchain publication.

### Network recipients

- Counterparty APIs: `https://cp20-api.tokenscan.io:4001` and fallback `https://api.counterparty.io:4000`.
- Dogeparty APIs: `https://public.tokenscan.io:4006` and fallback `https://api.dogeparty.net:4006`.
- Signed registry data: `https://hub.xchain.io`.
- Optional coin statistics: `https://api.coingecko.com` and fallback `https://api.kraken.com`.
- Optional token information: `https://ipfs.io`, `https://arweave.net`, or a host selected by the token issuer.
- A user-selected HTTPS protocol server or encrypted-backup URL when the user configures or supplies one.

### Submission condition

Confirm operator identity, access-log contents, retention, deletion handling, and service-provider status for every default protocol API before submission. Revise the collected and linked answers only if that evidence changes the result.

## Claim evidence

- Enabled routes and fork feature boundary: `packages/party/src/visibility/index.js`.
- Face ID and Touch ID implementation: `packages/mobile/ios/App/App/vault/VaultBiometricSidecar.swift`.
- Watch balance and receive screens: `packages/mobile/ios/App/WatchApp/Screens/BalancesScreen.swift` and `ReceiveScreen.swift`.
- Default protocol APIs and capabilities: `packages/protocol-counterparty/src/descriptor.ts` and `packages/protocol-dogeparty/src/descriptor.ts`.

