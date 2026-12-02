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
