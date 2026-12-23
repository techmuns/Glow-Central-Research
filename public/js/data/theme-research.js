// GLOW-OWNED. The cited research behind each BUILT-IN theme's report: the market as published, and the exits.
// Adding a sector is a definition (data/theme-healthtech.js is the pattern), these two files, and its
// private-company facts under scripts/fixtures/theme-private-facts-<theme id>.json — no new drawing code.
import { DEFENCE_INDIA_CONTEXT } from './defence-india-context.js';
import { DEFENCE_INDIA_EXITS } from './defence-india-exits.js';
import { HEALTHTECH_INDIA_CONTEXT } from './healthtech-india-context.js';
import { HEALTHTECH_INDIA_EXITS } from './healthtech-india-exits.js';

const RESEARCH = {
  'defence-components': { context: DEFENCE_INDIA_CONTEXT, exits: DEFENCE_INDIA_EXITS },
  healthtech: { context: HEALTHTECH_INDIA_CONTEXT, exits: HEALTHTECH_INDIA_EXITS },
};
const NONE = Object.freeze({ context: null, exits: null });
export const researchFor = (id) => (Object.hasOwn(RESEARCH, id) ? RESEARCH[id] : NONE);
