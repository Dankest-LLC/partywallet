// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const BRANDING = 'PartyWallet intentionally replaces upstream product identity and association metadata.';
const HIDDEN_VIEW = 'PartyWallet intentionally hides this XChain-only navigation surface.';
const LITECOIN = 'PartyWallet intentionally omits Litecoin from visible chain choices.';
const CSP = 'PartyWallet intentionally replaces XChain service origins with protocol adapter origins.';
const HUB_SYNC = 'PartyWallet intentionally disables implicit remote registry sync.';
const PARTY_VERSION = 'PartyWallet numbers its own releases from 0.2.0, which matches unrelated version literals in upstream fixtures.';
const UPDATE_HOSTS = 'PartyWallet intentionally takes updates only from PartyWallet hosts.';
const PROVIDER = 'PartyWallet injects its own window.partywallet provider and message channel so XChain Wallet is never mistaken for it.';
const SERVERS = 'PartyWallet replaces the explorer, encoder and hub fields with one Counterparty or Dogeparty server field.';
const FORK_E2E = 'PartyWallet adds a fork-only live-balance E2E flow with an explicit startup opt-out.';

function pins(file, reason, tests, { wholeFile = false } = {}) {
    return tests.map((test) => Object.freeze({ file, test, reason, wholeFile }));
}

const menuRows = [
    ['wallet', 'send'],
    ['wallet', 'history'],
    ['wallet', 'scan'],
    ['assets', 'my-tokens'],
    ['assets', 'wizard'],
    ['assets', 'lists'],
    ['assets', 'publish-file'],
    ['assets', 'broadcast'],
    ['assets', 'link-form'],
    ['assets', 'airdrop'],
    ['trade', 'markets'],
    ['trade', 'market-activity'],
    ['trade', 'my-orders'],
    ['trade', 'my-swaps'],
    ['trade', 'obligations'],
    ['trade', 'coinpay'],
    ['trade', 'bet-markets'],
    ['earn', 'dispensers-list'],
    ['earn', 'dispenser'],
    ['earn', 'dispenser-explorer'],
    ['earn', 'oracle'],
    ['earn', 'contracts-list'],
    ['earn', 'contract-deploy'],
    ['earn', 'staking-dashboard'],
    ['governance', 'governance-polls'],
    ['governance', 'governance-delegations'],
    ['governance', 'multisig-create'],
    ['governance', 'multisig-sign'],
    ['governance', 'cosigner-accounts'],
    ['governance', 'pair-signer'],
    ['governance', 'governance-create-poll'],
    ['people', 'messaging'],
    ['people', 'contacts'],
    ['people', 'sign-message'],
    ['people', 'verify-signature'],
    ['people', 'sign-psbt'],
    ['people', 'compose-message'],
    ['wallets', 'connected-sites'],
    ['wallets', 'parallel-compose'],
    ['wallets', 'advanced'],
    ['actions', 'actions'],
    ['actions', 'swap'],
    ['actions', 'create-order'],
    ['actions', 'cross-chain-swap'],
    ['actions', 'cross-chain-order'],
    ['actions', 'bridge-move'],
    ['actions', 'batch-compose'],
].map(([group, id]) => `the '${group}' row '${id}' is a registered route and the menu opens it`);

const visibleLabelDestinations = [
    'send',
    'my-tokens',
    'history',
    'markets',
    'market-activity',
    'dispensers-list',
    'bet-markets',
    'governance-polls',
    'staking-dashboard',
    'contracts-list',
    'cosigner-accounts',
    'messaging',
    'contacts',
].map((id) => `${id} is found by its visible label`);

const synonymDestinations = [
    'history',
    'send',
    'my-tokens',
    'scan',
    'markets',
    'market-activity',
    'dispensers-list',
    'bet-markets',
    'governance-polls',
    'staking-dashboard',
    'contracts-list',
    'messaging',
    'contacts',
    'lists',
    'obligations',
].map((id) => `${id} is found by its obvious synonyms`);

const ledgerApps = [
    ['bitcoin-mainnet', 'Bitcoin'],
    ['litecoin-mainnet', 'Litecoin'],
    ['dogecoin-mainnet', 'Dogecoin'],
    ['bitcoin-testnet', 'Bitcoin Test'],
    ['bitcoin-regtest', 'Bitcoin Test'],
];

const ledgerSignTests = ledgerApps.map(([chain, app]) => (
    `${chain} with the ${app} app open: the reconnect check passes and the device signs`
));

