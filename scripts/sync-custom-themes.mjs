#!/usr/bin/env node
// C4 (GLOW-OWNED): copy the desk's own themes from the shared store (GET /api/custom-themes) into
// public/data/themes/custom-themes.json, which the tracker builder and the browser read. A failed read
// keeps the committed file as it is — never an empty list, which would drop every theme's tracker.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { validCustomThemes, validExclusions, CUSTOM_THEMES_FILE } from '../public/js/data/custom-themes-shared.js';

const base = process.env.CUSTOM_THEMES_BASE;
const out = resolve(import.meta.dirname, '..', 'public/data/themes', CUSTOM_THEMES_FILE);
if (!base) { console.log('CUSTOM_THEMES_BASE is not set — the committed theme list is kept.'); process.exit(0); }
let body;
try {
  const res = await fetch(new URL('/api/custom-themes', base), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  body = await res.json();
  if (!res.ok || body?.ok !== true || !Array.isArray(body.themes)) throw Error(`HTTP ${res.status} ${body?.reason || ''}`.trim());
} catch (error) {
  console.log(`::warning::The shared theme list could not be read (${String(error?.message || error).slice(0, 120)}); the committed list is kept.`);
  process.exit(0);
}
const themes = validCustomThemes(body);
const doc = { _provenance: 'The desk’s own themes, created on the dashboard (News · Themes · New theme) and copied from the shared store by scripts/sync-custom-themes.mjs before each tracker build.', version: 1, revision: body.revision ?? null, updatedAt: body.updatedAt ?? null, themes,
  // G5: companies the desk took out of a theme — the tracker leaves them out of every count.
  exclusions: validExclusions(body) };
const next = `${JSON.stringify(doc, null, 1)}\n`;
if (existsSync(out) && readFileSync(out, 'utf8') === next) { console.log(`custom-themes.json unchanged: ${themes.length} theme(s)`); process.exit(0); }
writeFileSync(`${out}.tmp`, next); renameSync(`${out}.tmp`, out);
console.log(`custom-themes.json: ${themes.length} theme(s) → ${out}`);
