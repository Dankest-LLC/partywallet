// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const BRAND = 'PartyWallet replaces the upstream product name, artwork, domains, and platform identifiers.';
const RELEASE = 'PartyWallet has its own version, update hosts, artifact names, and store release identity.';
const LITECOIN = 'PartyWallet omits Litecoin, so upstream three-chain registry and fixture assertions do not apply.';
const SERVERS = 'PartyWallet replaces explorer, encoder, and hub settings with Counterparty and Dogeparty servers.';
const ENDPOINTS = 'PartyWallet uses protocol, explorer, and price origins instead of the upstream XChain services.';
const PROVIDER = 'PartyWallet exposes window.partywallet and its own initialization channel instead of window.xchain.';
const SDK = 'PartyWallet adapts Counterparty and Dogeparty protocol clients instead of the upstream xchain-sdk factory.';
const BROADCAST = 'PartyWallet composes and broadcasts through its protocol clients instead of the upstream encoder path.';
const DEMO = 'PartyWallet demo data contains Counterparty and Dogeparty fixtures and intentionally has no Litecoin fixture.';
const WIZARD = 'PartyWallet offers only Counterparty and Dogeparty issuance controls instead of the XChain token wizard.';

export const PARTY_FORK_SMOKES = Object.freeze([
    { file: 'actions/issue-form.smoke.js', reason: `${WIZARD} It uses protocol-aware ticker validation.` },
    { file: 'actions/sleep-form.smoke.js', reason: 'PartyWallet omits pause-token controls because its protocol clients do not implement that upstream action.' },
    { file: 'actions/token-wizard-advanced.smoke.js', reason: `${WIZARD} It hides unsupported lock controls.` },
    { file: 'addresses/receive-view.smoke.js', reason: `${LITECOIN} This smoke requests a Litecoin address.` },
    { file: 'audits/android-applinks-verify.smoke.js', reason: `${BRAND} The Android package is io.partywallet.app.` },
    { file: 'audits/android-update-rehearsal.smoke.js', reason: RELEASE },
    { file: 'audits/appstore-version-check.smoke.js', reason: `${BRAND} The iOS app, watch app, and widget use PartyWallet bundle identifiers.` },
    { file: 'audits/cold-open-profile.smoke.js', reason: `${LITECOIN} The fork also replaces the upstream service fan-out with protocol clients.` },
    { file: 'audits/desktop-build-config.smoke.js', reason: RELEASE },
    { file: 'audits/desktop-entitlements.smoke.js', reason: `${BRAND} Desktop entitlements carry the PartyWallet product name.` },
    { file: 'audits/desktop-icons.smoke.js', reason: `${BRAND} PartyWallet artwork intentionally does not contain XChain-blue pixels.` },
    { file: 'audits/desktop-linux-integration.smoke.js', reason: `${BRAND} Linux integration metadata uses PartyWallet names and identifiers.` },
    { file: 'audits/edge-cache-contract.smoke.js', reason: `${RELEASE} Its feeds are not under the upstream /wallet/ path.` },
    { file: 'audits/extension-ceremony-collateral.smoke.js', reason: `${BRAND} Upstream release collateral describes the XChain extension.` },
    { file: 'audits/extension-data-disclosure.smoke.js', reason: `${ENDPOINTS} Upstream disclosure tables do not describe the fork's network hosts.` },
    { file: 'audits/extension-listing-pack.smoke.js', reason: `${BRAND} Upstream store collateral describes the XChain extension.` },
    { file: 'audits/extension-manifest-audit.smoke.js', reason: `${BRAND} The extension manifest name is PartyWallet.` },
    { file: 'audits/feed-sweep.smoke.js', reason: RELEASE },
    { file: 'audits/ios-artifact-verify.smoke.js', reason: `${BRAND} The iOS app, watch app, and widget use PartyWallet bundle identifiers.` },
    { file: 'audits/native-link-router-contract.smoke.js', reason: `${BRAND} Native links use partywallet.io hosts.` },
    { file: 'audits/play-listing-assets.smoke.js', reason: `${BRAND} PartyWallet Play artwork intentionally differs from the XChain capture pins.` },
    { file: 'audits/play-wear-assets.smoke.js', reason: `${BRAND} Wear listing copy names PartyWallet instead of XChain Wallet.` },
    { file: 'audits/rehearsal.smoke.js', reason: RELEASE },
    { file: 'audits/sdk-wiring.smoke.js', reason: SDK },
    { file: 'audits/snap-lane.smoke.js', reason: `${RELEASE} Snap artifacts use the partywallet-desktop filename prefix.` },
    { file: 'audits/test-ceilings.smoke.js', reason: 'PartyWallet adds a fork-only Vitest configuration for its protocol suites.' },
    { file: 'audits/update-info.smoke.js', reason: RELEASE },
    { file: 'audits/upload-listing-assets.smoke.js', reason: `${BRAND} Store upload discovery sees PartyWallet bundle identifiers.` },
    { file: 'audits/version-lockstep.smoke.js', reason: `${RELEASE} Upstream release prose retains the upstream version series.` },
    { file: 'audits/watch-contract-parity.smoke.js', reason: `${BRAND} Generated watch strings carry PartyWallet copy.` },
    { file: 'bridge/bridge-e2e.smoke.js', reason: `${LITECOIN} The bridge registry therefore exposes six rather than nine bundled chains.` },
    { file: 'bridge/dapp-bridge-completeness.smoke.js', reason: PROVIDER },
    { file: 'core/action-decoder.smoke.js', reason: `${LITECOIN} The fork does not load a Litecoin descriptor for display-name resolution.` },
    { file: 'core/biometric-unlock.smoke.js', reason: `${BRAND} The native biometric prompt names PartyWallet.` },
    { file: 'core/branding.smoke.js', reason: BRAND },
    { file: 'core/hardcoded-endpoint-hosts.smoke.js', reason: ENDPOINTS },
    { file: 'core/i18n.smoke.js', reason: `${SERVERS} Fork-only English overrides remove the upstream endpoint labels.` },
    { file: 'core/rbf-replace.smoke.js', reason: `${LITECOIN} The upstream smoke asserts Litecoin replacement support.` },
    { file: 'security/web-csp.smoke.js', reason: `${ENDPOINTS} The web CSP admits PartyWallet protocol and explorer origins.` },
    { file: 'shells/desktop-packaging.smoke.js', reason: `${BRAND} Desktop packaging uses the PartyWallet application identifier and URI scheme.` },
    { file: 'shells/mobile-brand-art.smoke.js', reason: `${BRAND} PartyWallet mobile artwork intentionally does not contain XChain-blue pixels.` },
    { file: 'shells/mobile-ios-shell.smoke.js', reason: `${BRAND} The iOS app, watch app, and widget use PartyWallet bundle identifiers.` },
    { file: 'shells/mobile-shell.smoke.js', reason: `${BRAND} Android uses the PartyWallet application identifier and URI scheme.` },
    { file: 'shells/web-manifest.smoke.js', reason: `${BRAND} The installable web manifest names PartyWallet.` },
    { file: 'shells/web-shell.smoke.js', reason: PROVIDER },
    { file: 'ui/auto-enqueue-on-offline-broadcast.smoke.js', reason: BROADCAST },
    { file: 'ui/confirm-modal-send-slice1.smoke.js', reason: `${BROADCAST} Send may build a protocol PSBT at the existing submit seam.` },
    { file: 'ui/demo-wallet-fixtures.smoke.js', reason: DEMO },
    { file: 'ui/demo-wallet-regtest-default.smoke.js', reason: `${DEMO} Regtest defaults use the fork's protocol fixtures.` },
    { file: 'ui/queued-broadcast-uses-encoder.smoke.js', reason: BROADCAST },
    { file: 'ui/receive-request-share.smoke.js', reason: `${BRAND} Receive-share copy names PartyWallet.` },
    { file: 'ui/settings-network-endpoints.smoke.js', reason: `${SERVERS} There is no upstream Explorer URL field.` },
].map(Object.freeze));