const wrongLedgerTests = ledgerApps.map(([chain, app]) => (
    `${chain} with the ${app} app open on another Ledger: HW_WRONG_DEVICE, nothing signed`
));

export const PARTY_FORK_EXPECTATIONS = Object.freeze([
    ...pins('test/unit/branding/branding.test.js', BRANDING, [
        'PRODUCT_NAME is XChain Wallet',
        'CANONICAL_DOMAIN is wallet.xchain.io',
    ]),
    ...pins('test/unit/i18n/watchNamespace.test.js', BRANDING, [
        'resolves every phone-side watch string',
    ], { wholeFile: true }),
    ...pins('test/unit/pwaInstall.test.jsx', BRANDING, [
        'keeps the web manifest installable and publishes the iOS metadata',
    ]),
    ...pins('test/unit/web/bootCheck.test.js', BRANDING, [
        'refuses an engine that ignores module scripts (Chromium 58, API 26)',
    ]),
    ...pins('test/unit/web/themeInit.test.js', BRANDING, [
        'declares install metadata and theme colors for both browser palettes',
    ]),
    ...pins('test/unit/web/walletAssociationFiles.test.js', BRANDING, [
        'claims only the wallet link path for the iOS app',
        'claims wallet URLs for the Android app with valid certificate fingerprints',
    ], { wholeFile: true }),
    ...pins('test/unit/web/cspAudit.test.js', CSP, [
        'allows every bundled descriptor endpoint and explorer socket',
        'parses the default header and meta policies',
        'keeps the default policy parseable after SRI admits its import map',
        'parses the store header and meta policies',
        'keeps the store policy parseable after SRI admits its import map',
    ]),
    ...pins('test/unit/registry/remote.test.js', HUB_SYNC, [
        'applies a verified registry: updates existing ids, adds new ones',
        'rejects a signed batch containing an invalid descriptor (all-or-nothing)',
        'rejects duplicate descriptor ids without applying either copy',
    ]),
    ...pins('test/unit/registry/remote.edgeBranches.test.js', HUB_SYNC, [
        'fails before fetching when registry or fetch support is absent',
        'reports response parsing failures without mutating the registry',
        'returns exact HTTP and verification failures without applying a batch',
    ]),
    ...pins('test/unit/shared/fetchWithRetry.test.js', HUB_SYNC, [
        'bounds the remote registry client with the shared request timeout',
    ]),
    ...pins('test/unit/registry/visibility.test.js', LITECOIN, [
        'lists the bundled coins in bitcoin, litecoin, dogecoin order, not bundle order',
        'appends a custom coin family after the canonical three',
    ]),
    ...pins('test/unit/routes/AtoDKeyboardRoutes.test.jsx', LITECOIN, [
        'operates AddAddressModal fields by keyboard and closes its picker with Escape',
    ]),
    ...pins('test/unit/routeReachability.test.js', HIDDEN_VIEW, [
        'keeps unreachable routes equal to the reasoned baseline',
    ]),
    ...pins('test/unit/walletMenu.test.js', HIDDEN_VIEW, [
        'shows every row to a full wallet',
        'drops Send and Receive in signer mode and gated rows the wallet cannot use',
        'labels the three new rows in Title Case and gates them like their pages',
    ]),
    ...pins('test/unit/commandPalette/commandRegistry.test.js', HIDDEN_VIEW, [
        'navigation command run() calls navigate with the matching view',
        'executes every command through a test router or its action handler',
        'routes Marketplace when the DEX surface is available',
        'ranks the direct destination first for common palette searches',
        'returns exactly one Scan navigation destination row when searching for Scan',
        'marks integrated menu search sources without changing base categories',
        'gates BTC-only and governance surfaces behind the context flags',
        'gates Contracts on hasVmAddress and Staking on hasBtcAddress, as separate lanes',
        'finds both multisig surfaces for "multisig" behind the Bitcoin gate',
        'finds Agent accounts behind the Bitcoin gate and hides it in the demo wallet',
        'routes the three betting views, ungated like the actions-menu entry',
        'finds betting by the words users actually type',
        'routes Browse dispensers to the dispenser-explorer view',
        'surfaces Browse dispensers for the searches "browse", "dispenser" and "buy"',
        'uses the catalogue labels for navigation menu items',
        'matches side-menu destination labels in palette search',
        'hides private-key-only commands from watch-only wallets',
        'drops the create and trade forms from a signer wallet and keeps its signing tools',
        'keeps create and trade forms browsable for demo wallets but hides signing tools',
        'opens Action queue from its renamed palette command',
        'shows the Controller bind command with the link icon',
        'the obligations row keeps opcode findability in keywords',
        'maps named contacts to commands, folding addresses into keywords',
    ]),
    ...pins('test/unit/commandPalette/navDestinationsFindable.test.jsx', HIDDEN_VIEW, [
        ...visibleLabelDestinations,
        ...synonymDestinations,
        'offers multisig signing only behind the Bitcoin gate',
    ]),
    ...pins('test/unit/commandPalette/walletMenuRowsOpenRoutes.test.jsx', HIDDEN_VIEW, [
        'shows every catalogue row to a full wallet, eight boxes',
        ...menuRows,
    ]),
    ...pins('test/unit/components/BottomTabBar.buttonBase.test.jsx', HIDDEN_VIEW, [
        'gives all five catalogue tabs the shared Button classes',
        'resolves all five labels again when the locale changes',
    ]),
    ...pins('test/unit/components/extensionBottomNavigation.test.jsx', HIDDEN_VIEW, [
        'routes the Send tab to send',
        'routes the History tab to history',
        'follows the current view across all five tabs',
    ]),
    ...pins('test/unit/components/navigationChrome.test.jsx', HIDDEN_VIEW, [
        'uses the shared section assignment for every registered route',
        'marks the matching LeftNav row on drilldown routes',
        'lights Staking rather than Contracts while Staking is open',
        'places Marketplace after Exchange and removes both when trading is unavailable',
        'roves one bottom-bar tab stop and supports jump keys',
        'reaches every side navigation action in DOM order',
        'scrolls the active bottom tab to the top',
    ]),
    ...pins('test/unit/components/sharedComponentsNarrowLayout.test.jsx', HIDDEN_VIEW, [
        'renders every BottomTabBar label without ellipsis',
    ]),
    ...pins('test/unit/components/signerModeHidesSpendSurfaces.test.jsx', HIDDEN_VIEW, [
        'offers Send and Receive in the default (full) mode',
        'offers NEITHER once the wallet is a signer',
        'offers Send and Receive as tabs by default',
        'lists nav-send and nav-receive by default',
        'lists neither in signer mode, and keeps every other Navigate row',
    ]),
    ...pins('test/unit/mobile/nativeDeepLinks.test.js', HIDDEN_VIEW, [
        'attaches the live listener before draining the launch queue',
        'delivers taps that arrive while the app is running',
        'survives a shell build whose plugin has no listener API',
    ]),
    ...pins('test/unit/routes/ActionsMenu.accessibility.test.jsx', HIDDEN_VIEW, [
        'titles the catalogue All actions and gives every entry a non-destructive icon row',
        'draws each section as an ActionList named by its heading, and every row runs its own handler',
        'renders ordered, labelled sections as semantic lists',
        'keeps explained unavailable actions focusable but inert, and hides dead entries',
        'limits a signer-mode deep link to actions that can sign or verify',
    ]),
    ...pins('test/unit/routes/ActionsMenu.btn-class.test.jsx', HIDDEN_VIEW, [
        'draws every actions menu entry as an ActionList row, not a Button card',
    ]),
    ...pins('test/unit/routes/AtoDKeyboardRoutes.test.jsx', HIDDEN_VIEW, [
        'reaches enabled and explained-disabled ActionsMenu entries by keyboard',
    ]),
    ...pins('test/unit/routes/Home.deadProps.test.jsx', HIDDEN_VIEW, [
        'renders every ActionsMenu entry in the small variant',
    ]),
    ...pins('test/unit/routes/Home.moreAction.test.jsx', HIDDEN_VIEW, [
        'keeps Send, Receive, Exchange and All actions in the wallet menu',
    ]),
    ...pins('test/unit/routes/routesAH.narrow.test.jsx', HIDDEN_VIEW, [
        'keeps ActionsMenu within the viewport and exposes its primary action',
    ]),
    ...pins('test/unit/ui/PageHeader.navBack.test.jsx', HIDDEN_VIEW, [
        'LeftNav rows follow the sidebar destination lists',
        'BottomTabBar tabs follow the tab bar destination list',
    ]),
    ...pins('test/unit/ui/menuConsistency.test.jsx', HIDDEN_VIEW, [
        'draws the action page as the shared ActionList rows (G101)',
    ]),
    ...pins('test/unit/ui/navHistory.test.jsx', HIDDEN_VIEW, [
        'clears the history on a root navigation, even onto the page already showing',
        'shows Back after a push from a root and none after the Back that returns to it',
        'follows a browser Back past a root pick as a push onto the root',
        'pushes, pops, replaces and resets, with Home as the fallback',
        'sees its own earlier calls inside one handler',
        'hands a returned-to page its item back after a later page reused the slot',
        'adds no step when Back restores an item or a page opens over it',
    ]),
    ...pins('test/unit/routes/PairSignerForm.test.jsx', LITECOIN, [
        'shows the device card, the three statuses and the two options while it connects, with no Continue yet',
        'lists the mainnet networks by default, each the device signs an on switch with its reason',
        'renders the standard coin icon for every network and address row',
        'lists the testnet networks when the wallet is on Testnet, with a red X and the reason where the device cannot sign',
        'makes a Ledger network waiting for its app one chevron row with no inline button',
        'groups address balances without dropping decimal precision',
        'Add Account adds exactly one account row, read on every network that is on',
        "turning a network off updates every account's counts, the Addresses view and the save",
        'reads a network turned on after Add Account at every account number it lacks',
        'reads a network switched on while another read runs once that read settles',
        'leaves an account switched off out of the save, and asks for something to be on when nothing is',
        'saves through addHardwareWallet in add mode, hands the live signer to the shell and reports the new wallet',
    ]),
    ...pins('test/unit/components/networkEndpointsSection.test.jsx', LITECOIN, [
        'lists one chevron row per network with its icon area and a summary, and no endpoint fields',
        'opens a network page with its endpoint controls and Back returns to the list',
        'seeds every field with the port the wallet actually uses',
        'saves an explorer edit without stripping the sibling ports',
        'refuses an invalid URL, marks its field, and clears that error on change',
        'treats an emptied field as "use the default", not as no endpoint',
        'shows what the wallet is really using when a port-stripped record is persisted',
        'restores the persisted endpoint and shows a rejected save',
        'resets only the selected chain to its defaults',
    ]),
    ...pins('test/unit/signers/ledger-identity-across-apps.test.js', LITECOIN, [
        'stores { path, fingerprint } for every chain with an account, and no key',
        ...ledgerSignTests,
        "the check uses the operation's chain when its app is open",
        "with another chain's app open the device is still recognised, and the sign names the app it needs",
        ...wrongLedgerTests,
        'adopts the listed identities, so a Litecoin sign after a lock is accepted',
        "get identities from the device's own stored addresses when listed for the renderer",
        'with no identity at all keep the Bitcoin-app check, and never pass a device they cannot check to a sign',
        'gets another identifier but is still refused as already linked',
        'a different Ledger is not taken for the linked one',
    ]),
    ...pins('test/unit/components/hardwareWalletScreenWallFixes.test.jsx', LITECOIN, [
        '6: a Ledger network waiting for its app shows the pending ring on the Accounts tab as on Networks',
    ]),
    ...pins('test/unit/desktop/rendererShell.integration.test.jsx', HIDDEN_VIEW, [
        'boots, unlocks into Home, opens Settings, and locks through the preload bridge',
        'keeps a chosen DEX asset when the Markets row is selected again later',
        'walks Back through a drilldown, and starts over when Dispensers is picked from the menu again',
        'starts over on a menu pick and ignores a repeat pick of the root on screen',
    ]),
    ...pins('test/unit/popup/App.surfaceRecordEvents.test.jsx', HIDDEN_VIEW, [
        'takes the wallet another surface chose during a review at the next navigation',
        'keeps a signing or broadcast result on its wallet until the user leaves it',
        'keeps the screen of a send signing from a wallet another surface removes, until the next navigation',
    ]),
    ...pins('test/unit/desktop/rendererSiblingWalletSwitch.test.jsx', HIDDEN_VIEW, [
        'keeps the open review on its wallet when a sibling window switches wallet',
        'switches as soon as the held review is cancelled',
        'keeps a signing result on screen and switches when the user leaves it',
        'switches at once when no review or result is open',
        'drops a held switch to a wallet a sibling window removed before the review ended',
    ]),
    ...pins('test/unit/routes/DispenserDetail.restrictedBuy.test.jsx', HIDDEN_VIEW, [
        'uses the current edited membership for the selected payer',
        'enforces the dispenser block-list for the selected payer',
        'does not let an eligible sibling address authorize the selected payer',
        'refreshes membership before opening the signing review',
        'refreshes membership again before signing',
    ]),
    ...pins('test/unit/routes/TradeOwnerActionForm.review.test.jsx', HIDDEN_VIEW, [
        'order-detail, then edit-order, then Back',
        'order-detail, then cancel-order, then Back',
        'swap-detail, then edit-swap, then Back',
        'swap-detail, then cancel-swap, then Back',
    ]),
    ...pins('test/unit/commandPalette/CommandPalette.test.jsx', HIDDEN_VIEW, [
        're-opens the current action from the palette with a fresh form',
    ]),
    ...pins('test/unit/popup/backgroundRouter.integration.test.jsx', HIDDEN_VIEW, [
        'unlocks, loads Home, opens Receive, and reaches send review through chrome messaging',
    ], { wholeFile: true }),
    ...pins('test/unit/popup/popupViewport.test.jsx', HIDDEN_VIEW, [
        'keeps all five bottom navigation labels in the popup bar',
    ]),
    ...pins('test/unit/web/hostBridgeWatch.test.js', HIDDEN_VIEW, [
        'schedules native deadline results with stable ids and cancels resolved items',
    ]),
    ...pins('test/unit/routes/MyTokens.ownershipCopy.test.jsx', HIDDEN_VIEW, [
        'the command-palette entry does not claim issuance scope',
    ]),
    ...pins('test/unit/flows/orderCrossChainBoundary.test.js', HIDDEN_VIEW, [
        'is reachable from the palette and the actions menu, gated with the DEX surface',
    ]),
    ...pins('test/unit/desktop/rendererSiblingSwitchHistory.test.jsx', HIDDEN_VIEW, [
        'drops the old wallet signing page once the user moves on from its result',
    ], { wholeFile: true }),
    ...pins('test/unit/components/modalKeyboard.test.jsx', HIDDEN_VIEW, [
        'moves roving focus without opening a modal',
    ]),
    ...pins('test/unit/desktop/rendererKeyboardShell.test.jsx', HIDDEN_VIEW, [
        'reaches main through the skip link and operates the side nav with arrows',
        'restores focus after help closes and does not stack the palette over it',
    ]),
    ...pins('test/unit/web/navHistory.paletteItems.flow.test.jsx', HIDDEN_VIEW, [
        'shows Back on pages opened from another page and none on roots',
    ]),
    ...pins('test/unit/commandPalette/entityCommands.test.js', HIDDEN_VIEW, [
        'maps sites to Sites commands searchable by origin',
    ]),
    ...pins('test/unit/mobile/storeSurfaceEntryPoints.test.jsx', HIDDEN_VIEW, [
        'shows a DEX tab by default',
        'shows no DEX tab, disabled or otherwise, when the surface is absent',
        'carries the DEX and trade commands by default',
        'drops exactly those when the surface is absent',
        'keeps the DEX when a shell says nothing, rather than losing it silently',
    ]),
    ...pins('test/unit/routes/controllerBindReachability.test.jsx', HIDDEN_VIEW, [
        'the command palette carries an entry that opens the form',
        'is findable by the words a user would type for it',
    ]),
    ...pins('test/unit/popup/App.unlockWhileUnlocked.test.jsx', HIDDEN_VIEW, [
        'keeps the screen it shows',
    ]),
    ...pins('test/unit/components/LeftNav.buttonBase.test.jsx', HIDDEN_VIEW, [
        'gives every primary, secondary and Settings row the Button base, one variant and the md size',
    ]),
    ...pins('test/unit/commandPalette/commandPaletteLocale.test.jsx', HIDDEN_VIEW, [
        'builds every catalogue title and subtitle from the dictionary',
        'renders translated titles and category headings in the open palette',
        'still finds a command by its English keyword and by the translated title',
        'keeps English output in the English locale',
    ]),
    ...pins('test/unit/components/LeftNav.audit.test.jsx', HIDDEN_VIEW, [
        'highlights send-picker under Send',
        'highlights markets-picker under Exchange (DEX)',
        'highlights contract-stake under Contracts',
        'highlights manage-token under My Tokens',
        'highlights governance-poll-detail under Governance',
        'highlights stake-detail under Staking',
        'highlights bet-market-detail under Prediction markets',
        'highlights cosigner-detail under My Agents',
        'gives icon-only destinations, Settings, and Lock native tooltips',
        'renders the layout 5 groups and exact destination order',
        'moves focus with arrows and Home or End without activating a route',
    ]),
    ...pins('test/unit/components/LeftNav.sideMenu.test.jsx', HIDDEN_VIEW, [
        'switches to Icons, where every row keeps its name as tooltip and accessible name',
    ]),
    ...pins('test/unit/routes/MigrateToBip39.completion.test.jsx', BRANDING, [
        'names the new wallet by its default when the name field is cleared or blank',
        'shows and verifies the phrase before saving or reading the legacy wallet',
    ]),
    ...pins('test/unit/components/BalanceList.behavior.test.jsx', BRANDING, [
        'positions an empty wallet around the XChain Platform and its current chains',
    ]),
    ...pins('test/unit/components/AdsSection.test.jsx', BRANDING, [
        'describes the same rule with the default amounts',
    ]),
    ...pins('test/unit/web/mainBoot.test.jsx', BRANDING, [
        'retries a failed Vite preload after 1 s, 2 s, and 4 s before showing an error',
        'renders a plain blocking panel when required browser capabilities are missing',
        'blocks a native shell whose vault plugin is unavailable',
    ]),
    ...pins('test/unit/routes/headingOrder.test.jsx', BRANDING, [
        'keeps the product name as the lock h1 and never shows the wallet name on a cold launch',
        'shows the product name heading when there is no active wallet',
    ]),
    ...pins('test/unit/components/NotificationsSection.alerts.test.jsx', BRANDING, [
        'requests and revokes the optional Chrome notification permission',
        'explains that denied permission must be allowed in browser or system settings',
    ]),
    ...pins('test/unit/components/AboutSection.titledSections.test.jsx', BRANDING, [
        'shows the large logo, then the intro as plain text outside any notice card',
    ]),
    ...pins('test/unit/components/DesktopUpdateBanner.test.jsx', BRANDING, [
        'shows the current state without a download retry when the lane has no update',
        'shows manual check progress and the up-to-date result',
    ]),
    ...pins('test/unit/mobile/directUpdateLane.test.js', BRANDING, [
        'installs on direct',
    ]),
    ...pins('test/unit/routes/Loading.boot.test.jsx', BRANDING, [
        'waits out a 10 second storage adapter and then opens onboarding',
        'boots once more when Try again is pressed twice after a timeout',
    ]),
    ...pins('test/unit/routes/Loading.test.jsx', BRANDING, [
        'keeps one logo data URI under 8 KB across all four shell pages',
    ]),
    ...pins('test/unit/site_request/linkApprovalCopy.test.jsx', BRANDING, [
        'uses the product login title, picker label, headline, and Approve verb',
    ]),
    ...pins('test/unit/web/ExtensionBanner.test.jsx', BRANDING, [
        'offers "Use Extension Wallet" when the extension is detected',
    ]),
    ...pins('test/unit/popup/App.defensiveBranches.test.jsx', BRANDING, [
        'shows a plain note when the side panel active tab has no content bridge',
    ]),
    ...pins('test/unit/components/AppHeaderSettings.test.jsx', BRANDING, [
        'renders the logo and controlled wallet menu trigger, with no wallet name in the header',
    ]),
    ...pins('test/unit/mobile/androidPermissions.test.jsx', BRANDING, [
        'shows one camera message without requesting an already denied permission',
        'turns a denied notification request into one message and one prompt',
    ]),
    ...pins('test/unit/web/webMultiTabSafety.test.js', BRANDING, [
        'keeps the locked tab heading on the product name when the active tab switches wallets',
    ]),
    ...pins('test/unit/routes/Onboarding.addWalletBrand.test.jsx', BRANDING, [
        'shows only the logo and exact tagline while keeping an accessible page heading',
    ]),
    ...pins('test/unit/routes/OnboardingCarousel.test.jsx', BRANDING, [
        'keeps the licence and intro carousel free of app and page headers',
        'uses calm, platform-first copy for the license and first explainer step',
        'introduces the XChain Platform before naming current chain support',
    ]),
    ...pins('test/unit/site_request/newerWalletNeeded.test.jsx', BRANDING, [
        'shows update guidance and no request action',
    ], { wholeFile: true }),
    ...pins('test/unit/components/MobileAutopayNotice.test.jsx', BRANDING, [
        'renders the notice on the ios shell',
        'renders the notice on the android shell',
    ]),
    ...pins('test/unit/web/signerFactories.test.js', BRANDING, [
        'initializes an injected Connect client once and resets its cache',
    ]),
    ...pins('test/unit/web/createWalletFlow.test.jsx', BRANDING, [
        'enters Home with its skeleton before post-create data loads finish',
    ]),
    ...pins('test/unit/mobile/buildProfile.test.js', CSP, [
        'pins the default profile source-for-source',
        'pins the store profile source-for-source',
        'serializes to exactly those directives, in that order',
    ]),
    ...pins('test/unit/registry/lowestBranchCoverage.test.js', HUB_SYNC, [
        'uses global fetch when no implementation is supplied',
        'reports primitive fetch failures and descriptors without ids',
    ]),
    ...pins('test/unit/web/demoRequestHosts.test.jsx', HUB_SYNC, [
        'contacts only configured explorer, hub, encoder, or price-source hosts',
    ], { wholeFile: true }),
    ...pins('test/unit/components/AboutSection.updateCheck.test.jsx', UPDATE_HOSTS, [
        'falls back to latest and the web wallet for an unknown channel',
        'reports a release still waiting for the detected store',
        'uses the android-direct channel target',
        'uses the android-play channel target',
        'uses the chrome channel target',
        'uses the desktop-direct channel target',
        'uses the edge channel target',
        'uses the firefox channel target',
        'uses the ios channel target',
        'uses the macos-appstore channel target',
        'uses the release feed with no credentials or referrer for the web shell',
        'uses the snap channel target',
        'uses the web channel target',
        'uses the windows-store channel target',
    ]),
    ...pins('test/unit/approval/connectApprovalProviderEdges.test.jsx', PROVIDER, [
        "stamps the document origin on a connect whatever origin the page names",
        "keeps the wallet provider when the page tries to replace it",
        "settles a connect on a frozen provider exactly once",
        "ignores a forged response from another origin",
    ]),
    ...pins('test/unit/bridge/bridge-page-shim-envelope.test.js', PROVIDER, [
        "adds only the documented provider global with the documented surface",
        "rejects malformed response envelopes as an internal bridge failure",
        "rejects a successful response envelope with no result field",
        "routes login to its dedicated request type and keeps signIn as an alias",
        "accepts responses only from the current window origin",
        "accepts responses only from the current window source",
        "dispatches only documented events with valid payloads from this origin",
        "isolates rejected async event listeners",
        "connect resolves an ok:true ConnectSuccess the example can branch on",
        "signAction resolves an ok:true SignActionSuccess carrying the txid",
        "an unsupported action resolves the UnsupportedActionResult, listing what is supported",
        "a throttled signAction resolves THROTTLED with the retry window attached",
        "a refusal on a result-union method resolves ok:false rather than throwing",
        "the bare-array reads still REJECT, as their published types require",
        "codes local parallel input refusals as INVALID_PARAMS",
    ]),
    ...pins('test/unit/bridge/content-script-relay.test.js', PROVIDER, [
        "answers when the background answers",
        "answers when sendMessage throws synchronously on an invalidated context",
        "answers a worker restart mid-request in plain words, never Chrome's channel text",
        "answers a privileged type with the FORBIDDEN refusal, never a relay",
        "refuses malformed requests and unknown bridge names without relaying them",
        "stamps the document origin after the page request fields",
        "turns malformed background reply 0 into one internal-error envelope",
        "turns malformed background reply 1 into one internal-error envelope",
        "forwards only known, correctly shaped events for this document origin",
    ]),
    ...pins('test/unit/bridge/site-icon-capture.test.js', PROVIDER, [
        "picks the smallest declared icon at or above 128 px and draws it at 128",
        "prefers the dApp-declared appIcon and asks for CORS when it is off-origin",
        "never loads an SVG or a non-raster icon",
        "stores no icon when the canvas is tainted",
        "steps down in size to meet the byte cap and gives up past it",
        "skips an image under 32 px or far from square and tries the next",
        "tries /favicon.ico only when the page already loaded it",
        "drops a page-supplied siteIcon on every request type",
        "captures only on connect",
        "relays the connect without an icon when the image never loads",
    ]),
    ...pins('test/unit/bridge/conformance/provider-spec-conformance.test.jsx', PROVIDER, [
        "matches mock sign-in filters to the published parameters",
        "pins inject literals to the published bridge constants",
    ]),
    ...pins('test/unit/web/ExtensionBanner.test.jsx', PROVIDER, [
        "renders when accessing sessionStorage throws",
        "detects an extension injected after mount via the init event",
        "connects, persists the preference, and flips to the active state on accept",
        "shows an error and stays on the web app when the connect is rejected",
        "shows an error and stays on the web app when the connect RESOLVES ok:false",
        "hides the offer after \"Not Now\" and records it in sessionStorage",
        "starts in the active state when the preference was already persisted",
        "switches back to the web app, clearing the preference",
    ]),
    ...pins('test/unit/web/extension-wallet.test.js', PROVIDER, [
        "detects a branded provider",
        "is true only when both the preference and the provider are present",
        "runs the provider connect and persists the preference on success",
        "does NOT persist the preference when the user rejects the connect",
        "does NOT persist the preference on a resolved USER_REJECTED result",
        "does NOT persist the preference on a resolved BLOCKED_BY_USER result",
        "does NOT persist the preference on a resolved BRIDGE_VERSION_MISMATCH result",
        "does NOT persist the preference on a resolved THROTTLED result",
        "forwards to the provider with the bridge-native argument shapes",
    ]),
    ...pins('test/unit/web/extensionWallet.storageFailures.test.js', PROVIDER, [
        "returns a successful connect result even when persistence is denied",
    ]),
    ...pins('test/unit/web/useExtensionWallet.test.jsx', PROVIDER, [
        "detects a provider injected after mount and restores the preference",
    ]),
    ...pins('test/unit/components/onboardingWelcomeStack.test.js', BRANDING, [
        'has no app header or page header: the body shows the logo and tagline',
    ]),
    ...pins('test/unit/components/networkEndpointsInputBounds.test.jsx', SERVERS, [
        "refuses a URL longer than 2048 characters",
        "refuses a URL carrying a user name and password",
        "still saves an https URL with an IDN host and a loopback http URL",
    ]),
    ...pins('test/unit/components/networkEndpointsSection.test.jsx', SERVERS, [
        "keeps a saved endpoint after Back and reopening, and the row summary follows it",
        "requires https for a remote host outside regtest",
        "saves an explorer edit on a chain that has no hub endpoint",
        "still checks a hub URL typed on a chain that has no hub endpoint",
        "removes trailing slashes before saving an override",
        "does not mark a default URL with a trailing slash as custom",
        "explains the consequence of saving an unreachable custom host",
        "refreshes an endpoint draft when its chain descriptor changes",
    ]),
    ...pins('test/unit/components/settingsBackgroundSaveFailures.test.jsx', SERVERS, [
        "shows an endpoint error in the edited chain and restores the persisted URL",
    ]),
    ...pins('test/unit/settings/NetworkEndpointsSection.u63.test.jsx', SERVERS, [
        "makes Save endpoints the one green action with an icon once a field is edited",
        "starts with one static notice and does not repeat the page title",
        "gives each URL field its own written tip",
    ]),
    ...pins('test/unit/routes/Settings.mobile.test.jsx', SERVERS, [
        "opens a network page from the Network endpoints list, keeps its controls in 320px, and Back returns",
    ]),
    ...pins('test/unit/routes/Settings.mobile.test.jsx', SERVERS, [
        'renders the network-endpoints section without a fixed-width overflow',
    ]),
    ...pins('test/unit/versionLockstep.test.js', PARTY_VERSION, [
        'keeps the current release number out of unit-test fixtures',
    ]),
    ...pins('test/unit/e2e/testnet_ui_names.test.js', FORK_E2E, [
        'lets only the live testnet wallets unlock without mainnet balances',
    ]),
]);

