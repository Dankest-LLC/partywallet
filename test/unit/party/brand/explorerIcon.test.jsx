// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EXPLORER_LOGO_FILES, explorerLogoUrl } from '../../../../packages/core/src/branding/branding.js';
import { XChainExplorerIcon } from '../../../../packages/core/src/shared/components/ExplorerFavicon.jsx';

describe('PartyWallet explorer icon', () => {
    it('shows the TokenScan mark for the explorer row, which opens TokenScan', () => {
        expect(EXPLORER_LOGO_FILES.xchain).toBe('explorer-tokenscan.png');
        expect(explorerLogoUrl('xchain')).toMatch(/explorer-tokenscan/);
        const { container } = render(<XChainExplorerIcon />);
        expect(container.querySelector('img').getAttribute('src')).toMatch(/explorer-tokenscan/);
    });
});

describe('PartyWallet history explorer link', () => {
    it('gives the TokenScan link the TokenScan mark, never the wallet favicon', async () => {
        const source = (await import('../../../../packages/core/src/shared/routes/HistoryDetailCard.jsx?raw')).default;
        const tokenscanLink = source.slice(source.indexOf("id: 'tokenscan'"), source.indexOf("id: 'tokenscan'") + 300);
        expect(tokenscanLink).toContain("explorerLogoUrl('xchain')");
        expect(tokenscanLink).not.toContain('faviconUrl()');
    });
});
