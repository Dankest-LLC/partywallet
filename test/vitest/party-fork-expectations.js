// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { fileURLToPath } from 'node:url';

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
const EXPLORERS = 'PartyWallet intentionally routes public links through Tokenscan, mempool.space and dogechain.info instead of XChain Explorer, and gives regtest no explorer link.';
const PROTOCOL_SOURCE = 'PartyWallet intentionally passes the source address to protocol broadcasters.';
const BROADCAST_SOURCE = 'PartyWallet intentionally carries the source address through protocol broadcast calls.';
const DISABLED_WATCHERS = 'PartyWallet intentionally disables polling services its protocol adapters do not support.';
const PRICE_SOURCES = 'PartyWallet intentionally prices through CoinGecko with a Kraken fallback instead of XChain explorer price endpoints.';
const DEMO_DATA = 'PartyWallet intentionally replaces upstream demo holdings and activity with Counterparty and Dogeparty fixtures.';
const FORK_TEST = 'PartyWallet fork-only coverage resolves an SDK deep path outside the upstream inventory.';
const WIZARD_CONTROLS = 'PartyWallet intentionally offers only Counterparty and Dogeparty issuance controls in the token wizard.';
const DISPENSER_SOURCE = 'PartyWallet intentionally opens dispensers on the funding source address instead of deriving a separate address.';
const BALANCE_SOURCE = 'PartyWallet distinguishes a failed protocol balance read from degraded reachability before declaring balances unchecked.';
const PARITY_H1 = 'PartyWallet parity row H1 intentionally hides XChain fee controls and Dogecoin replace-by-fee.';
const PARITY_H2 = 'PartyWallet parity row H2 intentionally removes XChain-only lock controls.';
const PARITY_H3 = 'PartyWallet parity row H3 intentionally removes XChain-only mint controls.';
const PARITY_H5 = 'PartyWallet parity row H5 intentionally removes unsupported sweep choices.';
const PARITY_H6 = 'PartyWallet parity row H6 intentionally enforces the protocol memo byte limit.';
const PARITY_H7 = 'PartyWallet parity row H7 intentionally removes unsupported dispenser fields.';
const PARITY_H8 = 'PartyWallet parity row H8 intentionally removes unsupported dispenser owner actions.';
const PARITY_H10 = 'PartyWallet parity row H10 intentionally removes unsupported order controls.';
const PARITY_H14 = 'PartyWallet parity row H14 intentionally removes XChain-only history filters.';
const PARITY_H15 = 'PartyWallet parity row H15 intentionally removes unsupported settings controls.';
const PARITY_H19 = 'PartyWallet parity row H19 intentionally adds the destroy tag field.';
const PARITY_H20 = 'PartyWallet parity row H20 intentionally uses protocol broadcast fields and limits.';
const PARITY_X2 = 'PartyWallet parity row X2 intentionally limits markets to protocol order flows.';
const PARITY_W1 = 'PartyWallet parity row W1 intentionally wires web-only fork routes and replaces legacy XChain copy.';
const PARITY_FX25 = 'PartyWallet parity row FX25 intentionally explains that Counterparty refuses issuance changes after a description lock.';
const PARITY_FX15 = 'PartyWallet parity row FX15 intentionally labels protocol fees with Counterparty and Dogeparty assets.';
const PARITY_FX16 = 'PartyWallet parity row FX16 intentionally omits the unsupported Automatic Donations onboarding notice.';
const ADDRESS_PREFERENCES = 'PartyWallet intentionally removes XChain-only protocol fee and dispenser address preferences unsupported by Counterparty and Dogeparty.';
const FORK_COPY = 'PartyWallet intentionally sources fork-only Counterparty fair mint and protocol memo copy outside upstream locale catalogs.';
const MULTI_SEND_MEMOS = 'PartyWallet intentionally offers a separate protocol memo for each multi-send recipient.';
const BACKUP_BRANDING = 'PartyWallet writes new backups with the .partywallet suffix while keeping legacy backups restorable.';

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
    // Record upstream export assertions whose expected filename is fork branded.
    ...pins('test/unit/components/BackupSection.export.test.jsx', BACKUP_BRANDING, [
        'locks the prompt while saving and downloads the returned JSON under a safe descriptive name',
        'picker: opens before encryption, and a cancelled picker exports nothing and marks nothing',
        'desktop: a cancelled save dialog marks nothing and leaves no saved title',
    ]),
    ...pins('test/unit/components/FeeSection.test.jsx', PARITY_H1, [
        'shows the slider, the Network fee line, a rule, the Protocol fee line and the switch, in that order',
        'shows the converted amount under its label while on',
        'shows on and locked where the native output is the protocol fee',
    ]),
    ...pins('test/unit/routes/TokenAdminForm.interactions.test.jsx', PARITY_FX25, [
        'refuses a description update after the description is locked',
    ]),
    ...pins('test/unit/components/FeeSection.test.jsx', PARITY_FX15, [
        'falls back to coin amounts with no price',
        'hides the switch when the action cannot pay in the coin',
    ]),
    ...pins('test/unit/routes/DividendForm.perUnitMax.test.jsx', PARITY_FX15, [
        'keeps the live payout and protocol fee on watcher review',
        'review display matches the built precision, asset, holder count, and fees, and Back keeps values',
    ]),
    ...pins('test/unit/routes/feesCard.forms.test.jsx', PARITY_FX15, [
        'resolves fiat rows from chainId when no formatter prop is supplied',
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.contractsAndSwaps.test.jsx', PARITY_FX15, [
        'quotes the canonical BATCH command shown at review',
    ]),
    ...pins('test/unit/routes/bridgeMoveForm.test.js', PARITY_FX15, [
        'warns with the REAL quoted fee, and quotes the bytes it is about to send',
        'discloses the quoted protocol fee even when it is less than the amount',
        'shows the flat XBRIDGE fee with no amount entered, never Priced at review',
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.contractsAndSwaps.test.jsx', PARITY_FX15, [
        'quotes the same-chain SWAP payload',
        'quotes the validated advanced action payload',
        'quotes the single-transaction DEPLOY payload',
        'quotes the DEPOSIT plus EXECUTE wrapper the submit path composes',
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.issueAndDispense.test.jsx', PARITY_FX15, [
        'quotes the LIST leg of an airdrop and waits for valid recipients',
        'quotes a dispenser create with the params used by review',
        'quotes the dispenser owner action shown by its Fees card',
        'quotes the selected ownership sale action',
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.ordersAndLists.test.jsx', PARITY_FX15, [
        'quotes CallbackForm with the same CALLBACK params used for review',
        'quotes CreateOrderForm after both order legs are valid',
        'quotes CrossChainOrderForm on the give chain',
        'gates SweepForm until the destination is valid, then quotes SWEEP',
        'quotes a shared ListRenameForm with its extracted format 5 params',
        'quotes ListShareForm with its extracted format 2 params',
        'quotes BetFeedDetail with the BET v2 params produced by the host builder',
        'quotes PlaceOrderPanel and review composes the exact quoted action data',
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.test.jsx', PARITY_FX15, [
        'renders a venue quote in a real list form',
    ]),
    ...pins('test/unit/routes/listFees.beforeReview.test.jsx', PARITY_FX15, [
        'shows the protocol fee in Speed and Fees before review, never Priced at review',
        'shows the fee even while the form cannot be submitted (not the owner)',
        'Edit of a shared list shows the shared-edit fee before anything is entered',
        'Edit of a shared list adds the per-item gas for each member added',
        'Fork by the owner of a shared list pays the shared-edit fee too',
    ]),
    ...pins('test/unit/components/onboardingLayoutGuards.test.js', PARITY_FX16, [
        'ends create and import on the same donation notice page',
    ]),
    ...pins('test/unit/popup/App.onboardingHolds.test.jsx', PARITY_FX16, [
        'keeps a create screen through its own write in flight',
        'keeps a create screen on its donation notice when its own announcement lands after the reply',
    ]),
    ...pins('test/unit/routes/CreateWallet.lifecycle.test.jsx', PARITY_FX16, [
        'checks each requested position without revealing a wrong answer',
        'allows only one persistence request while creation is in flight',
        'clears wallet secrets from component state after persistence',
    ]),
    ...pins('test/unit/routes/FreeWalletMigration.flow.test.jsx', PARITY_FX16, [
        'imports a 12-word legacy phrase through the FreeWallet wallet type',
    ]),
    ...pins('test/unit/routes/ImportWallet.backupPointer.test.jsx', PARITY_FX16, [
        'an add restores the chosen file through the host, never the pointer path, and ends on the notice',
    ]),
    ...pins('test/unit/routes/ImportWallet.backupRestore.flow.test.jsx', PARITY_FX16, [
        'recovers from wrong-password and corrupt-file errors, then lists the restored wallet',
    ]),
    ...pins('test/unit/routes/ImportWallet.backupTab.test.jsx', PARITY_FX16, [
        'shows a Wallet password field in place with its reason, then restores under that password',
    ]),
    ...pins('test/unit/routes/ImportWallet.emptyPassphrase.test.jsx', PARITY_FX16, [
        'shows the notice before restore settles and refreshes Home after a late apply',
    ]),
    ...pins('test/unit/routes/ImportWallet.flow.test.jsx', PARITY_FX16, [
        'imports by recovery phrase and reaches Home with the wallet name',
        'imports by WIF private key and reaches Home with the wallet name',
    ]),
    ...pins('test/unit/routes/ImportWallet.secretLifecycle.test.jsx', PARITY_FX16, [
        'locks same-tick submissions before the busy render commits',
        'catches a rejected continuation and makes Continue retryable',
    ]),
    ...pins('test/unit/routes/Onboarding.accessibility.test.jsx', PARITY_FX16, [
        'has no serious violations in every create-wallet step and the confirm grid',
        'has no serious violations in the import completion step',
    ]),
    ...pins('test/unit/routes/Onboarding.keyboard.test.jsx', PARITY_FX16, [
        'follows the visual tab order and advances on Enter only with valid input',
        'does not let an iOS swipe bypass the completion notice',
        'focuses each lane heading, follows tab order, and imports on Enter only when valid',
        'does not let an iOS swipe bypass the import completion notice',
    ]),
    ...pins('test/unit/web/addWalletActivation.flow.test.jsx', PARITY_FX16, [
        'defaults a second wallet to Wallet 2 and keeps the header reactive while switching',
        'activates an imported wallet and confirms its name',
    ]),
    ...pins('test/unit/components/formStandard.advanced.test.jsx', PARITY_H1, [
        'stays off and locked on Dogecoin, and composes no rbf at all',
    ]),
    ...pins('test/unit/routes/bet-market-authoring.test.jsx', PARITY_H1, [
        'CreateBetFeedForm forces the fee on LTC and states it rather than offering a choice',
        'CreateBetFeedForm keeps it an opt-in on Bitcoin, off by default and honoured when ticked',
        'BetFeedDetail pays the place-bet fee natively on LTC, through compose and submit',
    ]),
    ...pins('test/unit/components/PlaceOrderPanel.tradeForm.test.jsx', PARITY_H1, [
        'is one closed row whose summary carries the protocol fee, opening in place to the slider and the pay-in-coin switch',
        'keeps the forfeit note static and changes no notice when the pay-in-coin switch is flipped',
    ]),
    ...pins('test/unit/ui/issueTokenForm.typeScale.test.jsx', PARITY_H2, [
        'gives every lock its own item icon, never a lock or unlock glyph, in both forms',
    ]),
    ...pins('test/unit/ui/pageTemplates.test.jsx', PARITY_H3, [
        'lays out the done result inside a template',
    ]),
    ...pins('test/unit/routes/SweepForm.formErrors.test.jsx', PARITY_H5, [
        'shows each What to sweep option as a switch row with a leading icon in one card',
        'editing the memo clears a stale memo error',
    ]),
    ...pins('test/unit/routes/sharedButtonUsage.test.js', PARITY_H5, [
        'SweepForm uses the matching kit choice controls',
    ]),
    ...pins('test/unit/routes/DispenserAsyncSafety.test.jsx', PARITY_H7, [
        'persists token payment terms when only those draft fields change',
    ]),
    ...pins('test/unit/routes/DispenserForm.allowListGate.test.jsx', PARITY_H7, [
        'an edit that added the dispenser address clears the warning, and the picker counts the edit',
        'reads None set when empty, the list name once picked, and List #N for an unnamed list',
        'an existing dispenser address off the list warns on the form and the confirm screen, and clearing the list drops it',
        'refuses one address list in both access-list slots',
        'reopens the closed Lists section on each Create while one list holds both slots',
    ]),
    ...pins('test/unit/routes/DispenserForm.numericValidation.test.jsx', PARITY_H7, [
        'rejects payment-token and native prices beyond their asset precision',
        'validates the payment-token ticker before composing',
        'requires a currency for a fiat amount instead of silently dropping the field',
        'rejects an oracle address that is invalid for the selected chain',
        'picks the fiat currency on the Fiat currency field and picker page, with None first (G122)',
        'ignores inactive coin fields and reviews the token payment terms',
        'reads "per fill" without a second set of brackets',
    ]),
    ...pins('test/unit/routes/DispenserForm.otherAddress.test.jsx', PARITY_H7, [
        'refuses a mistyped address with the Send wording and reads nothing',
        'names the coin a wrong-chain address belongs to',
        'keeps Create active while the verdict loads and composes nothing on a press',
        'allows on preference and enables Create',
        'allows on fresh and enables Create',
        'allows on origin and enables Create',
        'refuses when the address is owner-only, seen, and another address opened there',
        'refuses when the address is owner-only, seen, and only an invalid attempt by this source',
        'warns but allows when the preference cannot be read',
        'composes the outside GET_ADDRESS with the wallet as SOURCE, and names it on confirm',
    ]),
    ...pins('test/unit/routes/DispenserForm.refusalClears.test.jsx', PARITY_H7, [
        'clears formError when the existing address or address mode changes',
    ]),
    ...pins('test/unit/routes/DispenserForm.reopen.test.jsx', PARITY_H7, [
        'shows the prefilled terms and the old dispenser address',
        'composes the same dispenser from the creator onto the same (non-dispenser-role) address',
        'keeps an address the wallet does not hold, instead of falling back to a new one',
        'carries oracle pricing and starts on 3 months despite a future expiration',
        'sends the shown Expires when a specific time is chosen, not the old expiration',
        'sends a preset term as EXPIRATION',
        'carries token pricing',
    ]),
    ...pins('test/unit/routes/DispenserDetail.ownerConfirmLane.test.jsx', PARITY_H8, [
        'blocks an edit the pre-flight says the network would refuse',
        "shows the exact expiration that the expiration page's edit build receives",
        "shows the exact list IDs that the lists page's edit build receives",
        'drops a list picked and then left behind from a later expiration edit',
        'offers removal on regtest and sends the zero sentinel',
        'keeps removal hidden on an unarmed network',
        "warns when the NEW allow-list leaves out the dispenser's own address",
        "stays quiet when the new allow-list holds the dispenser's address",
        'refuses the same list typed as both allow-list and block-list',
        'refuses an allow-list that matches the block-list already bound',
    ]),
    ...pins('test/unit/routes-render.test.jsx', PARITY_H19, [
        'DestroyForm (watcher) routes the encode-only buildActionPsbtRequest with action DESTROY',
        'DestroyForm (software, default) gates the modal on typed DESTROY and signs the prebuilt PSBT',
    ]),
    ...pins('test/unit/routes/BroadcastForm.test.jsx', PARITY_H20, [
        'renders only the format 0 authoring fields',
        'accepts 250 UTF-16 units of emoji and composes MESSAGE only',
        'refuses a message whose String.length is 251',
        'shows the pending action identity, network explorer, and repeat path',
        'gives From and Message a help tip written for this form',
    ]),
    ...pins('test/unit/routes/actionTextLimits.test.jsx', PARITY_H20, [
        'shows a live counter and disables Broadcast past the message limit',
    ]),
    ...pins('test/unit/routes/MarketTrade.formStandard.test.jsx', PARITY_X2, [
        'holds one Swap | Limit | Market toggle inside Trade Details',
        'puts a full-width Buy | Sell toggle first in Trade Details, above the mode toggle, in every mode',
        'has one Place Order button in all three modes, and no Review, Buy or Sell buttons',
        'keeps Place Order the same green button with the same icon for Buy and Sell in every mode',
        'reads Buying ... for ... in Swap',
        'flipping switches Buy and Sell, and choosing a side sets the pay and get direction',
    ]),
    ...pins('test/unit/routes/advancedActionsRulings.test.jsx', PARITY_W1, [
        'explains the source, purpose, format, and each raw SDK field on its label line',
    ]),
    ...pins('test/unit/uriIntentMapping.test.js', PARITY_W1, [
        'web applyUriIntent delegates to the claimed-link boundary',
    ]),
    ...pins('test/unit/shells/listSharingViews.test.jsx', PARITY_W1, [
        'opens the access-list form at the shared block picker',
    ]),
    ...pins('test/unit/shared/tokenDetailIssuer.test.js', PARITY_W1, [
        'is what every shell hands ManageToken',
    ]),
    ...pins('test/unit/style/page-templates.test.js', PARITY_W1, [
        'accounts for every route module as a mounted screen or a helper a route loads',
    ]),
    ...pins('test/unit/ui/PageHeader.titleCentre.test.jsx', PARITY_W1, [
        'renders a visible h1 nowhere else but the shared header and full-page exceptions',
    ]),
    ...pins('test/unit/routes/ManageToken.approvedDesign.test.jsx', PARITY_W1, [
        'wires Issue subtoken into the existing wizard in every shell, on the shared page',
    ]),
    ...pins('test/unit/routes/bridgeRouteReachability.test.jsx', PARITY_W1, [
        'arms both catalogue entries, and each one targets a view the shell routes',
        'opens the bridge-settings form from the token page, with the token in hand',
    ]),
    ...pins('test/unit/routes/History.filters.test.jsx', LITECOIN, [
        'combines every filter dimension and preserves the controls across a refresh poll',
    ]),
    ...pins('test/unit/routes/History.filters.test.jsx', PARITY_H14, [
        'reports network and special-filter misses, and Reset filters resets and can undo them',
    ]),
    ...pins('test/unit/routes/History.pendingDetail.test.jsx', LITECOIN, [
        'opens on the Actions tab, first and selected, with the actions as one ActionList',
        'lists the explorer links first as "View on" rows that open in a new tab',
    ]),
    ...pins('test/unit/components/settingsFormsStability.test.jsx', LITECOIN, [
        'lists each network with its fee speed as the row value',
        'opens a network page with its fee controls, Back returns, and a saved choice shows in the row',
    ]),
    ...pins('test/unit/routes/OrderDetail.test.jsx', HIDDEN_VIEW, [
        'shows Actions first and chosen, every action one ActionList row',
    ]),
    ...pins('test/unit/routes/OrderDetail.test.jsx', EXPLORERS, [
        'holds the price, fills, expiry and transaction under Details',
    ]),
    ...pins('test/unit/routes/Settings.inlineGroups.test.jsx', PARITY_H15, [
        'lays out the drawn rows; the five forms open pages',
        'opens the Export contacts page from its chevron row and downloads the chosen format',
        'keeps Export disabled when the address book is empty',
        'opens the file picker when the Import contacts row is tapped',
        'imports contacts from a picked file behind the replace confirmation',
        'toggles Labels survive restore on its row',
        'greys the event switches until notifications are allowed',
        'privacy-labels opens Backup and Recovery at its row',
    ]),
    ...pins('test/unit/routes/Send.flow.test.jsx', PARITY_H6, [
        'shows deep-link text as text on the compose form and requires review before action',
    ]),
    ...pins('test/unit/routes/CrossChainOrderForm.test.jsx', PARITY_H10, [
        'clears stale values when an order side changes asset kind',
    ]),
    ...pins('test/unit/components/NetworkFilter.test.jsx', LITECOIN, [
        'ListFilterPopover keeps its panel open under the list and reports the pick',
        'keeps Contacts and Dispensers filters on one line at 411px',
        'draws no All networks text when announceNetworkCount is true',
        'opens the network list and reports a chosen network',
        'opens from the keyboard',
    ]),
    ...pins('test/unit/routes/CallbackForm.test.jsx', LITECOIN, [
        'keeps Network editable after a token pick and clears the token on a chain change',
    ]),
    ...pins('test/unit/routes/PublishFileForm.render.test.jsx', LITECOIN, [
        'picks an owned token from the standard token picker',
    ]),
    ...pins('test/unit/components/TestNetworksPages.test.jsx', LITECOIN, [
        'activates at once with no password field while the signer is pooled',
        'falls back to the password in place when the pool emptied after the page read it',
    ]),
    ...pins('test/unit/routes/bridgeMoveForm.test.js', LITECOIN, [
        'explains when the wallet has another network but no address on the only supported destination',
    ]),
    ...pins('test/unit/routes/TokenPicker.behavior.test.jsx', LITECOIN, [
        'hides known zero balances for Send but keeps them available for Receive',
        'collapses zero balances when the small-balance setting is enabled',
        'uses the chain filter for held balances and Receive platform discovery',
        'retries balance and platform-search failures',
    ]),
    ...pins('test/unit/shellRouteParity.test.js', PARITY_W1, [
        'routes every shell token creation entry through the template wizard',
        'keeps reachable unlocked views aligned or explicitly shell-only',
        'keeps shared component props aligned or explicitly shell-only',
        'wires shared TokenDetail actions in every shell',
    ]),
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
    // Record the pins from the 2026-12-01 full-suite classification.
    ...pins('test/unit/approval/connectApprovalChains.test.jsx', LITECOIN, [
        "puts the two permission lines under Accounts and shows one row per coin family",
    ]),
    ...pins('test/unit/background/broadcastQueueTwoPhaseReveal.test.js', PROTOCOL_SOURCE, [
        "rebuilds commit and reveal as one entry and sends both in order",
    ]),
    ...pins('test/unit/background/customChainsRestoreReconcile.test.js', LITECOIN, [
        "reports a bundled client dropped by a restored endpoint override",
    ]),
    ...pins('test/unit/background/endpointOverridesNetworkEvent.test.js', LITECOIN, [
        "reports the chain whose endpoint moved, and publishes no network event",
        "still saves when the follow-up hook throws",
    ]),
    ...pins('test/unit/background/endpointOverridesWiring.test.js', LITECOIN, [
        "applies a settings.update that carries sdkEndpoints",
        "adopts an already-persisted override without waiting for an edit",
        "leaves live instances in place when a save does not touch endpoints",
    ]),
    ...pins('test/unit/background/pricesFiatFetch.test.js', PRICE_SOURCES, [
        "accepts the lookup's oracle, market, price-history and CoinGecko URLs",
        "fetches an allowed URL and returns its JSON",
        "passes an HTTP error status back without a body",
        "aborts a stalled request after eight seconds",
    ]),
    ...pins('test/unit/bridge/dapp-event-audit.test.js', LITECOIN, [
        "emits one granted chain on a real network change and stays silent on repeats",
    ]),
    ...pins('test/unit/bridge/sign-in-real-signing.test.js', LITECOIN, [
        "test/unit/bridge/sign-in-real-signing.test.js",
    ]),
    ...pins('test/unit/chainRegistrySync.test.js', LITECOIN, [
        "the committed fingerprint matches the bundled descriptors",
    ]),
    ...pins('test/unit/commandPalette/walletMenuSurface.test.jsx', HIDDEN_VIEW, [
        "groups set matches as Menu, In Settings, then In All actions",
    ]),
    ...pins('test/unit/components/HardwareWalletDetails.addNetwork.test.jsx', LITECOIN, [
        "offers Account 2 every network it lacks",
        "offers only what the vendor signs on the wallet's network setting: a Trezor on Testnet has no Dogecoin",
    ]),
    ...pins('test/unit/components/HomeTabs.availability.test.jsx', HIDDEN_VIEW, [
        "shows one actionable first-funding state for an empty wallet",
    ]),
    ...pins('test/unit/components/NetworkStatusIndicator.test.jsx', LITECOIN, [
        "keeps repeated network rows uniquely keyed",
    ]),
    ...pins('test/unit/components/PortfolioChart.partialHistory.test.jsx', LITECOIN, [
        "retries only Bitcoin after 2 s, 4 s, and 8 s, then stops",
        "names a missing coin by its display name beneath the chart",
    ]),
    ...pins('test/unit/components/PriceAlertsSection.reads.test.jsx', LITECOIN, [
        "reads the alerts once and prices the distinct assets once, at 2 alerts and at 40",
    ]),
    ...pins('test/unit/components/QueuedBroadcastBanner.chainLabel.test.jsx', LITECOIN, [
        "does not render the coin, network kind, or raw chain id as text",
    ]),
    ...pins('test/unit/components/TestNetworksPages.test.jsx', LITECOIN, [
        "lists only the inactive built-in regtest networks, with no group header",
        "asks for the password in place and names a wrong one",
        "makes a descriptor the registry accepts from litecoin-regtest",
    ]),
    ...pins('test/unit/components/TickerIcon.test.jsx', BRANDING, [
        "test/unit/components/TickerIcon.test.jsx",
    ]),
    ...pins('test/unit/components/balanceRows-unavailable.test.jsx', LITECOIN, [
        "a failure on one chain leaves another chain clean",
    ]),
    ...pins('test/unit/components/composeMessageSendPath.test.jsx', LITECOIN, [
        "follows the active address of the delivery network the user switches to",
    ]),
    ...pins('test/unit/components/settingsFormsStability.test.jsx', LITECOIN, [
        "does not repeat the fee strategy purpose across the coin cards",
    ]),
    ...pins('test/unit/components/settingsPseudoLocaleCopy.test.jsx', HUB_SYNC, [
        "the registry refresh status line is translated",
    ]),
    ...pins('test/unit/desktop/appUserModelId.test.js', BRANDING, [
        "is the appId the installer stamps on the shortcuts",
        "is claimed on a Windows desktop install",
    ]),
    ...pins('test/unit/desktop/deepLinkPathStyleChain.test.js', LITECOIN, [
        "routes a registered chain with a destination on that chain",
        "pays on the one chain its address belongs to",
    ]),
    ...pins('test/unit/desktop/desktopPresentation.test.js', BRANDING, [
        "keeps the native About panel and window title on the wallet identity",
    ]),
    ...pins('test/unit/flows/activateChain.hardwareAddNetwork.test.js', LITECOIN, [
        "fills the network into that one account at its own number and records the network identity",
        "keeps the identity a network was first read with when another account adds it later",
        "answers another open app as a wait, writing no address and no identity",
        "refuses an account of another wallet before writing anything",
        "fills the network into the one account, with no identities (a Trezor has one device id)",
    ]),
    ...pins('test/unit/flows/adsPlanHelper.test.js', LITECOIN, [
        "keeps the $5 default payout above dust at the e2e fixture prices",
        "pays nothing while another pending send holds the claim on the queue",
    ]),
    ...pins('test/unit/flows/biometricUnlockBranches.test.js', BRANDING, [
        "registers, unlocks, and clears a PRF credential",
    ]),
    ...pins('test/unit/flows/createAccount.ledgerApps.test.js', LITECOIN, [
        "keeps the network the open app reads and leaves the others waiting",
        "records the identity of the network it read, through the signer list",
        "sorts the refusal from its message alone, as it crosses a signer port",
        "sorts it through the real RemoteSigner the extension and desktop hosts use",
        "fails with the wrong-app refusal when the open app serves none of the networks, and writes nothing",
        "still fails at once on any other device error",
    ]),
    ...pins('test/unit/flows/demoCapture.test.js', DEMO_DATA, [
        "prices the 10,000 DOGE regtest holding at $0.08 per coin",
    ]),
    ...pins('test/unit/flows/feeUnitResolver.test.js', LITECOIN, [
        "follows feeStrategy.unit, not the coin name",
        "a bundled-coin descriptor re-declared as sats-per-kbyte converts per-kB end to end",
        "provides each chain family confirmation times and display-unit relay floor",
    ]),
    ...pins('test/unit/flows/hardwareWallet.test.js', LITECOIN, [
        "saves a seedless wallet with its signer, accounts and addresses",
        "stores a null firmware version when none is reported",
        "waits for settings writes already queued before persisting the wallet graph",
        "does not rewrite settings when all hardware-wallet chain fees are already seeded",
        "accepts testnet accounts and lands a fresh vault on testnet",
        "refuses a chain the device cannot sign, and writes nothing",
        "refuses a name another wallet already has",
        "refuses a device already connected as a hardware wallet",
        "unlockWalletRecord, unlockWallet and withUnlocked throw the typed error, password or not",
        "SignerPool.populate lists it as hardware and never unlocks it",
        "createAccount refuses without the device and derives through it on supported chains",
        "activateChain seeds the chain but skips the address step without the device",
        "activateChain skips a chain the device cannot sign and derives one it can",
        "address discovery skips it, with or without a signer",
        "a network switch derives nothing for it (no pooled signer)",
        "label sync refuses to publish and skips the restore search",
        "phrase, private key, phrase check and backup readers refuse it",
        "address, signing and send flows name the hardware wallet instead of asking for a password",
    ]),
    ...pins('test/unit/flows/lastUsedChainPersistence.test.js', LITECOIN, [
        "one slot per network, each written by its own patch, both readable back",
        "a later write on the same network replaces only that slot",
        "the reader follows the active network, not the most recent write",
    ]),
    ...pins('test/unit/flows/persistHdWalletSettingsQueue.test.js', LITECOIN, [
        "keeps an ADS step that lands while the rollback is in flight",
        "removes the chain entries it seeded and keeps the ones that were already there",
    ]),
    ...pins('test/unit/flows/queuedTwoPhaseReveal.test.js', BROADCAST_SOURCE, [
        "a crash before the commit reached a node resumes with the commit and then the reveal",
        "a crash after the commit broadcast resumes with the commit and then the reveal",
    ]),
    ...pins('test/unit/flows/seedSettings.test.js', LITECOIN, [
        "seeds fee entries with null preference fields and leaves donations wallet-wide",
        "DOGE resolves rbfByDefault false, BTC/LTC true, all strategy normal",
        "a stored rbfByDefault true is capped on a chain without RBF support",
    ]),
    ...pins('test/unit/flows/settingsConcurrentUpdates.test.js', LITECOIN, [
        "ensureSettings and an ADS step both land when started together: ADS first",
        "ensureSettings and an ADS step both land when started together: seeding first",
        "activateChain and an ADS step both land when started together",
        "wallet setup rollback removes only unchanged entries it seeded",
    ]),
    ...pins('test/unit/flows/wifImportPreview.test.js', LITECOIN, [
        "matches the address stored by importSingleWif for litecoin-mainnet p2sh-p2wpkh",
        "returns null for incomplete, invalid and wrong-network keys",
    ]),
    ...pins('test/unit/guards/labelCaseAndIcons.test.js', SERVERS, [
        "every PageHeader title and Button label is Title Case",
    ]),
    ...pins('test/unit/hooks/hookLifecycle.test.jsx', BRANDING, [
        "restores the title when document-title ownership ends",
    ]),
    ...pins('test/unit/hooks/useDocumentTitle.test.jsx', BRANDING, [
        "maps session and route state to stable page titles",
        "titles a route with its heading in Title Case",
        "titles an onboarding step with the heading the step shows",
        "updates the document when the route changes",
        "does not expose dynamic values or unknown route text",
        "titles screens with the heading the screen shows",
        "titles a sub-screen of Settings with its own heading",
        "follows the sub-screen the view reports and falls back when it leaves",
        "writes the Settings title once when a sub-page goes back",
        "converges on a Settings panel title without a stale title between",
    ]),
    ...pins('test/unit/hooks/useReachability.polling.test.jsx', LITECOIN, [
        "shares one read across mounts and keeps the documented interval",
        "does not read while hidden and catches up when visible",
    ]),
    ...pins('test/unit/hooks/useReachability.test.jsx', LITECOIN, [
        "probes for real, once, as soon as the vault hands over the chain set",
        "reports a genuine outage, with the per-chain evidence behind it",
        "never lets a slower older probe overwrite the current verdict",
        "still splits on NUL, so ids survive the round trip whole",
        "starts a later hook from the verdict an earlier hook already published",
    ]),
    ...pins('test/unit/i18n.test.js', SERVERS, [
        "keeps English keys synchronized with package source",
    ]),
    ...pins('test/unit/mobile/addUiTestTargetScript.test.js', BRANDING, [
        "creates the UI-test target, sorted sources, dependency, and both schemes",
    ]),
    ...pins('test/unit/mobile/watchEntitlements.test.js', BRANDING, [
        "packages/mobile/ios/App/WatchApp/WatchApp.entitlements contains only the shared watch app group",
        "packages/mobile/ios/App/WatchWidgets/WatchWidgets.entitlements contains only the shared watch app group",
    ]),
    ...pins('test/unit/mobile/watchPairInstallScript.test.js', BRANDING, [
        "keeps its bundle ids aligned with the phone and watch targets",
    ]),
    ...pins('test/unit/mobile/wearCapabilities.test.js', BRANDING, [
        "declares the watch capability and app name",
    ]),
    ...pins('test/unit/mobile/wireAudit.test.js', PRICE_SOURCES, [
        "contacts exactly the hosts the store forms disclose",
    ]),
    ...pins('test/unit/popup/App.documentTitle.test.jsx', BRANDING, [
        "titles the side panel with the onboarding screen it shows",
        "titles the side panel on the unlock screen",
    ]),
    ...pins('test/unit/popup/popupSize.test.js', BRANDING, [
        "replaces the boot screen with the danger notice, details and both actions",
    ]),
    ...pins('test/unit/registry/coinTicker.test.js', LITECOIN, [
        "mainnet/testnet explorer bases carry NO coin segment",
        "preserves bundled external explorer coverage by network",
    ]),
    ...pins('test/unit/registry/defaultOnboardingChains.test.js', LITECOIN, [
        "is today's three mainnets, bitcoin first (the import flow opens on the first)",
    ]),
    ...pins('test/unit/registry/index.edgeBranches.test.js', LITECOIN, [
        "supports empty registries and all lookup projections",
    ]),
    ...pins('test/unit/registry/protocolAddresses.test.js', LITECOIN, [
        "covers the synchronized descriptors without changing their shape",
    ]),
    ...pins('test/unit/registry/testnetHubDefault.test.js', LITECOIN, [
        "ships testnet descriptors without a default hub",
    ]),
    ...pins('test/unit/registry/validate-derivation-paths.test.js', LITECOIN, [
        "rejects a litecoin descriptor filing a segwit 84 purpose under p2pkh",
    ]),
    ...pins('test/unit/registry/validate-endpoint-scheme.test.js', LITECOIN, [
        "addCustomChain rejects litecoin and dogecoin mainnet clones under another id",
    ]),
    ...pins('test/unit/registry/vmSurfaceReach.test.js', LITECOIN, [
        "advertises DEPLOY on the Litecoin and Dogecoin chains, not just Bitcoin",
    ]),
    ...pins('test/unit/routes/ActionDetail.explorerLogos.test.jsx', EXPLORERS, [
        "draws each Action detail explorer row with its own logo and no remote image",
    ]),
    ...pins('test/unit/routes/ActionDetail.pending.test.jsx', LITECOIN, [
        "uses plain labels, translated action codes, no copy buttons, and explorer links",
    ]),
    ...pins('test/unit/routes/AddressDetail.test.jsx', EXPLORERS, [
        "offers the approved rows in order on the active address, with no Set active",
    ]),
    ...pins('test/unit/routes/AirdropForm.chainSwitchSource.test.jsx', LITECOIN, [
        "re-defaults the source when the Network field retargets the form",
        "re-defaults the source when the TOKEN picker retargets the form",
    ]),
    ...pins('test/unit/routes/AssetDetail.followups.test.jsx', BRANDING, [
        "is \"Token\" in the route registry and the window title before an asset names it",
        "names the asset in the window title on both routes",
    ]),
    ...pins('test/unit/routes/ChooseAssetPicker.filter.test.jsx', LITECOIN, [
        "lists only the assets whose name matches the typed text",
    ]),
    ...pins('test/unit/routes/ContactsList.addresses.test.jsx', LITECOIN, [
        "copies the card's address",
        "opens Send with this address in To and its network chosen",
    ]),
    ...pins('test/unit/routes/ContactsList.audit.test.jsx', LITECOIN, [
        "stores an ambiguous valid address under the chain the user selects",
        "shares only a contact name and its labelled addresses",
    ]),
    ...pins('test/unit/routes/ContactsList.chainDetect.test.jsx', LITECOIN, [
        "trusts a stored chain over re-detection",
    ]),
    ...pins('test/unit/routes/ControllerBindForm.sourceSelection.test.jsx', LITECOIN, [
        "skips a default chain that has no eligible address",
    ]),
    ...pins('test/unit/routes/CrossChainOrderForm.test.jsx', LITECOIN, [
        "re-resolves the receiver when the get network changes, and keeps a typed one",
        "reformats the give amount when its token changes and clears assets when a network changes",
        "resets to the new chain's default when the You get chain changes",
    ]),
    ...pins('test/unit/routes/DispenserDetail.fiatPricing.test.jsx', LITECOIN, [
        "shows the network fee in the selected currency",
    ]),
    ...pins('test/unit/routes/GiveGetQuick.networkFromAsset.test.jsx', LITECOIN, [
        "show the asset icon and ticker with no network text or network control",
    ]),
    ...pins('test/unit/routes/History.crossChainLinkPeer.test.jsx', HIDDEN_VIEW, [
        "BTC STAKE #320 and DOGE STAKE #1793 both carry the link, sharing linkActionIndex",
        "does not crash and grows no phantom peer badge when the wallet holds no address on the peer chain",
        "a LINK broadcast on both chains: each side keeps its own record (BTC first)",
        "a LINK broadcast on both chains: each side keeps its own record (DOGE first)",
        "drops a same-chain linked pair from Cross-chain only and keeps a real crossing",
    ]),
    ...pins('test/unit/routes/History.pendingDetail.test.jsx', LITECOIN, [
        "swaps an explorer favicon that fails to load for the explorer initial",
        "offers Speed up on an eligible pending entry when the shell can replace it",
        "runs Cancel from its danger row into the cancel confirmation",
        "retains RBF availability when a local record merges with its mempool row",
        "shows the old fee, new fee, and added cost before broadcasting",
        "plainly reports a send that confirms after fee review",
    ]),
    ...pins('test/unit/routes/Home.activeWallet.test.jsx', LITECOIN, [
        "shows only the active wallet cache while its fresh balances load",
    ]),
    ...pins('test/unit/routes/Home.defi.test.jsx', DEMO_DATA, [
        "renders sample orders and swaps through the same Home list",
    ]),
    ...pins('test/unit/routes/Home.demoSourceParity.test.jsx', HIDDEN_VIEW, [
        "answers every sample Home position read without explorer reads",
    ]),
    ...pins('test/unit/routes/Home.rateLimit.test.jsx', LITECOIN, [
        "keeps saved funded balances and marks them stale when refresh fails",
    ]),
    ...pins('test/unit/routes/ImportWallet.networkPicker.test.jsx', LITECOIN, [
        "lists each WIF coin family once with its coin icon",
        "lists exactly the registry networks for litecoin with icons",
    ]),
    ...pins('test/unit/routes/MarketView.headerFilter.test.jsx', EXPLORERS, [
        "puts the filter, then open-on-explorer, in the page header",
    ]),
    ...pins('test/unit/routes/PairSignerForm.ledgerApps.test.jsx', LITECOIN, [
        "a network read late is read at every account number asked for so far",
    ]),
    ...pins('test/unit/routes/ParallelComposer.confirm.test.jsx', LITECOIN, [
        "names an action refused on the row's chain by its display label, not its wire code",
    ]),
    ...pins('test/unit/routes/PaymentRequest.roundTrip.test.jsx', LITECOIN, [
        "covers each bundled chain and network",
    ]),
    ...pins('test/unit/routes/PsbtSignForm.inputHandling.test.jsx', LITECOIN, [
        "rejects a PSBT parsed on another network when this wallet owns no inputs",
    ]),
    ...pins('test/unit/routes/Receive.demoNetwork.test.jsx', LITECOIN, [
        "test/unit/routes/Receive.demoNetwork.test.jsx",
    ]),
    ...pins('test/unit/routes/Receive.keyboard.test.jsx', LITECOIN, [
        "selects a chain and token without leaving the keyboard",
    ]),
    ...pins('test/unit/routes/Receive.qrToasts.test.jsx', BRANDING, [
        "shares a title and text carrying the exact payment link when Web Share is available",
    ]),
    ...pins('test/unit/routes/ScanRoute.results.test.jsx', LITECOIN, [
        "routes 'Litecoin URI' to its destination",
        "routes 'BIP21-style xchain URI' to its destination",
        "routes 'plain Litecoin address' to its destination",
    ]),
    ...pins('test/unit/routes/Send.chainDefault.test.jsx', LITECOIN, [
        "a token selected on another chain switches Send from the last-used chain",
    ]),
    ...pins('test/unit/routes/Send.dustGuard.test.jsx', LITECOIN, [
        "uses litecoin's own floor, not Bitcoin's",
    ]),
    ...pins('test/unit/routes/Settings.groupRows.test.jsx', SERVERS, [
        "lays Network and Fees out as one card",
    ]),
    ...pins('test/unit/routes/SharedListDirectory.test.jsx', LITECOIN, [
        "names every failed chain in one notice and shows no empty state beside it",
    ]),
    ...pins('test/unit/routes/StakeForm.pageTitle.test.jsx', BRANDING, [
        "opens stake-form titled stake2 on its preset action",
        "opens staking-unstake titled unstake2 on its preset action",
        "opens staking-claim titled claim-rewards2 on its preset action",
        "opens staking-delegate titled delegate2 on its preset action",
        "opens staking-revoke titled revoke2 on its preset action",
        "follows the Action field to stake-form2 after a change",
        "follows the Action field to staking-unstake2 after a change",
        "follows the Action field to staking-claim2 after a change",
        "follows the Action field to staking-delegate2 after a change",
        "follows the Action field to staking-revoke2 after a change",
    ]),
    ...pins('test/unit/routes/SweepForm.formErrors.test.jsx', LITECOIN, [
        "does not let an older chain preview replace the current source preview",
    ]),
    ...pins('test/unit/routes/TokenDetail.holdersActions.test.jsx', HIDDEN_VIEW, [
        "renders Send, Receive and Exchange rows in order and invokes the routes",
    ]),
    ...pins('test/unit/routes/TokenDetail.loadError.test.jsx', HIDDEN_VIEW, [
        "keeps Manage when the owner was already resolved",
        "shows no notice when the read succeeds",
    ]),
    ...pins('test/unit/routes/TokenDetail.manageToken.test.jsx', HIDDEN_VIEW, [
        "renders and navigates for the issuing wallet",
    ]),
    ...pins('test/unit/routes/TokenDetail.marketView.test.jsx', HIDDEN_VIEW, [
        "opens the selected asset market even when the balance is zero",
    ]),
    ...pins('test/unit/routes/TokenDetail.supplyChart.test.jsx', HIDDEN_VIEW, [
        "opens trading regardless of whether the current balance is zero",
    ]),
    ...pins('test/unit/routes/TokenPicker.behavior.test.jsx', LITECOIN, [
        "shows persisted pins first and exposes an accessible persistent toggle",
        "sorts held assets before zero-balance assets for Receive",
        "applies the current search before Enter chooses a chain",
    ]),
    ...pins('test/unit/routes/TokenPicker.slowChain.test.jsx', LITECOIN, [
        "adds one note for the slow chain after the bounded wait and lists it when it answers",
    ]),
    ...pins('test/unit/routes/TokenWizard.parentPicker.test.jsx', LITECOIN, [
        "lists only the tokens this wallet owns, on every network, and filters them",
        "fills the field from a pick and moves Network and From to the owner",
    ]),
    ...pins('test/unit/routes/UnbindForm.test.jsx', HIDDEN_VIEW, [
        "has a palette command that opens the form",
    ]),
    ...pins('test/unit/routes/actionFormChainDefault.test.jsx', LITECOIN, [
        "a successful submit on Litecoin writes Litecoin as the last-used mainnet chain",
    ]),
    ...pins('test/unit/routes/bridgeRouteReachability.test.jsx', HIDDEN_VIEW, [
        "the shared menu renders both catalogue entries and fires the right one",
        "drops each one when its shell does not arm it",
        "navigates to each view, ungated",
        "is findable by the words a user types",
        "opens the bridge-settings form for the token in hand",
    ]),
    ...pins('test/unit/routes/emptyAddressAffordances.test.jsx', HIDDEN_VIEW, [
        "offers one funding state with address generation and optional buying",
    ]),
    ...pins('test/unit/routes/emptyAddressAffordances.test.jsx', LITECOIN, [
        "unions the occupied chains with the ones active on the network",
        "lists chains the account does not occupy yet",
    ]),
    ...pins('test/unit/routes/importWifFormResiduals.test.jsx', LITECOIN, [
        "derives the hint from the descriptor, so every chain agrees with itself",
    ]),
    ...pins('test/unit/routes/mainScreens.accessibleNames.test.jsx', LITECOIN, [
        "names every button and resolves visible copy on Send",
    ]),
    ...pins('test/unit/routes/miscFormsChainDefault.test.jsx', LITECOIN, [
        "a network sent by ReceivePicker prefill still wins over the last-used network",
    ]),
    ...pins('test/unit/routes/oracleFormChainPicker.test.jsx', LITECOIN, [
        "publishes on the picked chain, with that chain's coin and address",
        "re-reads the feed and consumer lists for the newly picked chain",
    ]),
    ...pins('test/unit/routes/pageHeaderTitleAndBackOnly.test.jsx', LITECOIN, [
        "narrows the conversations to the network picked in the filter panel",
    ]),
    ...pins('test/unit/routes/primaryActionValidation.test.jsx', LITECOIN, [
        "CrossChainOrderForm uses give terminology for the first order leg",
    ]),
    ...pins('test/unit/routes/settingsDocumentTitle.test.jsx', BRANDING, [
        "reads Settings on the section list",
        "titles the display-tokens sub-screen with the heading it shows",
        "titles the keyboard sub-screen with the heading it shows",
        "titles the backup sub-screen with the heading it shows",
        "titles the fees sub-screen with the heading it shows",
        "titles the about sub-screen with the heading it shows",
        "goes back to Settings when the sub-screen closes",
    ]),
    ...pins('test/unit/routes/settingsDocumentTitle.test.jsx', SERVERS, [
        "titles the network-endpoints sub-screen with the heading it shows",
    ]),
    ...pins('test/unit/routes/walkStrings.i18n.test.js', HIDDEN_VIEW, [
        "builds the My dispensers action label in the active locale",
    ]),
    ...pins('test/unit/sdk/SDKRegistry.test.js', LITECOIN, [
        "returns distinct instances per chain",
        "honours networkOptions overrides, merged over the defaults",
        "joins the default port into the endpoint the factory receives",
        "applies a saved custom endpoint to the next SDK instance",
        "leaves other chains and their live instances alone",
        "is a no-op when the effective endpoints did not move",
        "reverts to the descriptor default when the override is reset",
        "ignores port-stripped values left behind by the old editor",
        "drops blank fields, non-custom entries and unknown chains",
    ]),
    ...pins('test/unit/sdk/SDKRegistryMessagingPubkeyBinding.test.js', LITECOIN, [
        "shadows only the created instance messaging utility",
        "leaves ECIES decryption unchanged and performs no sender-key lookup",
    ]),
    ...pins('test/unit/sdk/messageSigningRoundTrip.test.js', LITECOIN, [
        "round trips plain text and rejects altered claims",
        "round trips unicode and multiple lines and rejects altered claims",
    ]),
    ...pins('test/unit/sdk/sdkDeepImports.test.js', FORK_TEST, [
        "every deep SDK specifier written in this repo is registered and resolvable",
    ]),
    ...pins('test/unit/settings/NetworkEndpointsSection.u63.test.jsx', SERVERS, [
        "draws registry refresh as a full list row with an icon and chevron",
    ]),
    ...pins('test/unit/settings/networkFeesPages.layout.test.jsx', LITECOIN, [
        "lists the networks with their speeds and no Active networks heading",
    ]),
    ...pins('test/unit/shared/actionEntries.test.js', HIDDEN_VIEW, [
        "renders an entry only when its handler is a function",
        "drops a non-function handler rather than trusting truthiness",
        "keeps the declared order and wires each handler to its own entry",
        "offers Trezor only to a host that pairs one",
        "defaults to no Trezor, so an undeclared host cannot over-promise",
        "varies no copy but the one capability line",
    ]),
    ...pins('test/unit/shared/chainSelection.test.js', LITECOIN, [
        "keys the slot by the chain's own network",
        "writes the patch through messaging.updateSettings",
    ]),
    ...pins('test/unit/shells/hw-add-network-bridges.test.js', LITECOIN, [
        "reads the network through the open app into that one account and records its identity",
        "answers another open app as a wait the page can show with Try again",
        "Add account answers the networks left waiting for their app",
        "useHardwareReconnect gives the session the shell's signer list to read the record again, so the sign goes through",
    ]),
    ...pins('test/unit/signers-ledger/LedgerSigner.test.js', LITECOIN, [
        "litecoin-mainnet: coinTypeFor matches the litecoin-mainnet descriptor's coin-type slot",
    ]),
    ...pins('test/unit/signers-trezor/TrezorSigner.test.js', LITECOIN, [
        "ltc: coinTypeFor matches the litecoin-mainnet descriptor's coin-type slot",
    ]),
    ...pins('test/unit/signers/hd-derivation-parity.test.js', LITECOIN, [
        "LedgerSigner derives litecoin-mainnet at the exact descriptor path",
        "TrezorSigner derives litecoin-mainnet at the exact descriptor path",
        "TrezorSigner derives litecoin-testnet at the native 1' path",
    ]),
    ...pins('test/unit/signers/hw-add-network-read.test.js', LITECOIN, [
        "still checks a network that has an identity, on a read too: another Ledger is refused",
        "a read of a network with no identity re-reads the record first, and is checked when the host holds one",
        "never reuses a device taken unchecked for a read to sign: the sign opens it again",
        "re-reads the record first and signs against the identity it holds, with no failure shown",
        "refuses another Ledger once the re-read record names the network",
        "with no newer record, takes the add-network read at the key it signs with, records it, then signs",
        "a sign whose app is not open still names the app it needs",
    ]),
    ...pins('test/unit/signers/hw-test-networks.test.js', LITECOIN, [
        "test/unit/signers/hw-test-networks.test.js",
    ]),
    ...pins('test/unit/ui/ChainBadge.test.jsx', LITECOIN, [
        "keeps the icon-only rendering explicit with showName={false}",
    ]),
    ...pins('test/unit/ui/NetworkField.test.jsx', LITECOIN, [
        "opens one icon row per offered network, picks a network, and closes",
    ]),
    ...pins('test/unit/ui/TokenDetail.quickActionsRow.test.js', HIDDEN_VIEW, [
        "opens Exchange with the selected asset",
        "lists Manage token when the shell wires it and leaves authorization to the forms",
        "draws a registry Destroy row in the danger tone",
        "keeps the Send, Receive and Exchange rows for a native coin",
    ]),
    ...pins('test/unit/ui/qrScannerNative.test.jsx', BRANDING, [
        "says how to turn the camera on when access is denied",
    ]),
    ...pins('test/unit/uri/bip21PaymentRequest.test.js', LITECOIN, [
        "covers BTC, LTC, and DOGE on every bundled network",
    ]),
    ...pins('test/unit/uri/linkRouteParams.test.js', LITECOIN, [
        "opens Send for a valid address",
    ]),
    ...pins('test/unit/uriIntentMapping.test.js', LITECOIN, [
        "routes litecoin payment links to Send with every supported field",
    ]),
    ...pins('test/unit/utils/explorerLinks.test.js', EXPLORERS, [
        "builds the configured bitcoin-mainnet transaction page",
        "builds the configured bitcoin-mainnet address page",
        "builds the configured bitcoin-mainnet block page",
        "builds the configured bitcoin-testnet transaction page",
        "builds the configured bitcoin-testnet address page",
        "builds the configured bitcoin-testnet block page",
        "builds the configured bitcoin-regtest transaction page",
        "builds the configured bitcoin-regtest address page",
        "builds the configured bitcoin-regtest block page",
        "builds the configured litecoin-mainnet transaction page",
        "builds the configured litecoin-mainnet address page",
        "builds the configured litecoin-mainnet block page",
        "builds the configured litecoin-testnet transaction page",
        "builds the configured litecoin-testnet address page",
        "builds the configured litecoin-testnet block page",
        "builds the configured litecoin-regtest transaction page",
        "builds the configured litecoin-regtest address page",
        "builds the configured litecoin-regtest block page",
        "builds the configured dogecoin-mainnet transaction page",
        "builds the configured dogecoin-mainnet address page",
        "builds the configured dogecoin-mainnet block page",
        "builds the configured dogecoin-testnet transaction page",
        "builds the configured dogecoin-testnet address page",
        "builds the configured dogecoin-testnet block page",
        "builds the configured dogecoin-regtest transaction page",
        "builds the configured dogecoin-regtest address page",
        "builds the configured dogecoin-regtest block page",
        "isolates the bitcoin-mainnet endpoint override for transaction pages",
        "isolates the bitcoin-mainnet endpoint override for address pages",
        "isolates the bitcoin-mainnet endpoint override for block pages",
        "isolates the bitcoin-testnet endpoint override for transaction pages",
        "isolates the bitcoin-testnet endpoint override for address pages",
        "isolates the bitcoin-testnet endpoint override for block pages",
        "isolates the bitcoin-regtest endpoint override for transaction pages",
        "isolates the bitcoin-regtest endpoint override for address pages",
        "isolates the bitcoin-regtest endpoint override for block pages",
        "isolates the litecoin-mainnet endpoint override for transaction pages",
        "isolates the litecoin-mainnet endpoint override for address pages",
        "isolates the litecoin-mainnet endpoint override for block pages",
        "isolates the litecoin-testnet endpoint override for transaction pages",
        "isolates the litecoin-testnet endpoint override for address pages",
        "isolates the litecoin-testnet endpoint override for block pages",
        "isolates the litecoin-regtest endpoint override for transaction pages",
        "isolates the litecoin-regtest endpoint override for address pages",
        "isolates the litecoin-regtest endpoint override for block pages",
        "isolates the dogecoin-mainnet endpoint override for transaction pages",
        "isolates the dogecoin-mainnet endpoint override for address pages",
        "isolates the dogecoin-mainnet endpoint override for block pages",
        "isolates the dogecoin-testnet endpoint override for transaction pages",
        "isolates the dogecoin-testnet endpoint override for address pages",
        "isolates the dogecoin-testnet endpoint override for block pages",
        "isolates the dogecoin-regtest endpoint override for transaction pages",
        "isolates the dogecoin-regtest endpoint override for address pages",
        "isolates the dogecoin-regtest endpoint override for block pages",
        "builds the dogecoin-regtest token route",
        "builds the bitcoin-regtest dispenser route",
        "builds the litecoin-mainnet action route",
        "honours a custom explorer endpoint from Settings",
        "refuses a non-HTTP custom explorer endpoint: javascript:alert(1)",
        "refuses a non-HTTP custom explorer endpoint: data:text/html,explorer",
    ]),
    ...pins('test/unit/utils/transactionReceipt.test.js', EXPLORERS, [
        "uses the bitcoin-mainnet transaction route",
        "uses the bitcoin-testnet transaction route",
        "uses the bitcoin-regtest transaction route",
        "uses the litecoin-mainnet transaction route",
        "uses the litecoin-testnet transaction route",
        "uses the litecoin-regtest transaction route",
        "uses the dogecoin-mainnet transaction route",
        "uses the dogecoin-testnet transaction route",
        "uses the dogecoin-regtest transaction route",
    ]),
    ...pins('test/unit/utils/transactionReceipt.test.js', LITECOIN, [
        "shares only the selected receipt fields",
    ]),
    ...pins('test/unit/watch/buildWatchReceive.test.js', LITECOIN, [
        "builds one grouped receive entry and matching URI matrix per active chain",
    ]),
    ...pins('test/unit/watch/receiveFixture.test.js', LITECOIN, [
        "rebuilds byte-identically",
        "pins chain order, registry labels, grouped addresses and varied QR sizes",
    ]),
    ...pins('test/unit/web/linkHandoffModel.test.js', BRANDING, [
        "builds the hand-off model for xchain:BTC/send?to=bc1qexample&amount=1",
        "builds the hand-off model for xchain:BTC/receive?amount=2",
        "builds the hand-off model for xchain:BTC/execute?data=00",
        "builds the hand-off model for xchain:request?v=1&req=example",
    ]),
    ...pins('test/unit/web/unlockDerivesOnce.test.js', DISABLED_WATCHERS, [
        "defers notification price and history watchers until idle",
    ]),
    ...pins('test/unit/routes/AssetDetail.followups.test.jsx', HIDDEN_VIEW, [
        "lock Destroy, Dispenser and Airdrop with the balance reason when none is held",
        "leave them open with a balance or while the balance is unknown",
        "lock only Destroy with the destroy-policy reason, after the watch-only and balance reasons",
        "show the reason on the page opened from My Tokens with none held",
    ]),
    ...pins('test/unit/aboutReleaseSignatures.test.jsx', BRANDING, [
        'points at an absolute URL a browser can open',
    ]),
    ...pins('test/unit/components/AboutSection.licenseLink.test.jsx', BRANDING, [
        'is an external anchor row to the license file',
    ]),
    ...pins('test/unit/components/AboutSection.stability.test.jsx', BRANDING, [
        'opens the license externally and renders no document content',
        'opens the repository issue form without wallet data in the URL',
    ]),
    ...pins('test/unit/components/ContractConsentPanel.test.jsx', BRANDING, [
        'lists plain-language verbs and the fee cap for a declared manifest',
        'states an undeclared allowlist as unrestricted, not as a missing field',
    ]),
    ...pins('test/unit/components/Locked.biometricUnlock.test.jsx', BRANDING, [
        'labels the native fallback and says which wallet is being unlocked',
    ]),
    ...pins('test/unit/components/WatchStatusRows.test.jsx', BRANDING, [
        'shows the one next step for iOS not installed',
        'shows the one next step for Wear not installed',
    ]),
    ...pins('test/unit/components/WatchStatusRows.testAlertPermission.test.jsx', BRANDING, [
        'shows an inline error without scheduling when permission is denied',
    ]),
    ...pins('test/unit/flows/actionWarnings.test.js', BRANDING, [
        'keeps the most important address-lock and pause line',
    ]),
    ...pins('test/unit/flows/sendBatchCapacity.test.js', LITECOIN, [
        'uses an envelope only when both the chain and signer support it',
    ]),
    ...pins('test/unit/bridge/sign-in-real-signing.test.js', LITECOIN, [
        'returns a verifiable v2 challenge signature after approval',
    ], { wholeFile: true }),
    ...pins('test/unit/signers/hw-test-networks.test.js', LITECOIN, [
        'Trezor Litecoin Testnet writes P2SH at version 58 where the SDK writes 0xc4',
    ], { wholeFile: true }),
    ...pins('test/unit/routes/Receive.demoNetwork.test.jsx', LITECOIN, [
        'lands on mainnet with its testnet and regtest chains still registered',
    ], { wholeFile: true }),
    ...pins('test/unit/routes/DispenserAsyncSafety.test.jsx', DISPENSER_SOURCE, [
        'derives only one address when Create is submitted twice in the same render',
        'does not compose a derived address after the wallet changes',
    ]),
    ...pins('test/unit/routes/DispenserForm.allowListGate.test.jsx', DISPENSER_SOURCE, [
        'new-address mode with a listed SOURCE warns, and the confirm screen names the derived address',
        'a reopened form previews on the same derived address instead of deriving another',
    ]),
    ...pins('test/unit/routes/DispenserForm.getAddress.test.jsx', DISPENSER_SOURCE, [
        'filters a function-prefixed address derivation error',
        'keeps address derivation copy written for the user',
        'mode new: the FIRST submit composes and signs with the freshly derived address',
    ]),
    ...pins('test/unit/routes/DispenserForm.otherAddress.test.jsx', DISPENSER_SOURCE, [
        'keeps the three wallet-address modes in the picker beside the new one',
    ]),
    ...pins('test/unit/routes/ManageToken.approvedDesign.test.jsx', HIDDEN_VIEW, [
        'opens on Actions: the holder list, then the five issuer groups as headed lists in order',
        "runs each row's own handler",
        'falls back from Shared block list to the access-list handler',
    ]),
    ...pins('test/unit/routes/ManageToken.sharedBlockList.test.jsx', HIDDEN_VIEW, [
        'keeps a locked description visible but refuses the action',
        'calls the dedicated handler when passed',
        'falls back to the access-lists handler',
        'is disabled when neither handler is passed',
        'stays enabled for a non-owner and opens its form',
    ]),
    ...pins('test/unit/routes/Send.balancesUnchecked.test.jsx', BALANCE_SOURCE, [
        'shows one unchecked-balances state when balances could not be checked',
        'does not also show the out-of-date notice on that screen',
    ]),
    ...pins('test/unit/web/bootCsp.test.js', CSP, [
        'lists exactly the fixed sources plus saved custom origins',
        'falls back to only the fixed sources when saved settings are unreadable',
    ]),
    // Record the token wizard pins (ca3cc6ad0 hides XChain-only issuance controls).
    ...pins('test/unit/routes/IssueTokenForm.allowBlockFields.test.jsx', WIZARD_CONTROLS, [
        "shows two picker fields that read None set, each with the list icon on its right",
        "opens the list picker from each field and then reads the chosen name",
        "changes a chosen list from the field and clears it back to None set",
        "keeps the form state when the picker is left with Back",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.composeRace.test.jsx', WIZARD_CONTROLS, [
        "holds every field until the confirm page opens for the submitted values",
        "opens the fields again when the confirm page is rejected",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.demoParents.test.jsx', WIZARD_CONTROLS, [
        "lists the demo wallet's own tokens without asking an explorer",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.divisibleReformat.test.jsx', WIZARD_CONTROLS, [
        "reformats Max supply in place and clears the whole-number error when Divisible turns back on",
        "reformats Initial mint in place and clears the whole-number error when Divisible turns back on",
        "reformats Max per transaction in place and clears the whole-number error when Divisible turns back on",
        "reformats Max per address in place and clears the whole-number error when Divisible turns back on",
        "keeps a fractional stored value when Divisible turns off, then clears its precision error when turned on",
        "shows one as a whole number in each Divisible mode",
        "shows a field error at once when Divisible turns off under a fractional Max supply and Initial mint",
        "keeps the value and allows 8 places when Divisible turns on",
        "fills the Max supply value from Max on Initial mint, Max per transaction and Max per address",
        "shows a field error while typing a ninth decimal place and refuses to compose",
        "composes DECIMALS and MINT_SUPPLY as entered (divisible false)",
        "composes DECIMALS and MINT_SUPPLY as entered (divisible true)",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.draftAfterIssue.test.jsx', WIZARD_CONTROLS, [
        "drops the saved draft once the confirm page broadcasts the token",
        "keeps the draft when the confirm page is rejected",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.emptyDraft.test.jsx', WIZARD_CONTROLS, [
        "saves what is typed after an untouched visit, so a lock cannot lose it",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.initialMint.test.jsx', WIZARD_CONTROLS, [
        "uses Confirm Standard for watcher review with a known network fee",
        "refuses a hostile description before compose",
        "ignores a stale taken-name result after the ticker changes",
        "handles a rejected name lookup and still allows valid issuance",
        "blocks a ticker that the current network already contains",
        "treats the empty record the host returns for an unknown ticker as available",
        "keeps a fractional Max supply intact when divisibility is turned off and refuses it",
        "keeps a fractional Initial mint intact when divisibility is turned off and refuses it",
        "keeps a fractional Max per transaction intact when divisibility is turned off and refuses it",
        "tabs in field order and opens review from Enter only when valid",
        "refuses malformed numeric text in Max supply before composing",
        "refuses malformed numeric text in Initial mint before composing",
        "refuses malformed numeric text in Max per transaction before composing",
        "refuses an invalid New owner address address before composing",
        "refuses an invalid Send initial mint to address before composing",
        "leaves mint headroom when the initial mint is below the supply",
        "mints the whole supply when the initial mint is left blank",
        "mints an initial supply without declaring a cap",
        "omits MINT_SUPPLY entirely for a fair-mint (initial mint 0)",
        "refuses an initial mint above the supply instead of paying for a rejected ISSUE",
        "refuses an initial mint one atomic unit above a large supply",
        "composes the public and owner mint locks as separate flags",
        "shows no lock footnote beneath the switches",
        "shows one atomic unit of headroom at a large supply",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.lookupTimeout.test.jsx', WIZARD_CONTROLS, [
        "replays a held submit once a missing tick resolves",
        "holds a submit for a lookup that never settles, then proceeds as unknown",
        "shows the taken error for a held submit when the tick is found",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.maxMint.test.jsx', WIZARD_CONTROLS, [
        "omits MAX_MINT when left blank (indexer reads that as no per-tx cap)",
        "sets MAX_MINT from the field when filled in",
        "rejects a zero or negative max mint before it costs a fee",
        "accepts the protocol supply maximum without numeric rounding",
        "rejects one divisible unit above the protocol supply maximum",
        "rejects a 10 KB description before composition",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.sections.test.jsx', WIZARD_CONTROLS, [
        "renders the approved section contract and composes a ticker-only reservation",
        "provides field-specific help for the source, public minting limits, and transfer lists",
        "maps public minting, lists, and every lock to ISSUE v0 fields",
        "opens a closed section when one of its fields fails validation",
    ]),
    ...pins('test/unit/routes/IssueTokenForm.transferSupply.test.jsx', WIZARD_CONTROLS, [
        "an ownership transfer alone never moves the minted supply",
        "the supply field sets TRANSFER_SUPPLY without touching ownership",
        "both fields ride the same ISSUE with their own destinations",
        "refuses a supply destination on a fair-mint, where nothing is minted to send",
    ]),
    // Record the Send flow's explorer link (PartyWallet links mempool.space, not an XChain explorer).
    ...pins('test/unit/routes/Send.flow.test.jsx', EXPLORERS, [
        "reviews every payment field, signs with the password, and shows the txid",
    ]),
    // Record order detail without Edit (Counterparty and Dogeparty have no order edit).
    ...pins('test/unit/routes/OrderDetail.test.jsx', HIDDEN_VIEW, [
        "leaves the market row out when the host gives no market navigation",
        "opens the standard Edit and Cancel forms in place when the host has no form routes",
        "opens the edit-order and cancel-order routes when the host wires them",
    ]),
    // Record tests for issuance controls PartyWallet does not offer.
    ...pins('test/unit/action-forms-confirm.test.jsx', WIZARD_CONTROLS, [
        "IssueTokenForm composes ISSUE and signs the prebuilt PSBT",
        "TokenWizard skips its own preview/sign stages and confirms the composed ISSUE",
        "TokenWizard builds an unsigned ISSUE in watcher mode without asking for a password",
        "shows a boundary-crossed protocol refusal and can compose again",
        "shows 'insufficient network fee', keeps values, and retries",
        "shows 'network error', keeps values, and retries",
        "shows 'signer cancellation', keeps values, and retries",
    ]),
    // Record order tests whose Edit surface PartyWallet hides.
    ...pins('test/unit/components/MobileAutopayNoticeSurfaces.test.jsx', HIDDEN_VIEW, [
        "renders all owning surfaces on ios",
        "renders all owning surfaces on android",
        "renders all owning surfaces on web",
    ]),
    // Record endpoint tests for upstream fields PartyWallet replaces.
    ...pins('test/unit/components/networkEndpointsSection.test.jsx', SERVERS, [
        "checks a good URL and saves it as a custom endpoint without stripping sibling ports",
        "refuses an unreachable changed URL and names its server",
        "refuses an explorer serving the wrong chain and names its server",
    ]),
    // Record tests for issuance controls PartyWallet does not offer.
    ...pins('test/unit/forms/validation-messages.test.js', WIZARD_CONTROLS, [
        "rejects whitespace, negative supply, and excessive decimals with plain copy",
    ]),
    // Record the iOS screenshot harness under PartyWallet app id.
    ...pins('test/unit/mobile/screenshotsScript.test.js', BRANDING, [
        "captures a named simulator from a store-profile fixture",
    ]),
    // Record order tests whose Edit surface PartyWallet hides.
    ...pins('test/unit/routes/MyOrdersSwaps.rulings.test.jsx', HIDDEN_VIEW, [
        "gives every row button an icon",
        "edit panel: one green named Update action with an icon, Optional pill and tips",
    ]),
    ...pins('test/unit/routes/MyOrdersView.fillStatus.test.jsx', HIDDEN_VIEW, [
        "explains that an edit needs at least one changed field",
        "shows a partly filled order as Partly with its ring, and its detail shows what is left",
        "leaves an unmatched order with a future expiration Open with both actions",
    ]),
    // Record tests for issuance controls PartyWallet does not offer.
    ...pins('test/unit/routes/TokenWizard.advanced.test.jsx', WIZARD_CONTROLS, [
        "rejects malformed supply text before composing",
        "rejects malformed edition text in Max per transaction",
        "rejects malformed edition text in Max per address",
        "rejects malformed edition text in Start block",
        "rejects malformed edition text in Stop block",
        "rejects an edition address limit below its per-mint amount",
        "rejects an invalid New owner address address before composing",
        "rejects an invalid Send initial mint to address before composing",
        "keeps the optional sections collapsed by default, with the Token section open",
        "carries locks and a callback into ONE ISSUE v0 compose",
        "refuses to compose a callback block at or below the chain tip",
        "refuses to compose a half-built callback",
        "refuses a fractional payout while the callback token divisibility is unproven",
        "re-opens the panel when a rejected field is hidden behind it",
        "does not offer two controls for one lock field",
    ]),
    ...pins('test/unit/routes/TokenWizard.contacts.test.jsx', WIZARD_CONTROLS, [
        "fills each recipient field from the address book",
    ]),
    ...pins('test/unit/routes/TokenWizard.dividendCopy.test.jsx', WIZARD_CONTROLS, [
        "offers no Community template, so no one can pick the template that changed nothing",
        "opens straight on the full issue form, so no Custom template is needed to reach it",
        "renders every template with its icon and name together, without legacy names",
        "names dividends on the Utility template itself, where the old choice was made",
        "still composes the mintable, adjustable ISSUE the merged template promises",
    ]),
    ...pins('test/unit/routes/TokenWizard.draft.test.jsx', WIZARD_CONTROLS, [
        "saves typed details and restores them after a remount",
        "clears the draft once the confirm page issues the token",
    ]),
    ...pins('test/unit/routes/TokenWizard.flow.test.jsx', WIZARD_CONTROLS, [
        "refuses a hostile description before composing",
        "blocks token composition with one plain reason while the device is offline",
        "submits from the keyboard, composes every field, and keeps the values after a Reject",
        "keeps host composition errors on the form",
        "rejects invalid optional mint caps before composing",
        "rejects amounts that exceed the selected divisibility",
        "accepts the protocol supply maximum and values past 2^63",
        "rejects a supply above the protocol maximum before composing",
        "rejects an overlong description even if input limits are bypassed",
        "refuses a bidi override in the description before composing",
        "keeps markup inert and composes it as plain description text",
        "requires the Image URL before composing the Collectible template",
        "requires the Image URL before composing the Limited edition template",
        "rejects an unsafe or oversized collectible image URL: javascript:alert(1)",
        "rejects an unsafe or oversized collectible image URL: data:image/svg+xml,<svg></svg>",
        "rejects an unsafe or oversized collectible image URL: https://example.test/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        "rejects exponent notation in a create-time callback amount",
        "does not validate a field left by a different template",
        "starts only one watcher build when review is submitted twice",
    ]),
    ...pins('test/unit/routes/TokenWizard.lockMintSupply.test.jsx', WIZARD_CONTROLS, [
        "the collectible composes all three locks, so its 1-of-1 needs no flag day",
        "the meme token composes all three locks, so its fixed supply is the token's own",
        "leaves the mintable templates alone: edition keeps its public mint window open",
        "a meme picked after Limited edition still mints its whole supply",
        "leaves the utility template mintable",
    ]),
    ...pins('test/unit/routes/TokenWizard.nativefee.test.jsx', WIZARD_CONTROLS, [
        "shows network and protocol costs in the selected fiat currency before approval",
        "threads payFeeInNativeCoin: true into the issueToken submit when toggled on",
        "omits the flag (undefined, not false) when the toggle is left off",
    ]),
    ...pins('test/unit/routes/TokenWizard.parentDepth.test.jsx', WIZARD_CONTROLS, [
        "accepts a plain parent, which is the case that always worked",
        "accepts a parent that is itself a subtoken, so a grandchild is authorable",
        "still refuses a leading dot, which the chain refuses too",
        "still refuses a trailing dot",
        "still refuses an empty middle segment",
    ]),
    ...pins('test/unit/routes/TokenWizard.parentOwnership.test.jsx', WIZARD_CONTROLS, [
        "composes PARENT.CHILD when this wallet owns the existing parent",
        "refuses a parent that the explorer does not know",
        "refuses a parent owned by another address",
        "looks the parent up again before a watcher build",
        "refuses when the explorer cannot answer",
    ]),
    ...pins('test/unit/routes/TokenWizard.parentPicker.test.jsx', WIZARD_CONTROLS, [
        "is labelled Parent token and is the token selector, not a text field",
        "says a subtoken needs a token you own when the wallet owns none",
        "does not call a failed read an empty list",
        "reads the owned list again each time the picker opens",
        "composes the same ISSUE for a picked parent as for the parent restored as text",
    ]),
    ...pins('test/unit/routes/TokenWizard.races.test.jsx', WIZARD_CONTROLS, [
        "composes once for a triple submit",
        "signs once for a double Approve",
        "holds the form still while the host composes it",
        "does not compose when a field changes during the parent lookup",
        "does not compose a parent picked after the lookup started",
    ]),
    ...pins('test/unit/routes/TokenWizard.source.test.jsx', WIZARD_CONTROLS, [
        "gives the Network field a help tip",
        "names the fee payer in a field that opens the address picker",
        "tells a subtoken author that the signer is what the chain checks",
        "says nothing about parents on a template that has none",
    ]),
    ...pins('test/unit/routes/TokenWizard.tickerTaken.test.jsx', WIZARD_CONTROLS, [
        "marks a taken name on the field and keeps it from composing",
        "holds a submit made during the lookup and refuses it when the name is taken",
        "does not let a late answer for an earlier name mark the current one taken",
        "lets the issue proceed when the lookup fails",
        "checks the full PARENT.CHILD ticker for a subtoken",
    ]),
    ...pins('test/unit/routes/TokenWizard.transferSupply.test.jsx', WIZARD_CONTROLS, [
        "an ownership transfer alone leaves the minted supply with the issuer",
        "the supply field sets TRANSFER_SUPPLY on its own",
        "both destinations ride one ISSUE",
    ]),
    ...pins('test/unit/routes/TokenWizard.workerBounds.test.jsx', WIZARD_CONTROLS, [
        "keeps Approve unreachable and the draft saved when compose loses the worker",
        "keeps the draft and shows no result when the worker drops during Approve",
        "refuses supply 1000000000000000000001 before compose",
        "refuses supply 1e5 before compose",
        "refuses supply -1 before compose",
        "refuses supply 10.5 before compose",
        "composes a 0 max supply as an uncapped token with nothing minted",
        "composes supply 1 exactly as entered",
        "composes supply 1000000000000000000000 exactly as entered",
        "composes supply 9007199254740993 exactly as entered",
        "reports what a supply with leading zeros composes",
        "refuses a max mint above the protocol ceiling before compose",
        "composes a max mint above the supply exactly as entered",
        "does not let a late free answer for an earlier name pass the current one",
        "composes once and signs once for double taps on Issue Token and Approve",
        "refuses the next submit with a plain notice when the parent changes hands",
    ]),
    // Record controller binding on the omitted Litecoin network.
    ...pins('test/unit/routes/controllerBindFieldErrors.test.jsx', LITECOIN, [
        "marks the guard contract invalid and describes it by its error",
        "marks the cooldown invalid when it is not a whole number",
    ]),
    // Exclude the all-pin ticker grammar file because both suites reuse test names.
    ...pins('test/unit/routes/createToken.tickerGrammar.test.jsx', WIZARD_CONTROLS, [
        "composes a plain alphanumeric ticker, which is the control",
        "accepts a symbol-bearing ticker the chain admits",
        "accepts a tilde inside the name",
        "keeps a lowercase ticker lowercase, in the field and on the wire",
        "keeps mixed case exactly as typed",
        "accepts a one-character ticker, which MIN_TICK_LENGTH allows",
        "refuses a caret ticker, and does not compose it",
        "refuses a dot, because a dotted name is a subtoken and costs a fee to learn",
        "still refuses a character outside the chain allowlist",
        "no longer promises uppercase in the field hint",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/customFeeReviewStop.forms.test.jsx', WIZARD_CONTROLS, [
        "refuses a custom fee above the chain ceiling before compose and names it once",
        "refuses a custom fee empty before compose and names it once",
        "composes an in-range custom rate at that rate",
    ]),
    // Record order tests whose Edit surface PartyWallet hides.
    ...pins('test/unit/routes/detailPages.emptyValues.test.jsx', HIDDEN_VIEW, [
        "uses placeholders in sparse order summaries and detail fields",
    ]),
    // Record tests for issuance controls PartyWallet does not offer.
    ...pins('test/unit/routes/feesCard.liveQuote.issueAndDispense.test.jsx', WIZARD_CONTROLS, [
        "quotes a new ISSUE with the exact form params",
        "quotes a ticker reservation, which is a new ISSUE too",
        "stops quoting while an Issue input would be refused at review",
        "quotes the Token Wizard ISSUE payload",
        "keeps review pricing when the quote transport is unavailable",
    ]),
    ...pins('test/unit/routes/lockCopyParity.test.jsx', WIZARD_CONTROLS, [
        "Issue form Locks section renders the shared label and text",
    ]),
    // Record order tests whose Edit surface PartyWallet hides.
    ...pins('test/unit/routes/myMarketsOwnerConfirmLane.test.jsx', HIDDEN_VIEW, [
        "edits a hardware owner on the device lane with the same composed bytes",
        "offers a bound-list removal on regtest and sends the zero sentinel",
        "keeps the removal choice hidden while the activation is unarmed",
    ]),
    // Record tests for issuance controls PartyWallet does not offer.
    ...pins('test/unit/routes/protocolFormReviews.accessibility.test.jsx', WIZARD_CONTROLS, [
        "audits issue review and confirm screens",
    ]),
    ...pins('test/unit/routes/tokenDescriptionLimits.test.jsx', WIZARD_CONTROLS, [
        "refuses a pipe in the description with a named cause",
        "refuses a 250 character description",
        "composes a 249 character description",
        "keeps a javascript: link out of the collectible template",
        "composes an https image as the collectible description",
        "is named beside the field in the standalone issue form",
        "is named on the Create a token route",
    ]),
    ...pins('test/unit/routes/watchOnlyAudit.test.jsx', WIZARD_CONTROLS, [
        "builds unsigned token creation output without opening signing credentials",
    ]),
    ...pins('test/unit/routes/list_labels/ListPickerName.test.jsx', WIZARD_CONTROLS, [
        "shows named allow-list and block-list picks and composes their indexes",
        "clears a picked list and its label with Remove",
        "keeps the existing label for an unnamed pick",
    ]),
    // PartyWallet upstream merge 2026-12-05: pins for intentional fork differences.
    ...pins('test/unit/i18n/inlineFallback.test.js', BRANDING, [
        "match the English dictionary value",
    ]),
    ...pins('test/unit/i18n/keys-present.test.js', WIZARD_CONTROLS, [
        "does not add missing keys beyond the audited baseline",
    ]),
    ...pins('test/unit/i18n/lateLocaleText.test.js', BRANDING, [
        "returns translated document and route titles after their modules load",
    ]),
    ...pins('test/unit/i18n/locale-ar.test.js', BRANDING, [
        "leaves no Latin-letter word outside the allowed identifiers",
    ]),
    ...pins('test/unit/i18n/locale-zh-CN.test.js', BRANDING, [
        "rejects non-exempt Latin-letter words",
    ]),
    ...pins('test/unit/routes/SignMessageRefusal.test.js', BRANDING, [
        "names the reserved sign-in prefix",
    ]),
    ...pins('test/unit/routes/SleepForm.render.test.jsx', BRANDING, [
        "starts an unlocked token pause with Network, From, and Token and refreshes token state",
    ]),
    ...pins('test/unit/shared/actionDisplayLabel.test.js', BRANDING, [
        "names the decoded action by its display label, without the wire version",
        "summarizes a SLEEP action as a lock or pause",
        "summarizes ADDRESS without describing a messaging action",
        "uses the plain display names for announcement and recall actions",
        "reads cleanly when the action name is missing",
    ]),
    ...pins('test/unit/web/mainBoot.test.jsx', BRANDING, [
        "checks a failed JavaScript chunk at its pinned URL without executing it",
    ]),
    ...pins('test/unit/routes/MyTokens.ownershipCopy.test.jsx', HIDDEN_VIEW, [
        "the command-palette entry doesn't claim issuance scope",
    ]),
    ...pins('test/unit/routes/TokenAdminForm.mintValidation.test.jsx', BRANDING, [
        "refuses the chain coin as the payout token",
    ]),
    ...pins('test/unit/routes/DispenserForm.otherAddress.test.jsx', PARITY_H7, [
        "warns but allows when the preference can't be read",
    ]),
    ...pins('test/unit/routes/Onboarding.keyboard.test.jsx', PARITY_FX16, [
        "doesn't let an iOS swipe bypass the completion notice",
        "doesn't let an iOS swipe bypass the import completion notice",
    ]),
    ...pins('test/unit/routes/SweepForm.formErrors.test.jsx', LITECOIN, [
        "doesn't let an older chain preview replace the current source preview",
    ]),
    ...pins('test/unit/routes/confirm-variant-routes.test.jsx', BRANDING, [
        "opens the confirm page with the input/output enumeration instead of signing inline",
    ]),
    ...pins('test/unit/routes/bridgeMoveForm.test.js', PARITY_FX15, [
        "warns with the REAL quoted fee, and quotes the bytes it's about to send",
        "discloses the quoted protocol fee even when it's less than the amount",
    ]),
    ...pins('test/unit/components/AboutSection.updateCheck.test.jsx', UPDATE_HOSTS, [
        "ignores a feed-selected store listing path",
        "ignores a feed-selected android-play destination",
        "ignores a feed-selected windows-store destination",
        "ignores a feed-selected android-direct destination",
    ]),
    ...pins('test/unit/sdk/SDKRegistry.test.js', LITECOIN, [
        "retries the metered EXECUTE refusal through the exact explorer route",
    ]),
    ...pins('test/unit/web/endpointSaveTwoPhase.test.js', SERVERS, [
        "saves a new origin without a pre-save probe and checks it after reload",
        "restores a failed candidate and raises the notice on the chain page",
        "checks before saving when the changed origin is already projected",
    ]),
    ...pins('test/unit/web/routeChunkRecovery.test.jsx', BRANDING, [
        "still ends an unclaimed chunk, such as a locale, on the full-page load error",
        "ends an unclaimed chunk that cannot be retried on the full-page load error at once",
    ]),
    ...pins('test/unit/routes/HomeWatchPublish.test.jsx', PRICE_SOURCES, [
        "publishes once per change and not again on a rerender with the same inputs",
    ]),
    ...pins('test/unit/flows/adsPlanHelper.test.js', LITECOIN, [
        "applies the bound to non-USD and unknown quote currencies",
    ]),
    ...pins('test/unit/approval/connectApprovalChains.test.jsx', LITECOIN, [
        "preselects requested families and counts them once in the field",
    ]),
    ...pins('test/unit/commandPalette/walletMenuSurface.test.jsx', HIDDEN_VIEW, [
        "renders group boxes in catalogue order, Settings as a row and Lock as a header button",
        "exposes catalogue groups and rows through the controlled listbox",
        "puts direct destinations first for common searches",
    ]),
    ...pins('test/unit/components/HardwareWalletDetails.addNetwork.test.jsx', LITECOIN, [
        "lists each network the account lacks on the wallet's network setting, under its own group label",
        "reads the network into that account, keeps retry on the standard row, then drops it once added",
    ]),
    ...pins('test/unit/components/networkEndpointsSection.test.jsx', HUB_SYNC, [
        "reports a successful manual registry refresh as complete",
        "ignores registry status returned by a replaced messaging source",
        "explains an unreachable registry host and preserves the bundled fallback",
    ]),
    ...pins('test/unit/components/NetworkStatusIndicator.test.jsx', LITECOIN, [
        "names every affected network in a degraded state",
    ]),
    ...pins('test/unit/components/NotificationsSection.alerts.test.jsx', HIDDEN_VIEW, [
        "keeps only trigger details that add to category labels",
    ]),
    ...pins('test/unit/components/PortfolioChart.partialHistory.test.jsx', LITECOIN, [
        "fills a successful retry into the full portfolio sum and removes the notice",
        "never replaces a good held series with a later null",
        "shows no notice when every valued native coin contributes",
    ]),
    ...pins('test/unit/components/TokenListsSection.test.jsx', LITECOIN, [
        "searches every network, marks watched tokens and watches a result with its plus",
    ]),
    ...pins('test/unit/forms/validation-messages.test.js', PARITY_H7, [
        "rejects a negative amount and excessive fiat decimals with plain copy",
    ]),
    ...pins('test/unit/i18n-shared-jsx-literals.test.js', FORK_COPY, [
        "translated screens, E-K routes, extension screens and shell code keep user-facing copy in the locale dictionary",
    ]),
    ...pins('test/unit/i18n/namespaceImports.test.js', BRANDING, [
        "import every later namespace whose keys they name",
    ]),
    ...pins('test/unit/mobile/addWatchTargetsScript.test.js', BRANDING, [
        "creates idempotent watch targets backed by Version.xcconfig",
    ]),
    ...pins('test/unit/navigationRouteState.test.jsx', PARITY_X2, [
        "renders plain not-found states for deleted token and market params",
    ]),
    ...pins('test/unit/popup/App.onboardingHolds.test.jsx', PARITY_FX16, [
        "keeps an import lane on its donation notice through its own write",
    ]),
    ...pins('test/unit/popup/App.ownWalletWrite.test.jsx', PARITY_FX16, [
        "shows the donation notice after the lane imports a recovery phrase",
    ]),
    ...pins('test/unit/routes/ActionDetail.fields.test.jsx', EXPLORERS, [
        "derives 'send' direction, signed asset amount, and counterparty",
        "derives 'receive' direction, signed asset amount, and counterparty",
        "derives 'self-transfer' direction, signed asset amount, and counterparty",
        "links a blockless hash to the transaction explorer route",
    ]),
    ...pins('test/unit/routes/ActionDetail.layout.test.jsx', EXPLORERS, [
        "holds the explorer link, the receipt and Save as contact, each with an icon and a description",
    ]),
    ...pins('test/unit/routes/AddressDetail.test.jsx', EXPLORERS, [
        "locks Secret key on a watch-only address, says why, and offers Set active and Unhide",
    ]),
    ...pins('test/unit/routes/AddressList.actions.test.jsx', EXPLORERS, [
        "hides record-only actions for a synthetic multisig receive address",
    ]),
    ...pins('test/unit/routes/AddressPreferencesForm.prefillRace.test.jsx', ADDRESS_PREFERENCES, [
        "a late on-chain read does not overwrite the user's picks",
        "still prefills from chain when the user has not touched the form",
        "refreshes untouched fields at review without replacing a user choice",
        "does not let the initial read replace a newer review-time read",
    ]),
    ...pins('test/unit/routes/AddressPreferencesForm.rulings.test.jsx', ADDRESS_PREFERENCES, [
        "opens with Network, then Address, with tips and no disclosure box",
        "keeps Memo and the network fee out of the Dispensers section",
        "picking another own address edits that address and reloads its values",
    ]),
    ...pins('test/unit/routes/AddressPreferencesForm.stress.test.jsx', ADDRESS_PREFERENCES, [
        "every field set writes exactly what the review shows",
        "a field changed while Review reads the baseline is the value review shows and compose writes",
        "switching the address with Review open never writes the first address's baseline unseen",
        "a malformed prefill of null leaves defaults and Review still works",
        "a malformed prefill of a string leaves defaults and Review still works",
        "a malformed prefill of an array leaves defaults and Review still works",
        "a late reply for the previous address never prefills the new one",
    ]),
    ...pins('test/unit/routes/AirdropForm.crossChainSourcePick.test.jsx', LITECOIN, [
        "switches Network and keeps the picked source address",
    ]),
    ...pins('test/unit/routes/AirdropForm.holderCountRetry.test.jsx', LITECOIN, [
        "keeps a symbol ticker spelling selected for the holder list",
    ]),
    ...pins('test/unit/routes/AirdropForm.pageTemplates.test.jsx', PARITY_H1, [
        "shows the AIRDROP fees in the compose form",
    ]),
    ...pins('test/unit/routes/BatchComposerForm.ownAddressPicker.test.jsx', LITECOIN, [
        "keeps the cross-chain pick and validates the batch on that chain",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/BatchComposerForm.transactions.test.jsx', LITECOIN, [
        "shows three transactions closed with their summaries, and opens one in place",
        "adds a transaction on another network and reviews both on their own chains",
        "removes transaction 1 and hands its place to the next transaction",
    ]),
    ...pins('test/unit/routes/bridgeRouteReachability.test.jsx', HIDDEN_VIEW, [
        "disables the row and says why once the bridge is frozen",
        "stays live when the flag is absent, which is unknown and not frozen",
        "opens for a non-issuer so the form can perform its own source preflight",
    ]),
    ...pins('test/unit/routes/ChooseAssetPicker.filter.test.jsx', BRANDING, [
        "is titled Choose Asset on the page and in the window title",
    ]),
    ...pins('test/unit/routes/ContactsList.addresses.test.jsx', LITECOIN, [
        "keeps the notes out of the header and shows them under Details with the facts",
        "draws one card per address: coin icon and name, the full address, Copy, Send and Remove",
    ]),
    ...pins('test/unit/routes/contract-forms.nativefee.test.jsx', PARITY_H1, [
        "forces the fee on a chain with no XCHAIN lane, and states it instead of offering a choice",
        "keeps it an opt-in on Bitcoin, absent (not false) until ticked",
        "threads the opt-in into both the composed PSBT and the signing submit",
    ]),
    ...pins('test/unit/routes/ControllerBindForm.sourceSelection.test.jsx', LITECOIN, [
        "keeps Network available when the chosen chain has no eligible address",
        "lays out the broadcast panel and its Done action inside ListPage",
    ]),
    ...pins('test/unit/routes/CreateOrderForm.coverage.test.jsx', PARITY_H10, [
        "exposes the ownership and auto-pay controls through their native semantic roles",
        "keeps the receive address with the get side and the expiration in Order Terms",
        "surfaces actionable validation for malformed order fields",
        "previews and builds an unsigned order in watcher mode",
        "refuses a memo over 250 characters before composing",
        "refuses a memo a bidirectional override before composing",
        "refuses a memo a tab before composing",
        "accepts a memo of exactly 250 bytes",
    ]),
    ...pins('test/unit/routes/CreateOrderForm.receiveAt.test.jsx', PARITY_H10, [
        "sits right after You get, labelled Receive at, and defaults to the From address",
        "submits a custom receive address as GET_ADDRESS",
        "falls back to From when the field is left default or cleared",
        "shows the field error for an invalid receive address and sends nothing",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/CreateOrderForm.rulings.test.jsx', PARITY_H10, [
        "gives every field label a help tip",
        "draws the allow and block lists as picker fields with icons and the expiration as a dropdown",
    ]),
    ...pins('test/unit/routes/CreateOrderForm.sameAsset.test.jsx', PARITY_H10, [
        "refuses ownership of a ticker traded for ownership of the same ticker",
    ]),
    ...pins('test/unit/routes/DemoOfflineNetwork.test.jsx', DEMO_DATA, [
        "keeps owner lists, token detail, and Send off network messaging",
    ]),
    ...pins('test/unit/routes/DispenserDetail.actionList.test.jsx', PARITY_H8, [
        "gives the owner three tabs, Actions first and selected, holding one action list",
        "shows each setting row its current value",
        "opens each setting on its own page, and Back returns to the tabs",
        "reads the bound list names for the lists page only, never for the expiration page",
        "keeps the owner rows dimmed with their reason while the dispenser is closing",
    ]),
    ...pins('test/unit/routes/DispenserDetail.actionList.test.jsx', EXPLORERS, [
        "links the explorer row out in a new tab",
    ]),
    ...pins('test/unit/routes/DispenserDetail.demoFixture.test.jsx', PARITY_H8, [
        "offers the same open-dispenser controls from fixture data as from live data",
    ]),
    ...pins('test/unit/routes/DispenserDetail.dispenserAddressOwner.test.jsx', PARITY_H8, [
        "gets Close, Refill and both setting rows enabled on an open dispenser",
        "edits from the dispenser address",
    ]),
    ...pins('test/unit/routes/DispenserDetail.fiatPricing.test.jsx', LITECOIN, [
        "blocks an in-wallet Buy only for an explicitly stale price",
        "keeps the in-wallet form, now with the balance line, and no Pay to buy for a payable coin-priced dispenser",
    ]),
    ...pins('test/unit/routes/DispenserDetail.terminalStatus.test.jsx', PARITY_H8, [
        "keeps Close, Refill and the setting rows enabled for the owner, with no terminal notice or Open again",
    ]),
    ...pins('test/unit/routes/DispenserForm.getAddress.test.jsx', DISPENSER_SOURCE, [
        "doesn't expose a function-prefixed error when the address picker returns",
        "mode existing: a reused dispenser address rides as GET_ADDRESS, and nothing is derived",
        "mode current: picking the source itself omits GET_ADDRESS so the protocol defaults to SOURCE",
    ]),
    ...pins('test/unit/routes/DispenserForm.getAddress.test.jsx', PARITY_H7, [
        "hides the native trigger and composes the oracle placeholder as zero",
    ]),
    ...pins('test/unit/routes/DispensersList.market.test.jsx', PARITY_H7, [
        "reads and filters the price side while keeping the selected detail until a row click",
        "does not invent a stock total when the bulk row omits its denominator",
        "keeps the wide split and selected detail when the flipped read is empty",
    ]),
    ...pins('test/unit/routes/DividendForm.perUnitMax.test.jsx', PARITY_H1, [
        "changes no notice when the pay-in-coin switch is flipped",
    ]),
    ...pins('test/unit/routes/EditOrderCancelOrderForms.test.jsx', PARITY_H10, [
        "draws the Form Standard frame: From with Network, the main section, Speed and Fees, one green action",
    ]),
    ...pins('test/unit/routes/feesCard.liveQuote.contractsAndSwaps.test.jsx', LITECOIN, [
        "quotes the cross-chain SWAP on the give chain",
    ]),
    ...pins('test/unit/routes/fieldHelpTipsB1.test.jsx', PARITY_H7, [
        "keeps the dispenser purpose explanation in its help tip",
    ]),
    ...pins('test/unit/routes/fieldHelpTipsB2.test.jsx', PARITY_H3, [
        "puts the mint amount explanation in the amount label tip",
    ]),
    ...pins('test/unit/routes/GatedPublishForm.fields.test.jsx', LITECOIN, [
        "opens the standard token picker on owned tokens and switches the gate, network, and owner",
        "opens the From picker filtered to the network and follows a cross-network pick",
    ]),
    ...pins('test/unit/routes/GiveGetQuick.networkFromAsset.test.jsx', LITECOIN, [
        "has no Network field on its cards, and a token on another network moves the form and its From there",
    ]),
    ...pins('test/unit/routes/History.offline.test.jsx', EXPLORERS, [
        "shows the last wallet-scoped rows offline and disables network actions with a reason",
    ]),
    ...pins('test/unit/routes/History.usability.test.jsx', EXPLORERS, [
        "shows the full transaction hash in Details and builds working explorer destinations",
        "copies a plain-text transaction receipt from the detail menu",
    ]),
    ...pins('test/unit/routes/ImportWallet.privateKey.test.jsx', LITECOIN, [
        "orders coin, network, address type, key and address with icons",
        "preselects litecoin-mainnet from its WIF byte and derives its address",
        "lets a manual coin choice stand until the key changes",
    ]),
    ...pins('test/unit/routes/LinkForm.layout.test.jsx', HIDDEN_VIEW, [
        "uses the form network for a LINK composed from two action cards",
    ]),
    ...pins('test/unit/routes/LinkForm.previewValidation.test.jsx', HIDDEN_VIEW, [
        "doesn't advance when either referenced action can't be verified",
    ]),
    ...pins('test/unit/routes/LinkForm.singleError.test.jsx', HIDDEN_VIEW, [
        "states a rejected action number once, not once for the live check and once for Review",
    ]),
    ...pins('test/unit/routes/ListCreateForm.share.test.jsx', PARITY_FX15, [
        "uses the reported owner, shows the fee choice, and composes format 2 through createList",
        "keeps the action live with the SDK reason when share support is false",
        "keeps the action live with the SDK reason when share support is absent",
    ]),
    ...pins('test/unit/routes/listFees.beforeReview.test.jsx', PARITY_FX15, [
        "shows the fee even while the form can't be submitted (not the owner)",
        "keeps the pay-in-coin choice and sends it, with the speed, to the share",
        "reads the fee schedule once, however often the form renders",
    ]),
    ...pins('test/unit/routes/listFees.beforeReview.test.jsx', LITECOIN, [
        "on Litecoin with no oracle price, still shows the fee in XCHAIN; only the coin amount waits",
    ]),
    ...pins('test/unit/routes/Litecoin.flow.test.jsx', LITECOIN, [
        "shows a native SegWit address and encodes the same Litecoin payment request in the QR",
        "enforces the Litecoin dust floor and composes a valid address with sat/vB fee units",
        "keeps the mandatory flag on a feeless action without adding a fee output",
    ]),
    ...pins('test/unit/routes/MarketsList.twoPanel.test.jsx', PARITY_X2, [
        "opens the Trade form from Buy and Sell in the right panel",
        "reads the markets once and each shown market once with 3 rows",
        "reads the markets once and each shown market once with 10 rows",
    ]),
    ...pins('test/unit/routes/MarketView.audit.test.jsx', PARITY_X2, [
        "announces the initial market load and replaces it with a load error",
    ]),
    ...pins('test/unit/routes/MarketView.oneLoadError.test.jsx', PARITY_X2, [
        "shows one error naming what failed, and one Try again reloads all three",
    ]),
    ...pins('test/unit/routes/MarketView.placeDraft.test.jsx', PARITY_X2, [
        "keeps the typed price and amount across a switch to Swap and back",
    ]),
    ...pins('test/unit/routes/MintForm.amountFormat.test.jsx', PARITY_H3, [
        "keeps a whole amount whole and pads a fractional one to an 8-place token once the edit ends",
        "refuses a fraction for a whole-number token with a field error and holds Mint",
    ]),
    ...pins('test/unit/routes/MintForm.approveRecheck.test.jsx', PARITY_H3, [
        "refuses at Approve when minting locks while the confirm page is open",
        "refuses at Approve when only the total supply moves while the confirm page is open",
        "signs when the Approve re-read fails with throw",
        "signs when the Approve re-read fails with loadError",
        "signs at Approve when the record is unchanged and re-reads it fresh",
        "signs once when Approve is pressed twice",
        "shows a notice after one signer call when the host drops it",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/MintForm.headroom.test.jsx', PARITY_H3, [
        "reads 0 available for a token sitting at its supply cap",
        "offers no Max at the cap, so it can't fill a rejectable amount",
        "quotes the remaining headroom when the token is below its cap",
        "Max fills the headroom, not the balance",
        "lets the per-transaction MAX_MINT bind when it's the smaller cap",
        "Max subtracts this source address mint history from its per-address cap",
        "disables Max and names a reached per-address cap",
        "Max fills the smallest of three set caps when MAX_MINT binds",
        "Max fills the smallest of three set caps when supply room binds",
        "Max fills the smallest of three set caps when address room binds",
        "Max fills an exact divisible remainder when this address room binds",
        "holds Max while this address mint history loads, then fills the three-cap minimum",
        "falls back to the stated address cap when mint history can't load",
        "uses the other caps and labels address history while that read is loading",
        "blocks an over-mint at the form, before any composing or signing",
        "names the amount that would still fit when there is some headroom",
        "keeps an indivisible mint out of review when the amount has decimals",
        "rejects a malformed optional destination before composing",
        "lets a mint the headroom covers through to composing",
        "offers no protocol-fee control or native fee output on bitcoin-mainnet",
        "offers no protocol-fee control or native fee output on litecoin-mainnet",
        "offers no protocol-fee control or native fee output on dogecoin-mainnet",
    ]),
    ...pins('test/unit/routes/miscFormsChainDefault.test.jsx', LITECOIN, [
        "a network seeded by the route still wins over the last-used network",
    ]),
    ...pins('test/unit/routes/MyTokensContractsDispensers.audit.test.jsx', LITECOIN, [
        "says an empty section once, not once per chain",
    ]),
    ...pins('test/unit/routes/oracleFormChainPicker.test.jsx', LITECOIN, [
        "renders a Network field listing every chain the wallet holds addresses on",
    ]),
    ...pins('test/unit/routes/orderSwapEditWording.test.jsx', PARITY_H10, [
        "describes the date picker and formats expiration on confirmation",
    ]),
    ...pins('test/unit/routes/orderSwapEditWording.test.jsx', EXPLORERS, [
        "shows the cancel broadcast transaction with an explorer link",
    ]),
    ...pins('test/unit/routes/PairSignerForm.addressType.test.jsx', LITECOIN, [
        "trezor mainnet: every account's recorded type is its address's encoding and the chain's default",
        "trezor testnet: every account's recorded type is its address's encoding and the chain's default",
        "trezor regtest: every account's recorded type is its address's encoding and the chain's default",
        "ledger mainnet: every account's recorded type is its address's encoding and the chain's default",
        "ledger testnet: every account's recorded type is its address's encoding and the chain's default",
        "ledger regtest: every account's recorded type is its address's encoding and the chain's default",
        "trezor: Litecoin mainnet is native segwit at 84', as the software signer derives it",
        "ledger: Litecoin mainnet is native segwit at 84', as the software signer derives it",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/PairSignerForm.ledgerApps.test.jsx', LITECOIN, [
        "reads Bitcoin from the Bitcoin app and leaves Litecoin and Dogecoin waiting, without asking the device for them",
        "Try again with the Litecoin app open reads Litecoin and keeps Bitcoin",
        "Try again while the same app is still open leaves the network waiting",
        "refuses a different Ledger reopened in the same app and keeps the network waiting",
        "Add Wallet saves the networks read so far and hands the bridge the saved record with its identities",
        "saves only Account 2 with Account 1 switched off, and still records the Ledger identity",
        "a wrong-app refusal waits for that app and keeps the rest",
        "any other failure keeps the networks already read and offers Try again for the list",
    ]),
    ...pins('test/unit/routes/ParallelComposer.ownAddressPicker.test.jsx', LITECOIN, [
        "keeps a cross-network pick in its row and review",
    ]),
    ...pins('test/unit/routes/PsbtSignForm.inputHandling.test.jsx', LITECOIN, [
        "lets the user change the network and parses the paste for that network",
    ]),
    ...pins('test/unit/routes/PsbtSignForm.ownAddressPicker.test.jsx', LITECOIN, [
        "keeps a cross-network signing address and disables an address that can't sign",
    ]),
    ...pins('test/unit/routes/Receive.keyboard.test.jsx', EXPLORERS, [
        "tabs through controls in their visual order",
        "tabs through the wrapping hero in visual order at 360px",
        "tabs through the wrapping hero in visual order at 1280px",
    ]),
    ...pins('test/unit/mobile/addWatchTargetsScratch.test.js', BRANDING, [
        'creates two idempotent watch targets without changing the existing targets',
    ]),
    ...pins('test/unit/routes/SellOwnershipForm.render.test.jsx', LITECOIN, [
        "validates the price token, expiration, and memo before review",
        "never renders the previous network source while the selected network loads",
    ]),
    ...pins('test/unit/routes/SellOwnershipForm.uiRulings.test.jsx', LITECOIN, [
        "switches Network, keeps a cross-chain source pick, and clears the old price token",
    ]),
    ...pins('test/unit/routes/Send.advanced.test.jsx', PARITY_H6, [
        "counts memo UTF-16 units and refuses the network-invalid length before compose",
    ]),
    ...pins('test/unit/routes/Send.chainDefault.test.jsx', LITECOIN, [
        "a successful send on Litecoin writes Litecoin as the last-used mainnet chain",
        "a send that fails writes nothing",
    ]),
    ...pins('test/unit/routes/Send.encoderFieldErrors.test.jsx', LITECOIN, [
        "puts a plain minimum-rate sentence under the fee field",
        "refuses Review for a custom rate above the chain maximum",
        "puts the shortfall under the amount field in the coin units",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/Send.pasteAddressChain.test.jsx', LITECOIN, [
        "moves Send to the chain the address belongs to",
    ]),
    ...pins('test/unit/routes/Send.pasteSchemeChain.test.jsx', LITECOIN, [
        "moves a bitcoin: link on a shared-format testnet address to bitcoin-testnet",
        "keeps the open chain when the link scheme already matches it",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/Send.rbfCapability.test.jsx', PARITY_H1, [
        "is off and disabled on Dogecoin with no stored fee entry",
        "stays off on Dogecoin when a stored entry says rbfByDefault true",
    ]),
    ...pins('test/unit/routes/Send.sharedRules.test.jsx', MULTI_SEND_MEMOS, [
        "puts Send-specific help on recipient and amount fields and uses AmountField for added rows",
    ]),
    ...pins('test/unit/routes/Send.spentCoinsRefresh.test.jsx', LITECOIN, [
        "reads the balance again when the wallet refused the send before signing",
        "reads the balance again when the node refused the send over spent coins",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/Settings.adsSummary.test.jsx', PARITY_H15, [
        "shows the per-transaction amount in the display currency",
        "shows the same line while testnet is active",
        "shows off when the per-transaction amount is none",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/Settings.directPages.test.jsx', PARITY_H15, [
        "g-backup /^Publish labels on-chain/ opens on its form with no intro button and no Cancel",
        "g-backup /^Restore contacts/ opens on its form with no intro button and no Cancel",
        "the backup-publish page does not repeat its title in a section heading",
        "the backup-restore page does not repeat its title in a section heading",
        "maps every cataloged setting on a row-list page to a row that exists",
        "\"donation\" surfaces the Automatic Donations row on Network and Fees",
    ]),
    ...pins('test/unit/routes/Settings.directPages.test.jsx', BRANDING, [
        "links the full license externally and Back returns from About to Settings",
    ]),
    ...pins('test/unit/routes/Settings.groupRows.test.jsx', PARITY_H15, [
        "lays Advanced out under one Developer heading and opens each developer tool directly",
        "dims Developer options while Developer mode is off, with no badge and no chevron",
        "opens Developer options once Developer mode is on, with its switches and choice inline",
        "resolves the retired Regtest networks and Custom networks pages to Test Networks",
        "opens a network page from its id and the faucet with its own header",
    ]),
    ...pins('test/unit/routes/Settings.hardwareBackupRows.test.jsx', PARITY_H15, [
        "keeps every row on a software wallet",
    ]),
    ...pins('test/unit/routes/Settings.loading.test.jsx', PARITY_H15, [
        "renders the ads sub-page through the shared Settings template",
    ]),
    ...pins('test/unit/routes/Settings.mobile.test.jsx', PARITY_H15, [
        "keeps the donation page and onboarding choices readable without forced word breaks",
        "renders the ads section without a fixed-width overflow",
        "keeps destructive actions rendered in narrow sections",
    ]),
    ...pins('test/unit/routes/Settings.networkPage.test.jsx', PARITY_H15, [
        "leaves the Fee strategy and Automatic donations rows as they were",
    ]),
    ...pins('test/unit/routes/Settings.privacyInline.test.jsx', PARITY_H15, [
        "is About first, then eight groups under Account and Preferences",
        "opens the donations page for the old Donations group",
    ]),
    ...pins('test/unit/routes/Settings.privacySummary.test.jsx', PARITY_H15, [
        "shows the default-on switches on when nothing is stored for them",
        "reads the stored on state of the switches that default off",
    ]),
    ...pins('test/unit/routes/Settings.search.test.jsx', PARITY_H15, [
        "omits redundant inline descriptions and keeps useful ones compact",
        "finds \"donation\" as Automatic Donations under Network and Fees",
        "exposes the donation drilldown as the Network and Fees page",
    ]),
    ...pins('test/unit/routes/sharedFormFieldHelp.test.jsx', PARITY_H10, [
        "Create order: Network tip carries the line that used to sit under the field",
    ]),
    ...pins('test/unit/routes/SharedListDirectory.test.jsx', LITECOIN, [
        "renders one unavailable line for each failed chain",
    ]),
    ...pins('test/unit/routes/SignatureForms.inputHandling.test.jsx', LITECOIN, [
        "shows the complete selected address and updates it with the signing network",
        "accepts wrapped base64 and verifies against the selected network",
    ]),
    ...pins('test/unit/routes/sleep_form_chain_picker.test.jsx', LITECOIN, [
        "retargets the locked address and address picker when the network changes",
    ]),
    ...pins('test/unit/routes/SleepForm.addressLockState.test.jsx', BRANDING, [
        "refuses an address that is already locked until a later block",
        "refuses an address that is locked for good",
        "refuses at sign time when another surface locked the address after review",
    ]),
    ...pins('test/unit/routes/StakeNew.lanes.test.jsx', LITECOIN, [
        "opens contract staking for a wallet with only a Litecoin address and keeps validator staking closed",
    ]),
    ...pins('test/unit/routes/SwapDetail.test.jsx', EXPLORERS, [
        "shows Actions first and chosen, every action one ActionList row",
        "holds the expiry, network, owner, transaction and lists under Details",
    ]),
    ...pins('test/unit/routes/SweepForm.helpTips.test.jsx', PARITY_H6, [
        "gives From and Destination address a help button on the label, and the lone memo none",
    ]),
    ...pins('test/unit/routes/SweepForm.refusalInView.test.jsx', PARITY_H6, [
        "focuses and scrolls to the form status when the memo holds a separator",
    ]),
    ...pins('test/unit/routes/TokenAdminForm.interactions.test.jsx', PARITY_H2, [
        "doesn't offer already-locked supply and description flags again",
        "requires a fresh lock confirmation after going back",
        "keeps the irreversible warning in confirmation instead of above the lock flags",
    ]),
    ...pins('test/unit/routes/TokenAdminForm.lockState.test.jsx', PARITY_H2, [
        "loads the preset token state at once: locked on and disabled, the rest togglable",
        "keeps every toggle disabled while the state loads",
        "shows the standard error and keeps toggles disabled when the read fails",
        "with every lock on: all toggles stay fixed and the enabled action composes nothing",
        "switching token reloads its state and resets the toggles",
        "submits only the newly turned-on locks",
    ], { wholeFile: true }),
    ...pins('test/unit/routes/TokenAdminForm.networkFaults.test.jsx', PARITY_H2, [
        "renders the lock state the record reports and composes only new locks",
    ]),
    ...pins('test/unit/routes/TokenAdminForm.screenReview.test.jsx', PARITY_H2, [
        "shows seven lock switches whose item icon stays the same when the switch flips",
    ]),
    ...pins('test/unit/routes/TokenAdminForm.sharedBlockList.test.jsx', HIDDEN_VIEW, [
        "falls back to ManageToken onAccessLists",
    ]),
    ...pins('test/unit/routes/TokenDetail.content.test.jsx', EXPLORERS, [
        "has exactly four tabs and names the attesting project in Details",
        "shows project ownership, collection relations, and guarded HTML navigation",
    ]),
    ...pins('test/unit/routes/TokenDetail.keyboard.test.jsx', HIDDEN_VIEW, [
        "reaches and activates quick actions in their visual order",
    ]),
    ...pins('test/unit/routes/TokenDetail.manageToken.test.jsx', HIDDEN_VIEW, [
        "renders and navigates for a wallet that only holds the tick",
    ]),
    ...pins('test/unit/routes/TokenDetail.tisRender.test.jsx', EXPLORERS, [
        "renders every structured Details field as inert issuer text",
    ]),
    ...pins('test/unit/routes/tokenRecordDrift.review.test.jsx', PARITY_H3, [
        "Mint stops when LOCK_MINT lands after the form opened",
        "Mint goes through when the token did not move",
    ]),
    ...pins('test/unit/routes/TradeOwnerActionForm.review.test.jsx', PARITY_H10, [
        "renders From, its own section, Memo, then Speed and Fees at the bottom",
        "sends a typed memo as MEMO, trimmed, to compose and to the signing flow",
        "refuses a memo the network would refuse, opening Memo and composing nothing",
    ]),
    ...pins('test/unit/settings/backupFormPages.layout.test.jsx', PARITY_H15, [
        "'backup-publish' is a plain form page: notice, fields, then the button, with no wrapping card",
        "'backup-restore' is a plain form page: notice, fields, then the button, with no wrapping card",
        "titles the restore page with a short Title Case title and keeps the full name in its notice",
    ]),
    ...pins('test/unit/settings/formFrame.test.jsx', PARITY_H15, [
        "frames Automatic Donations as a form page: no inline flat style, the form frame mode",
        "backup-publish follows the same form frame",
        "backup-restore follows the same form frame",
    ]),
    ...pins('test/unit/settings/LanguageNetworkFees.u57.test.jsx', PARITY_H1, [
        "never names the chain in the unsupported fee-bump line",
    ]),
    ...pins('test/unit/settings/networkFeesPages.layout.test.jsx', PARITY_H1, [
        "keeps a network with no fee bump explained in its tip, not under the switch",
    ]),
    ...pins('test/unit/shared/displayPrefs.test.jsx', BRANDING, [
        "renders one short action sentence and links to live docs",
        "renders one short message sentence and links to live docs",
        "renders one short psbt sentence and links to live docs",
    ]),
    ...pins('test/unit/shared/utils/memoLimit.test.jsx', PARITY_H6, [
        "uses the shared optional state and network limit on every input",
    ]),
    ...pins('test/unit/shared/utils/memoLimit.test.jsx', PARITY_H20, [
        "uses the same UTF-16 units as its refusal",
    ]),
    ...pins('test/unit/ui/ChainPicker.accessibleName.test.jsx', LITECOIN, [
        "distinguishes two pickers on one screen, which is the cross-chain case",
        "lists every network with its ticker and kind and closes on Escape without a change",
    ]),
    ...pins('test/unit/ui/formFieldHelp.test.js', PARITY_H6, [
        "draws a memo alone in its Memo section through MemoSection, with no label or tip",
    ]),
    ...pins('test/unit/ui/NetworkPicker.test.jsx', LITECOIN, [
        "renders one icon row per network and marks the current row",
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

export function getPartyForkExpectation(filepath, testName) {
    const marker = '/test/';
    const absoluteFile = filepath.replaceAll('\\', '/');
    const markerIndex = absoluteFile.lastIndexOf(marker);
    const file = markerIndex >= 0 ? absoluteFile.slice(markerIndex + 1) : absoluteFile;
    return expectationByTest.get(`${file}\0${testName}`);
}

export function partyForkExpectationsPlugin() {
    const runner = fileURLToPath(new URL('./party-fork-runner.js', import.meta.url));
    return {
        name: 'partywallet-fork-expectations',
        config: () => ({ test: { runner } }),
        configResolved(config) {
            config.test.exclude.push(...wholeFileExcludes);
        },
    };
}
