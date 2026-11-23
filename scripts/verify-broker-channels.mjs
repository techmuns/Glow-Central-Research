// verify-broker-channels.mjs — A9 multi-channel: the broker builder reads additional reviewed channels.
// Runs the real builder over a synthetic primary capture plus an extra broker channel and asserts the
// extra channel contributes reports, a report cross-posted to two channels is deduped to one, and the
// primary channel still contributes. Offline — no Telegram, no network (uses the committed resolver data).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
let pass = 0, fail = 0;
const ok = (n, f) => { try { f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

const day = '2026-11-21';            // a recent IST day, inside the 30-day window
const tmp = mkdtempSync(join(tmpdir(), 'broker-ch-'));
const extraDir = join(tmp, 'channels');
mkdirSync(extraDir);

// The primary researchreportss capture: two reports, one of which the extra channel also carries.
writeFileSync(join(tmp, 'primary.json'), JSON.stringify({ schemaVersion: 2, channel: 'researchreportss', posts: [
  { id: 1, text: 'Motilal Oswal sees 10% UPSIDE in Reliance Industries- strong outlook', publishedAt: `${day}T08:00:00.000Z`, url: 'https://t.me/researchreportss/1' },
  { id: 2, text: 'ICICI Securities sees 12% UPSIDE in Tata Steel- margins recover', publishedAt: `${day}T08:10:00.000Z`, url: 'https://t.me/researchreportss/2' },
] }));
// The extra reviewed channel (MWIZ): a NEW report, and the SAME ICICI/Tata Steel report cross-posted.
writeFileSync(join(extraDir, 'equityresearchreportsbymwiz.json'), JSON.stringify({ schemaVersion: 2, channel: 'equityresearchreportsbymwiz', posts: [
  { id: 501, text: 'Nuvama sees 20% UPSIDE in Infosys- deal wins accelerate', publishedAt: `${day}T09:00:00.000Z`, url: 'https://t.me/EquityResearchReportsbyMWIZ/501' },
  { id: 502, text: 'ICICI Securities sees 12% UPSIDE in Tata Steel- margins recover', publishedAt: `${day}T08:10:00.000Z`, url: 'https://t.me/EquityResearchReportsbyMWIZ/502' },
] }));

const out = join(tmp, 'out.json');
execFileSync('node', [join(root, 'scripts/build-broker-reports.mjs'), join(tmp, 'primary.json'), out],
  { env: { ...process.env, BROKER_CHANNELS_DIR: extraDir, BROKER_NOW_MS: String(Date.parse(`${day}T12:00:00Z`) + 86400000) }, stdio: 'pipe' });
const reports = JSON.parse(readFileSync(out, 'utf8')).reports || [];
const has = (re) => reports.filter((r) => re.test(`${r.company || r.named || ''} ${r.broker || ''}`));

ok('the extra channel contributes a new report (Nuvama / Infosys)', () => assert.ok(has(/infosys.*nuvama|nuvama.*infosys/i).length >= 1, `${reports.length} reports total`));
ok('a report cross-posted to two channels is deduped to one', () => {
  const ts = reports.filter((r) => /tata steel/i.test(r.company || r.named || '') && /icici/i.test(r.broker || ''));
  assert.equal(ts.length, 1, `expected one ICICI/Tata Steel report, got ${ts.length}`);
});
ok('the primary channel still contributes (Motilal / Reliance)', () => assert.ok(has(/reliance.*motilal|motilal.*reliance/i).length >= 1));

rmSync(tmp, { recursive: true, force: true });
console.log(`\nverify-broker-channels: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
