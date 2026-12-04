<!--
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).
-->

# Chrome Web Store listing

This is paste-ready listing copy and the conservative Privacy practices draft for the PartyWallet browser extension.

## Listing fields

### Name
<!-- listing:name:start -->
PartyWallet
<!-- listing:name:end -->

### Summary
<!-- listing:summary:start -->
Self-custodial Counterparty and Dogeparty wallet for BTC, DOGE, and tokens. Connect to sites and review each request.
<!-- listing:summary:end -->

### Full description
<!-- listing:fullDescription:start -->
PartyWallet is a self-custodial browser wallet for Counterparty on Bitcoin and Dogeparty on Dogecoin. Your recovery phrase and private keys stay on your device. There is no PartyWallet account and PartyWallet never takes custody of your funds.

With PartyWallet you can:

- Hold, send, and receive BTC, DOGE, and protocol tokens
- Issue and manage Counterparty and Dogeparty tokens
- Place decentralized exchange orders and use token dispensers
- Connect to compatible sites only after approving the site
- Review transaction details before signing
- Keep the wallet open beside a page with the browser side panel
- Add watch-only addresses and export an encrypted wallet backup

Blockchain reads and transaction construction use public or user-selected protocol servers. Price and token information can contact third-party services. See the privacy policy for the complete network disclosure and available controls.

PartyWallet is free and open source under AGPL-3.0-or-later. Published by Dankest, LLC.
<!-- listing:fullDescription:end -->

### Category
<!-- listing:category:start -->
Productivity / Tools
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

## Single purpose

PartyWallet lets a user hold and move Counterparty and Dogeparty assets self-custodially in the browser and review signing requests from sites the user explicitly connects.

## Privacy practices draft

This draft uses a conservative collected-data answer because PartyWallet sends public wallet addresses, transaction inputs, and requesting IP addresses to public protocol API operators, and their retention terms have not been verified in this repository.

### Remote code

- Executes remote code: No.
- Justification: All executable code ships in the extension package. Network responses are data, not executable scripts.
- Uses Google APIs or Google user data: No.

### Data categories

| Category | Collected | Reason |
|---|---:|---|
| Personally identifiable information | Yes | A public wallet address and requesting IP can be identifying or pseudonymous and are sent to protocol API operators. |
| Financial and payment information | Yes | Address, balance, history, asset, amount, fee, and transaction-construction requests leave the device. |
| User-generated content | Yes | A transaction memo or broadcast entered by the user is sent for transaction construction and, after approval, public blockchain publication. |
| Authentication information | No | Recovery phrases, private keys, and wallet passwords stay on the device. |
| Personal communications | No | PartyWallet does not expose the inherited private-messaging feature. |
| Location | No | The extension does not request geolocation. Network services necessarily receive an IP address, disclosed above. |
| Web browsing activity | No | Host permissions are empty. The content script relays explicit provider calls and does not read page content or browsing history. |
| Website content and resources | No | The provider does not scrape or transmit page text, images, media, or links. |
| Form data | No | PartyWallet does not read page form fields. |
| User activity | No | No analytics, advertising, attribution, or crash-reporting SDK is present. |
| Health information | No | PartyWallet does not handle health data. |

### Network recipients

- Counterparty APIs: `https://cp20-api.tokenscan.io:4001` and fallback `https://api.counterparty.io:4000`.
- Dogeparty APIs: `https://public.tokenscan.io:4006` and fallback `https://api.dogeparty.net:4006`.
- Signed registry data: `https://hub.xchain.io`.
- Optional coin statistics: `https://api.coingecko.com` with `https://api.kraken.com` as the BTC and DOGE fallback.
- Optional token information: `https://ipfs.io`, `https://arweave.net`, or a host selected by the token issuer.
- A user-selected HTTPS protocol server or encrypted-backup URL when the user configures or supplies one.

The protocol APIs receive queried wallet addresses and the requesting IP. Transaction construction also sends source and destination addresses, assets, amounts, and fee choices. Price services receive the IP and requested coin identifiers. Token-information hosts receive the IP and requested content identifier or token URL.

### Use and certifications

- Purpose: App functionality only.
- Sold or used for advertising: No.
- Used for creditworthiness or lending: No.
- Used for a purpose unrelated to the extension's single purpose: No.
- Retention and deletion: Must be confirmed with each default protocol API operator before submission. Do not change this draft to "not collected" without that evidence.

## Claim evidence

- Browser side panel and empty host permissions: `packages/extension/manifest.json`.
- PartyWallet provider identity: `packages/party/src/provider.js`.
- Enabled wallet, token, DEX, dispenser, backup, and watch-only routes: `packages/party/src/visibility/index.js`.
- Counterparty and Dogeparty capabilities and default APIs: `packages/protocol-counterparty/src/descriptor.ts` and `packages/protocol-dogeparty/src/descriptor.ts`.

