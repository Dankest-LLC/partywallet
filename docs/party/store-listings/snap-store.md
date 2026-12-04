<!--
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).
-->

# Snap Store listing

## Listing fields

### Name
<!-- listing:name:start -->
PartyWallet
<!-- listing:name:end -->

### Short description (summary)
<!-- listing:summary:start -->
Self-custody Counterparty and Dogeparty wallet for BTC, DOGE, and tokens
<!-- listing:summary:end -->

### Full description
<!-- listing:fullDescription:start -->
PartyWallet is a self-custodial desktop wallet for Counterparty on Bitcoin and Dogeparty on Dogecoin. Your recovery phrase and private keys stay on your machine, protected by your wallet password. There is no PartyWallet account, and Dankest, LLC never takes custody of your funds.

Use PartyWallet to hold, send, and receive BTC, DOGE, and protocol tokens; issue and manage tokens; place decentralized exchange orders; and use token dispensers. Review transaction details before signing, add watch-only addresses, and export an encrypted wallet backup.

The Snap build keeps its own wallet storage. Use your recovery phrase or an encrypted wallet backup when moving a wallet between installations.

Blockchain reads and transaction construction use public or user-selected protocol servers. Price and token information can contact third-party services. See the privacy policy for the complete network disclosure and controls.

PartyWallet is free and open source under AGPL-3.0-or-later. Published by Dankest, LLC.
<!-- listing:fullDescription:end -->

### Category
<!-- listing:category:start -->
Finance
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

- Desktop and Snap package identity: `packages/party/src/desktop/identity.cjs`.
- Enabled token, DEX, dispenser, backup, and watch-only routes: `packages/party/src/visibility/index.js`.
- Default protocol capabilities: `packages/protocol-counterparty/src/descriptor.ts` and `packages/protocol-dogeparty/src/descriptor.ts`.

