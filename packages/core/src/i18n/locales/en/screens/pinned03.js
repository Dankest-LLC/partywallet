// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.pinned03.cannotEditOutsideOwner': 'List #{oldIndex} is owned by {owner}, which is not an address in this wallet. This wallet cannot edit it.',
    'screen.pinned03.cannotShareOutsideOwner': 'This list is owned by an address that is not in this wallet, so this wallet cannot share it.',
    'screen.pinned03.editPublished': 'Edit Published',
    'screen.pinned03.forkCopyHelp': 'Enter one {itemKindState, select, list {source list index} token {token} other {address}} per line. You do not own list #{oldIndex}, so the fork is a new list of these members, owned by your From address; #{oldIndex} itself never changes.{addressNotice, select, yes { Added addresses become permanent public on-chain data once the fork is published, the same as creating a new list.} other {}}',
    'screen.pinned03.items': 'Items',
    'screen.pinned03.invalidMemoCharacters': 'Memo cannot contain | or ; characters.',
    'screen.pinned03.loading': 'Loading...',
    'screen.pinned03.notActiveNetwork': 'Does not belong to the active network.',
    'screen.pinned03.notOnList': 'Not on list #{oldIndex}, so it cannot be removed: {items}.',
    'screen.pinned03.notSelectedNetwork': 'Does not belong to the selected network.',
    'screen.pinned03.publishEdit': 'Publish Edit',
    'screen.pinned03.reconcileBlocked': 'The published list holds {count, plural, one {1 address} other {# addresses}} you did not submit: {addresses}. This airdrop would pay {count, plural, one {it} other {them}}, so signing is blocked. Start a new airdrop to publish a corrected list, or pick a list you checked under Existing list.',
    'screen.pinned03.repointInactiveWarning': 'List #{oldIndex} stays live everywhere it is referenced until you repoint each consumer by hand. The wallet has no way to confirm whether that has happened, so this warning shows regardless of what you do next.',
    'screen.pinned03.repointUnknownWarning': 'Unless list-edit resolution is active on this network, list #{oldIndex} stays live everywhere it is referenced until you repoint each consumer by hand.',
    'screen.pinned03.reviewListEdit': 'Review List Edit',
    'screen.pinned03.reviewRemove': 'Review Remove',
    'screen.pinned03.semicolonNotAllowed': 'Cannot contain the ; character.',
    'screen.pinned03.shareOutsideOwner': 'The current owner, {owner}, is not an address in this wallet. A share signed by another address will be refused by the network, so this wallet cannot share it.',
    'screen.pinned03.singleHyphenNotAllowed': 'A single - is not allowed.',
    'screen.pinned03.transferOutsideOwner': 'The current owner, {owner}, is not an address in this wallet. A transfer signed by another address will be refused by the network, so this wallet cannot transfer it.',
    'screen.pinned03.unionListCannotCount': 'It combines other lists, which this wallet cannot count.',
    'screen.pinned03.unionListUnsupported': 'This list combines other lists, so this wallet cannot count its recipients. Pick a plain address or token list.',
    'screen.pinned03.waitingForFork': 'Waiting for Fork to Be Indexed',
};

addEnglish(messages);

export default messages;
