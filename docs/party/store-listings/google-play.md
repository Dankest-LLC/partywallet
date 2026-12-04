<!--
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).
-->

# Google Play listing

This copy covers the Android phone app and Wear OS companion.

## Listing fields

### Title
<!-- listing:title:start -->
PartyWallet
<!-- listing:title:end -->

### Short description
<!-- listing:shortDescription:start -->
Self-custody Counterparty and Dogeparty wallet for BTC, DOGE, and tokens.
<!-- listing:shortDescription:end -->

### Full description
<!-- listing:fullDescription:start -->
PartyWallet is a self-custodial wallet for Counterparty on Bitcoin and Dogeparty on Dogecoin. Your recovery phrase and private keys stay on your device. There is no PartyWallet account, and Dankest, LLC never takes custody of your funds.

What you can do:

- Hold, send, and receive BTC, DOGE, and protocol tokens
- Issue and manage Counterparty and Dogeparty tokens
- Place decentralized exchange orders and use token dispensers
- Scan QR codes to receive payments and review transactions before signing
- Add watch-only addresses and export an encrypted wallet backup
- Unlock with your device biometric after you enable biometric unlock
- View synced balances and receive QR codes with the Wear OS companion

Your Android wallet file is protected by a key in Android Keystore. Moving to a new phone requires your recovery phrase or an encrypted wallet backup.

Blockchain reads and transaction construction use public or user-selected protocol servers. Price and token information can contact third-party services. See the privacy policy for details and controls.

PartyWallet is free and open source under AGPL-3.0-or-later. Published by Dankest, LLC.
<!-- listing:fullDescription:end -->

### Category
<!-- listing:category:start -->
Finance
<!-- listing:category:end -->

### Form factors
<!-- listing:formFactors:start -->
Phone and Wear OS
<!-- listing:formFactors:end -->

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

## Data safety draft

This is a conservative draft. It declares data sent to public protocol API operators as collected and shared because their retention and service-provider status have not been verified in this repository.

### Data collection and sharing

| Question | Answer |
|---|---|
| Does the app collect or share required user data types? | Yes |
| Is collected data encrypted in transit? | Yes. Default mainnet services use HTTPS, and remote custom servers must use HTTPS. |
| Can users request server-side deletion? | No verified mechanism yet. Users can wipe local wallet data, but default API retention and deletion handling must be confirmed before submission. |
| Is data collection optional? | Core financial requests are required for live balances, history, and transaction construction. Price and token-information requests can be disabled. |

### Per-category answers

| Google Play category | Collected | Shared | Ephemeral | Purpose |
|---|---:|---:|---:|---|
| Financial info: other financial info | Yes | Yes | Unknown | App functionality |
| Messages: other in-app messages | Yes | Yes | Unknown | App functionality, for a user-entered transaction memo or broadcast |
| Location | No | No | Not applicable | The app does not request or derive location. Network operators necessarily receive an IP address. |
| Personal info | No | No | Not applicable | No account, name, email, phone, or user ID is requested. |
| Health and fitness | No | No | Not applicable | Not used. |
| Photos and videos | No | No | Not applicable | The camera decodes QR frames locally and does not upload photos. |
| Audio | No | No | Not applicable | Not used. |
| Files and docs | No | No | Not applicable | Encrypted backup import and export is user-directed local handling. |
| Calendar | No | No | Not applicable | Not used. |
| Contacts | No | No | Not applicable | The address book is local and device contacts are not read. |
| App activity | No | No | Not applicable | No analytics SDK or usage tracking. |
| Web browsing | No | No | Not applicable | Not collected. |
| App info and performance | No | No | Not applicable | No crash or performance-reporting SDK. |
| Device or other IDs | No | No | Not applicable | No advertising ID or device ID is read or sent. |

Financial info includes public wallet addresses, balances, history, asset identifiers, transaction inputs, amounts, and fee choices sent to protocol APIs. The shared answer is conservative because those endpoints are operated outside the app and no service-provider exception has been documented. A transaction memo or broadcast is user content sent for transaction construction and public blockchain publication.

### Network recipients

- Counterparty APIs: `https://cp20-api.tokenscan.io:4001` and fallback `https://api.counterparty.io:4000`.
- Dogeparty APIs: `https://public.tokenscan.io:4006` and fallback `https://api.dogeparty.net:4006`.
- Signed registry data: `https://hub.xchain.io`.
- Optional coin statistics: `https://api.coingecko.com` and fallback `https://api.kraken.com`.
- Optional token information: `https://ipfs.io`, `https://arweave.net`, or a host selected by the token issuer.
- A user-selected HTTPS protocol server or encrypted-backup URL when the user configures or supplies one.

A Play-installed build does not use PartyWallet's direct-download update feed.

### Security practices

- Data is encrypted in transit for supported remote endpoints.
- Recovery phrases, private keys, and wallet passwords are not transmitted.
- Local wallet data can be erased in the app or by uninstalling.
- The app is not directed at children.
- No independent security review is claimed in this listing.

## Claim evidence

- Enabled routes and fork feature boundary: `packages/party/src/visibility/index.js`.
- Android Keystore and biometric implementation: `packages/mobile/android/app/src/main/java/io/xchain/wallet/android/vault/`.
- Wear OS balance and receive UI: `packages/mobile/android/wear/src/main/`.
- Default protocol APIs and capabilities: `packages/protocol-counterparty/src/descriptor.ts` and `packages/protocol-dogeparty/src/descriptor.ts`.

