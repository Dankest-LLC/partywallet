<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 Dankest, LLC -->

# Security policy

PartyWallet is self-custodial software. A vulnerability can put user funds, passphrases, or signing data at risk.

## Report a vulnerability

Do not open a public issue or pull request for a suspected vulnerability.

Use [GitHub private vulnerability reporting](https://github.com/Dankest-LLC/partywallet/security/advisories/new):

1. Open the repository Security tab.
2. Select **Report a vulnerability**.
3. Submit the report as a private draft advisory.

Include the affected PartyWallet version or commit, the application you tested, reproduction steps, impact, and any suggested mitigation. Attach a minimal proof of concept when it is safe to do so.

Release signing PGP fingerprint: E408475F63159FF61EA06A74FA47076E2723B47B

### Android APK signing certificate

PartyWallet's direct-download signing key (K10) was generated 2026-12-04. Its
SHA-256 certificate fingerprint is below, and **this file is the canonical
copy**. A fingerprint served by the same origin as the file it authenticates
proves nothing if that origin is compromised, so compare against the value in
this repository.

    Fingerprint (SHA-256):
    8F:B5:A2:E8:D3:D1:19:B4:88:5A:6E:2F:5F:F8:4F:B1:
    F9:17:29:1E:38:72:95:0A:9E:07:FB:CB:A0:E3:1F:C0

This key signs only the APK downloaded directly from releases.partywallet.io. An
APK installed from Google Play carries a **different** signature, because Play
App Signing re-signs what Google serves. That is expected, not a warning sign.

## Scope

Reports may cover any code in this repository, including:

- Counterparty and Dogeparty action composition and signing
- Wallet import, passphrase derivation, vault storage, and account handling
- Web, browser extension, desktop, Android, iOS, and Wear OS applications
- Protocol server configuration and network boundaries
- Release tooling and artifact verification

If you are unsure whether a finding is in scope, use private vulnerability reporting and let the maintainers triage it.

## Safe testing

- Test only accounts, devices, and services you own or are authorized to use.
- Do not move another person's funds or access their data.
- Minimize access to sensitive data.
- Stop testing if it could affect other users or service availability.
- Give the maintainers a reasonable opportunity to investigate and fix the issue before public disclosure.

For ordinary bugs that do not affect security, open a [public issue](https://github.com/Dankest-LLC/partywallet/issues).
