<!--
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).
-->

# Microsoft Store listing

## Listing fields

### Name
<!-- listing:name:start -->
PartyWallet
<!-- listing:name:end -->

### Short description
<!-- listing:shortDescription:start -->
Self-custodial Counterparty and Dogeparty wallet for Bitcoin and Dogecoin
<!-- listing:shortDescription:end -->

### Full description
<!-- listing:fullDescription:start -->
PartyWallet is a self-custodial desktop wallet for Counterparty on Bitcoin and Dogeparty on Dogecoin. Your recovery phrase and private keys stay on your PC, protected by your wallet password. There is no PartyWallet account, and Dankest, LLC never takes custody of your funds.

Use PartyWallet to hold, send, and receive BTC, DOGE, and protocol tokens; issue and manage tokens; place decentralized exchange orders; and use token dispensers. Review transaction details before signing, add watch-only addresses, and export an encrypted wallet backup.

The Microsoft Store build keeps its own wallet storage. Use your recovery phrase or an encrypted wallet backup when moving a wallet between installations.

Blockchain reads and transaction construction use public or user-selected protocol servers. Price and token information can contact third-party services. See the privacy policy for the complete network disclosure and controls.

PartyWallet is free and open source under AGPL-3.0-or-later. Published by Dankest, LLC.
<!-- listing:fullDescription:end -->

### Feature 1
<!-- listing:feature1:start -->
Self-custodial Counterparty and Dogeparty wallets with keys kept on your PC
<!-- listing:feature1:end -->

### Feature 2
<!-- listing:feature2:start -->
Hold, send, and receive BTC, DOGE, XCP, XDP, and protocol tokens
<!-- listing:feature2:end -->

### Feature 3
<!-- listing:feature3:start -->
Issue and manage Counterparty and Dogeparty tokens
<!-- listing:feature3:end -->

### Feature 4
<!-- listing:feature4:start -->
Place decentralized exchange orders and use token dispensers
<!-- listing:feature4:end -->

### Feature 5
<!-- listing:feature5:start -->
Review transaction details before signing
<!-- listing:feature5:end -->

### Feature 6
<!-- listing:feature6:start -->
Add watch-only addresses and export encrypted wallet backups
<!-- listing:feature6:end -->

### Category
<!-- listing:category:start -->
Personal finance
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

## Claim evidence

- Desktop identity and Microsoft package identity: `packages/party/src/desktop/identity.cjs`.
- Enabled token, DEX, dispenser, backup, and watch-only routes: `packages/party/src/visibility/index.js`.
- Default protocol capabilities: `packages/protocol-counterparty/src/descriptor.ts` and `packages/protocol-dogeparty/src/descriptor.ts`.

