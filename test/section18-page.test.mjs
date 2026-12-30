// LEAD-MODEL.md section 18, the page side: one true sentence for each case the new rules make.
// Every address is invented. Run: node --test test/section18-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT } from './mock-apis.mjs';

const SERVICES = JSON.parse(readFileSync(join(ROOT, 'sources/services.json'), 'utf8'));
const part = (x, o) => new Date(x + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const fmt = {
  esc: String, money: (n) => (n ? `$${n}` : ''), n0: (n) => Number(n).toLocaleString('en-US'),
  date: (x) => (x ? part(x, { month: 'long', day: 'numeric', year: 'numeric' }) : ''), short: (x) => (x ? part(x, { month: 'short', day: 'numeric' }) : ''),
  list: (a) => a.join(', '), lc: (s) => s[0].toLowerCase() + s.slice(1),
};
const box = { window: {}, console };
vm.createContext(box);
vm.runInContext(readFileSync(join(ROOT, 'web/config.js'), 'utf8'), box);
const PAGE = box.window.LEAD_CONFIG({ meta: { name: 'Example', asOf: '2026-12-16' }, services: SERVICES, sources: [], contractors: [], leads: [] }, fmt);

const PERMIT = { source: 'la_permits', id: '1', date: '2026-12-08', dateKind: 'issued', stage: 'issued', label: 'New pool or spa', tags: ['pool'], tier: 1, desc: '' };
const lead = (f = {}, p = {}) => ({
  id: 'x', kind: 'home', source: 'la_permits', date: '2026-12-08', title: '', type: 'New pool or spa', address: '1204 Example Terrace', city: 'Los Angeles', region: 'CA', zip: '90001', contacts: [], why: [],
  f: { group: 'project', audience: 'residential', dateKind: 'issued', stage: 'issued', plan: 'pool', tags: ['pool'], tier: 1, propType: 'house', cautions: [], services: [], permits: [{ ...PERMIT, ...p }], ...f },
});
const DONE = { stage: 'done', dateKind: 'signed_off' };
const cover = (f, p) => PAGE.whyNow(lead({ plan: 'shade', shadeJob: true, tags: [], ...f }, { label: 'Patio cover, pergola or carport', ...p }));

test('who has the cover decides the sentence', () => {
  assert.match(cover({ plan: 'cover_plan', stage: 'plan' }, { stage: 'plan', dateKind: 'plan' }), /No builder is named on the plans/);
  assert.match(cover({ plan: 'cover_plan', ownerBuilder: true }), /owner is listed as builder/);
  assert.match(cover({ openCover: true }), /open trellis still lets the midday sun through/);
  assert.match(cover(), /probably spoken for\. Offer side shades/);
  assert.match(cover({ ...DONE, group: 'owner_project', tier: 3, saleDate: '2026-07-08', daysSaleToPermit: 153 }, DONE), /The cover is finished\./);
  assert.match(PAGE.whyNow(lead({ coverHere: true })), /patio cover is on file here already/);
  assert.match(PAGE.whyNow(lead({ coverPlan: true, stage: 'plan', plan: 'cover_plan', tags: ['addition', 'covered_in_scope'] }, { stage: 'plan', dateKind: 'plan', label: 'Addition' })), /patio cover or trellis is in the plans and no builder is named/);
});

test('an old job is never called new or ready, and the seller is named as the one who filed', () => {
  const old = PAGE.whyNow(lead({ ...DONE, oldJob: true, openedYear: 2023 }, DONE));
  assert.match(old, /number is from 2023/);
  assert.doesNotMatch(old, /ready to use now/);
  assert.match(PAGE.whyNow(lead({ ...DONE, group: 'owner_project', saleDate: '2026-07-08', daysSaleToPermit: 153 }, { ...DONE, sellerJob: true })), /The seller took the permit out\./);
});

test('an ADU, a cover coming down, and a note for each caution', () => {
  assert.match(PAGE.whyNow(lead({ ...DONE, plan: 'adu', tags: ['adu'] }, { ...DONE, label: 'ADU or garage conversion', tags: ['adu'] })), /If a garage was converted, the cars have lost their cover/);
  assert.match(PAGE.whyNow(lead({ plan: 'cover_removed', tags: ['cover_removed'] }, { label: 'Patio cover taken down', tags: ['cover_removed'] })), /taking down a patio cover .* names nothing in its place/);
  for (const k of ['cover_in', 'empty_house', 'maybe_builder', 'investor', 'old_job', 'own_check']) assert.equal(PAGE.cautions(lead({ cautions: [k] })).length, 1, k);
});

test('every permit label the rules can write reads as part of a sentence', () => {
  for (const label of ['Pool work', 'ADU or garage conversion', 'Same-size windows', 'Trellis in a larger job', 'Covered patio in a larger job', 'Patio cover taken down', 'Patio being enclosed', 'Whole-house remodel']) {
    const s = PAGE.whyNow(lead({ tags: [] }, { label, tags: [] }));
    assert.ok(!s.includes('for ' + label), `${label}: ${s}`);
    assert.doesNotMatch(s, /undefined|null/);
  }
});

test('a fixed data set shows dates, and never how many days ago', () => {
  const M = { name: 'Example', asOf: '2026-12-16', days: 30, fixed: { from: '2026-11-16', to: '2026-12-16', soldFrom: '2026-10-18', soldTo: '2026-11-12' } };
  const sold = lead({ group: 'sold', saleDate: '2026-11-01', dateKind: 'sale', permits: [] }), cfg = box.window.LEAD_CONFIG({ meta: M, services: SERVICES, sources: [], contractors: [], leads: [] }, fmt);
  assert.match(PAGE.whyNow(sold), /45 days ago/); assert.doesNotMatch(cfg.whyNow(sold), /\bago\b/);
  assert.equal(cfg.GROUP.sold.label, 'Sold Oct 18 to Nov 12'); assert.match(cfg.GROUP.owner_project.sub, /from Nov 16 to Dec 16$/);
  assert.deepEqual([...cfg.help.chips(lead({ group: 'owner_project', saleDate: '2026-07-08' }))], ['New owner, sold July']);
});
