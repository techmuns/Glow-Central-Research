// GLOW-OWNED (founder, 9 Dec 2026): one of Private Market's own tabs. It is a view of the same module
// as Funding rounds (private-market-news.js), so the feeds, scope and filters are shared, not copied.
import { TAB_META } from './catalog.js';
import { renderSection, destroy as destroyBase } from './private-market-news.js';

export const meta = TAB_META['private-sector-news'];
export function render(ctx) { renderSection('news', ctx); }
export function destroy() { destroyBase(); }