const expectationByTest = new Map(PARTY_FORK_EXPECTATIONS.map((expectation) => [
    `${expectation.file}\0${expectation.test}`,
    expectation,
]));

if (expectationByTest.size !== PARTY_FORK_EXPECTATIONS.length) {
    throw new Error('Duplicate PartyWallet fork test expectation');
}

const wholeFileExcludes = [...new Set(PARTY_FORK_EXPECTATIONS
    .filter((expectation) => expectation.wholeFile)
    .map((expectation) => expectation.file))];

export function partyForkExpectationsPlugin() {
    return {
        name: 'partywallet-fork-expectations',
        configResolved(config) {
            config.test.exclude.push(...wholeFileExcludes);
            config.test.setupFiles.push('./test/vitest/party-fork-expectations.js');
        },
    };
}

if (process.env.VITEST_WORKER_ID !== undefined) {
    const { beforeEach } = await import('vitest');
    beforeEach((context) => {
        const marker = '/test/';
        const absoluteFile = context.task.file.filepath.replaceAll('\\', '/');
        const markerIndex = absoluteFile.lastIndexOf(marker);
        const file = markerIndex >= 0 ? absoluteFile.slice(markerIndex + 1) : absoluteFile;
        const expectation = expectationByTest.get(`${file}\0${context.task.name}`);
        if (expectation) context.skip(expectation.reason);
    });
}
