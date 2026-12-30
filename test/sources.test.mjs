// Each real source against a mock of its own host: first what it makes of a healthy answer,
// then every way it can fail (references/automation.md). Names and records are invented
// (mock-apis.mjs), and no test may reach a real host (no-network.mjs).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { mock, workspace, scan, run, json, healthy, abcPage, KEYS, CORE, PEOPLE, FIRMS, NOW, PW, ROOT, SM, LA_ISSUED, ABC_DAY } from './mock-apis.mjs';

const files = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map((f) => join(d, f)).filter((f) => statSync(f).isFile()) : []);
const LATER = { '3h': '2026-12-16T23:00:00Z', '12h': '2026-12-17T07:59:00Z', '30h': '2026-12-18T02:00:00Z' }; // all but the last are still Dec 16 in California
const tooMany = (s) => ({ status: 429, headers: { 'Retry-After': String(s) } });
const on = (key, answer) => (k, n, q) => (k === key ? (typeof answer === 'function' ? answer(n, q) : answer) : null);
// What "answers, but not with what we can read" looks like at each host.
const UNREADABLE = { santa_monica: { text: 'a,b\n1,2\n' }, abc: { text: '<html><body><h1>Our new site</h1></body></html>' } };
const EMPTY = (k) => (/^la_/.test(k) && k !== 'la_sales' ? { body: [] } : k === 'santa_monica' ? { text: `${SM.split('\r\n')[0]}\r\n` } : k === 'abc' ? { text: abcPage([]) } : { body: { features: [] } });
// ABC keeps the report of every past day, so when the site fails its saved days still count and
// the source is "partial" where the others are "down", "capped" or "auth".
const DAYS_SAVED = /abc: 23 report days, 20 from the saved archive, 3 not read, 3 filings/;

describe('healthy answers', { concurrency: 4 }, () => {
  test('one full scan: every source connected, every record treated as the model says', async () => {
    const ws = workspace(), m = await mock(), summary = join(ws, 's.md'), r = await scan(ws, m, { env: { GITHUB_STEP_SUMMARY: summary } }); await m.close();
    assert.equal(r.code, 0, r.out);
    for (const k of KEYS) assert.equal(r.src(k).status, 'ok', `${k}: ${r.src(k).detail}`);
    // Anaheim new business licenses: checked and not used (no terms of use). Never called, never listed as live.
    assert.equal(m.hits.anaheim_newbiz, undefined, 'the Anaheim business layer is never fetched'); assert.ok(!r.data.sources.some((s) => s.key === 'anaheim_newbiz'));
    assert.match(r.data.checked.map((c) => `${c.name} ${c.why}`).join('\n'), /Anaheim new business licenses The layer publishes no terms of use/);
    assert.equal(r.src('la_sales').calls, 3, 'two pages of sales and one parcel lookup');

    // A sale and a later permit on one parcel are one lead. A permit from before the sale was the seller's.
    const deck = r.lead(/^103 Example/), seller = r.lead(/^105 Example/), pool = r.lead(/^101 Example/);
    assert.deepEqual([deck.f.group, deck.f.daysSaleToPermit, deck.type, deck.f.saleDate], ['owner_project', 39, 'Sold, then new deck, patio or balcony', '2026-11-01']);
    assert.deepEqual([seller.f.group, seller.f.permits[0].beforeSale, seller.f.daysSaleToPermit, seller.date], ['sold', true, undefined, '2026-12-14']);
    assert.deepEqual([pool.f.group, pool.f.pool, pool.f.propType, pool.zip], ['sold', true, 'house', '90001']);
    for (const k of ['shared_building', 'not_home', 'vacant']) assert.equal(r.drop(k, 'la_sales'), 1, k);
    // EPIC-LA: issued and finished cases, and a rebuild after a fire left out
    assert.deepEqual([r.lead(/^201 Sample/).f.daysSaleToPermit, r.lead(/^44 Finished/).f.stage, r.drop('fire_rebuild', 'epic')], [157, 'done', 1]);
    // Certificates: a contractor with a license, and "Owner-Builder" with license 0, which is no company
    const glim = r.lead(/^202 Sample/).contacts.find((c) => c.partner), own = r.lead(/^207 Sample/);
    assert.deepEqual([glim.org, glim.role, glim.license, glim.address, glim.on], ['Glimmer Pools Inc', 'Pool builder', '123456', '1 Contractor Way, Van Nuys, CA', 'new pool or spa sign-off'], 'kept as published'); assert.equal(glim.mailable, false, 'LA sign-offs give no ZIP');
    assert.equal(glim.licenseUrl, 'https://www.cslb.ca.gov/OnlineServices/CheckLicenseII/CheckLicense.aspx', 'the search page: the detail page opened cold shows an empty form');
    assert.ok(r.data.contractors.every((c) => !c.licenseUrl || (c.licenseUrl.endsWith('CheckLicense.aspx') && /^\d+$/.test(c.license))), 'the number is its own field');
    assert.deepEqual([own.contacts.length, own.f.ownerBuilder, own.why.some((w) => /^c_(co|phone|lic)$/.test(w.id))], [1, true, false]);
    // Anaheim: entities decoded, a company's phone kept, a person hidden with the phone, a rival dropped
    const fern = r.lead(/^301 W/).contacts.find((c) => c.org);
    assert.deepEqual([fern.org, fern.phone], ['Fernwhistle Pools & Spas Inc', '(714) 202-0123']);
    assert.equal(r.lead(/^302 W/).contacts.length, 1); assert.equal(r.drop('competitor', 'anaheim_permits'), 1);
    assert.deepEqual([r.lead(/^304 W/).f.stage, r.lead(/^304 W/).f.ownerBuilder, r.lead(/^304 W/).f.county], ['done', true, 'Orange County']);
    // ABC: a trade name; an application with a placeholder for a name; sealed bottles; another county
    const tav = r.lead(/Thistledown/), noName = r.lead(/702 W Main/);
    assert.deepEqual([tav.f.licenseLabel, tav.f.actionKind, tav.contacts.length], ['On-Sale General - Eating Place', 'new', 1]);
    assert.deepEqual([noName.title, noName.contacts[0].org, noName.f.named], ['On-sale license application, 702 W Main St', undefined, undefined]);
    assert.equal(r.drop('off_sale', 'abc'), 1); assert.ok(!r.lead(/Bay St|Far Away/));
    // The smaller cities: last activity in California time, a month with no day, two jobs on one permit number
    assert.deepEqual([r.lead(/^205 Sample/).date, r.lead(/^205 Sample/).f.dateKind], ['2026-12-14', 'activity']);
    assert.deepEqual([r.lead(/^204 Sample/).f.dateKind, r.lead(/^204 Sample/).f.valuation, r.lead(/^204 Sample/).zip], ['month', 170000, '90210']);
    assert.ok(r.lead(/^401 Kraemer/).f.ownerBuilder && r.lead(/^402 Kraemer/)); assert.ok(r.lead(/^203 Sample/));
    // Business files: the suite, a private name and a placeholder left out, and repeats counted
    const nail = r.lead(/Saffron Nail/);
    assert.deepEqual([nail.address, nail.f.segment, nail.contacts[1].address], ['501 Wilshire Blvd, Unit 100', 'store', '2 Mail St, Torrance 90504']);
    assert.deepEqual([r.drop('person_name', 'la_newbiz'), r.drop('not_storefront_type', 'la_newbiz'), r.drop('outside_area', 'long_beach_biz'), r.drop('person_name', 'long_beach_biz')], [2, 1, 1, 1], 'a trade name that reads as a person is blanked in the adapter, then left out');
    assert.equal(r.drop('duplicate', 'long_beach_biz'), 1, 'a repeated row is counted as a duplicate');
    assert.equal(r.lead(/Pellbrook/).f.segment, 'dining');
    assert.equal(r.data.sources.find((s) => s.key === 'beverly_hills').window, 'Month of issue only: this month and last'); assert.equal(r.data.sources.find((s) => s.key === 'la_permits').window, 'Last 30 days');
    assert.equal(r.lead(/^206 Sample/).f.stage, 'plan'); assert.equal(r.drop('plan_early', 'la_submitted'), 1);

    // No private name on disk, on the page or in a log; no company or address in a log or the run summary.
    for (const f of [...files(join(ws, '.cache')), ...files(join(ws, 'data'))]) for (const p of PEOPLE) assert.ok(!readFileSync(f, 'utf8').toLowerCase().includes(p.toLowerCase()), `${p} is in ${f.slice(ws.length)}`);
    for (const text of [r.out, readFileSync(summary, 'utf8')]) { for (const p of [...PEOPLE, ...FIRMS]) assert.ok(!text.toLowerCase().includes(p.toLowerCase()), `${p} is in a log`); assert.ok(!/(example|sample|kraemer|wilshire|main) (ave|st|dr|blvd)/i.test(text)); }
  });

  test('requests: no private field is asked for, and the tool gives a plain name', async () => {
    const ws = workspace(), m = await mock(); await scan(ws, m); await m.close();
    for (const { key, q, headers } of m.requests) { assert.ok(!/ownername|principal|applicant|project_?name|notes|LastSaleAmount/i.test(q), `${key} asks for a private field`); assert.equal(headers['user-agent'], 'public-records-collector/1.0'); assert.ok(!headers['x-app-token']); }
    const code = readFileSync(join(ROOT, 'scripts/adapters.mjs'), 'utf8');
    assert.match(code, /client\('data\.lacity\.org', 1000/); assert.match(code, /client\('data\.santamonica\.gov', 10e3/); // the gaps their robots.txt asks for
  });

  test('a bad row never costs the rest', async () => {
    const ws = workspace(), m = await mock((k, n, q) => {
      const h = healthy(k, q); if (k === 'parcels') return h;
      if (h.body) { (h.body.features || h.body).push(h.body.features ? { attributes: null } : null); return h; }
      return { ...h, text: k === 'santa_monica' ? `${h.text}short,row\r\n` : h.text.replace('<tbody>', '<tbody><tr><td>junk</td></tr>') };
    });
    const r = await scan(ws, m), good = workspace(), m2 = await mock(), ref = await scan(good, m2); await m.close(); await m2.close();
    assert.equal(r.code, 0, r.out); for (const k of KEYS) assert.equal(r.src(k).status, 'ok', k);
    assert.equal(r.data.leads.length, ref.data.leads.length); assert.match(r.src('placentia').detail, /1 row could not be read/);
  });
});

// ============================================================ every failure, for every source
describe('each source, every way to fail', { concurrency: 8 }, () => {
  for (const key of KEYS) {
    const abc = key === 'abc', only = [key];
    // A scan that must show what the saved pull held: same records, same leads, and the number
    // restored in the log. A crash inside the fallback would keep the leads and lose the count.
    const held = (r, good, status, what) => {
      assert.equal(r.src(key).status, abc && status !== 'paused' ? 'partial' : status, `${what}: ${r.out}`);
      assert.equal(r.records(key), good.records(key), `${what}: records`); assert.equal(r.data.leads.length, good.data.leads.length, `${what}: leads`);
      if (abc && status !== 'paused') assert.match(r.out, DAYS_SAVED, what); else assert.match(r.out, new RegExp(`^${key}: .*, ${good.records(key)} from the saved pull`, 'm'), what);
      assert.ok(!/Error at|TypeError/.test(r.out), `${what}: a crash, not handled trouble`);
    };

    test(`${key}: a short wait is waited out`, async () => {
      const ws = workspace(), m = await mock(on(key, (n) => (n === 1 ? tooMany(1) : null))), r = await scan(ws, m, { only }); await m.close();
      assert.equal(r.code, 0, r.out); assert.equal(r.src(key).status, 'ok'); assert.ok(r.src(key).waited >= 1);
    });

    test(`${key}: a long limit falls back, is remembered, and is not called again until it clears`, async () => {
      const ws = workspace(); let m = await mock(); const good = await scan(ws, m, { only }); await m.close();
      assert.ok(good.data.leads.length > 0, 'the mock gives this source at least one lead');
      m = await mock(on(key, tooMany(40000))); let r = await scan(ws, m, { only }); await m.close(); // about 11 hours
      held(r, good, 'capped', 'capped'); assert.equal(r.code, 0); assert.equal(m.hits[key], 1, 'one call, then stop');
      m = await mock(); r = await scan(ws, m, { only, now: LATER['3h'] }); await m.close();
      held(r, good, 'paused', 'paused'); assert.deepEqual(m.hits, {}, 'no calls against a closed limit'); assert.equal(r.code, 0);
      m = await mock(); r = await scan(ws, m, { only, now: LATER['30h'], args: [] }); await m.close();
      assert.equal(r.src(key).status, 'ok', r.out); assert.equal(json(ws, '.cache/health.json').sources[key].retryAt, null);
    });

    test(`${key}: an outage is retried, falls back, and asks for a person after four`, async () => {
      const ws = workspace(); let m = await mock(); const good = await scan(ws, m, { only }); await m.close(); const codes = [];
      for (let i = 0; i < 4; i++) { m = await mock(on(key, i % 2 ? { reset: true } : { status: 503 })); const r = await scan(ws, m, { only }); await m.close(); held(r, good, 'down', i % 2 ? 'no connection' : '503'); assert.equal(m.hits[key], 3, 'three tries'); codes.push(r.code); }
      assert.deepEqual(codes, [0, 0, 0, 4]);
      m = await mock(); const r = await scan(ws, m, { only }); await m.close(); assert.equal(r.code, 0); assert.equal(r.src(key).failStreak, 0);
    });

    test(`${key}: refused, missing, unreadable and empty answers all keep the saved records`, async () => {
      const ws = workspace(); let m = await mock(); const good = await scan(ws, m, { only }); await m.close();
      const tell = (r) => r.src(key).detail;
      m = await mock(on(key, { status: 403 })); let r = await scan(ws, m, { only }); await m.close();
      held(r, good, 'auth', '403'); assert.match(tell(r), /refused the request \(HTTP 403\)/); if (!abc) { assert.equal(r.code, 4); assert.equal(r.src(key).label, 'Request refused'); }
      m = await mock(on(key, { status: 404 })); r = await scan(ws, m, { only }); await m.close();
      held(r, good, 'down', '404'); assert.match(tell(r), /missing \(HTTP 404\)/); assert.equal(m.hits[key], 1, 'a missing page is not asked for again');
      m = await mock(on(key, UNREADABLE[key] || { text: '<html><body>Down for maintenance</body></html>' })); r = await scan(ws, m, { only }); await m.close();
      held(r, good, 'down', 'unreadable');
      m = await mock(on(key, EMPTY(key))); r = await scan(ws, m, { only }); await m.close();
      if (abc) { assert.equal(r.src(key).status, 'ok'); assert.equal(r.records(key), good.records(key)); } else { held(r, good, 'down', 'empty'); assert.match(tell(r), CORE.includes(key) ? /no records at all/ : /far fewer records|did not have the expected columns/); }
      if (!['abc', 'santa_monica'].includes(key)) { // a field that no longer exists: an error inside a 200 at ArcGIS, a 400 at Socrata
        m = await mock(on(key, /^la_/.test(key) && key !== 'la_sales' ? { status: 400, body: { message: 'no such column' } } : { body: { error: { code: 400, message: 'Invalid field' } } })); r = await scan(ws, m, { only }); await m.close();
        held(r, good, 'down', 'fields changed'); assert.match(tell(r), /did not accept the query/); assert.equal(m.hits[key], 1);
      }
    });

    test(`${key}: nothing saved yet and nothing to read: nothing is published`, async () => {
      for (const a of [{ status: 503 }, { status: 404 }, tooMany(40000)]) { const ws = workspace(), m = await mock(on(key, a)), r = await scan(ws, m, { only }); await m.close(); assert.equal(r.code, 2, r.out); assert.match(r.src(key).detail, /No earlier pull to fall back on/); }
    });
  }

  test('an ArcGIS layer made private, and a saved pull over three days old, ask for a person', async () => {
    const ws = workspace(), only = ['placentia']; let m = await mock(); await scan(ws, m, { only }); await m.close();
    m = await mock(on('placentia', { body: { error: { code: 499, message: 'Token Required' } } })); let r = await scan(ws, m, { only }); await m.close(); assert.equal(r.src('placentia').status, 'auth'); assert.equal(r.code, 4);
    m = await mock(on('placentia', { status: 503 })); r = await scan(ws, m, { only, now: '2026-12-21T20:00:00Z' }); await m.close(); assert.equal(r.code, 4); assert.equal(r.records('placentia'), 2);
  });
});

// ============================================================ trouble part way
describe('stopped part way', { concurrency: 6 }, () => {
  test('sales: trouble on the second page keeps the first, and the saved pull fills the rest', async () => {
    const ws = workspace(), only = ['la_sales']; let m = await mock(); const good = await scan(ws, m, { only }); await m.close();
    m = await mock(on('la_sales', (n, q) => (+q.get('resultOffset') ? { status: 503 } : null))); let r = await scan(ws, m, { only }); await m.close();
    assert.equal(r.src('la_sales').status, 'partial'); assert.match(r.out, /la_sales: .* 6 records in the window, 2 from the saved pull/); assert.equal(r.data.leads.length, good.data.leads.length); assert.equal(r.code, 0);
    assert.equal(json(ws, '.cache/last-good/la_sales.json').leads.length, 6, 'a part pull never shrinks the saved one');
    m = await mock(on('la_sales', (n, q) => (+q.get('resultOffset') ? tooMany(40000) : null))); r = await scan(ws, m, { only }); await m.close(); assert.equal(r.src('la_sales').status, 'partial');
    m = await mock(); r = await scan(ws, m, { only, now: LATER['3h'] }); await m.close(); assert.equal(r.src('la_sales').status, 'paused'); assert.deepEqual(m.hits, {});
  });

  for (const [key, field] of [['epic', 'COMPLETE_DATE'], ['anaheim_permits', 'permitfinalized']]) test(`${key}: the finished list fails, the issued one is kept`, async () => {
    const ws = workspace(), only = [key]; let m = await mock(); await scan(ws, m, { only }); await m.close();
    const bad = on(key, (n, q) => (q.get('where').includes(field) ? { status: 503 } : null)), codes = []; let r;
    for (let i = 0; i < 4; i++) { m = await mock(bad); r = await scan(ws, m, { only }); await m.close(); assert.equal(r.src(key).status, 'partial'); assert.match(r.out, new RegExp(`^${key}: .* 4 records in the window, 1 from the saved pull`, 'm')); codes.push(r.code); }
    assert.deepEqual(codes, [0, 0, 0, 4], 'a step that keeps failing inside a working source is raised'); assert.match(r.src(key).detail, /4 scans in a row/);
  });

  test('City of LA files: trouble after a full page keeps that page', async () => {
    const ws = workspace(), many = Array.from({ length: 5000 }, (_, i) => ({ ...LA_ISSUED[1], permit_nbr: `26016-90000-${10000 + i}`, apn: '', work_desc: 'Office', permit_sub_type: 'Commercial', use_desc: 'Office' })), m = await mock(on('la_permits', (n, q) => (+q.get('$offset') ? { status: 503 } : { body: [...many.slice(1), LA_ISSUED[0]] })));
    const r = await scan(ws, m, { only: ['la_permits'] }); await m.close();
    assert.equal(r.src('la_permits').status, 'partial'); assert.equal(r.records('la_permits'), 5000); assert.equal(r.data.leads.length, 1);
  });

  test('ABC: some days fail; the days already read are saved and only the rest are asked for next time', async () => {
    const ws = workspace(), only = ['abc']; let m = await mock(on('abc', (n) => (n > 10 ? { status: 503 } : null))), r = await scan(ws, m, { only }); await m.close();
    assert.equal(r.src('abc').status, 'partial'); assert.match(r.out, /abc: 23 report days, 0 from the saved archive, 13 not read, 3 filings/); assert.match(r.src('abc').detail, /13 of 23 daily reports could not be read/);
    const saved = json(ws, '.cache/abc-days.json'); assert.ok(saved['2026-12-14'].rows.length === 2 && !('2026-12-15' in saved), 'a recent empty day may only be late, so it is asked for again');
    m = await mock(); r = await scan(ws, m, { only }); await m.close();
    assert.equal(r.src('abc').status, 'ok'); assert.match(r.out, /abc: 23 report days, 7 from the saved archive, 0 not read, 3 filings/); assert.equal(m.hits.abc, 16);
    m = await mock(on('abc', { status: 404 })); r = await scan(ws, m, { only }); await m.close(); // the page is gone: the archive still answers
    assert.match(r.out, /abc: 23 report days, 20 from the saved archive, 3 not read, 3 filings/); assert.equal(r.data.leads.length, 2);
  });

  test('ABC: a changed table is trouble, never an empty day', async () => {
    const ws = workspace(), m = await mock(on('abc', (n, q) => ({ text: abcPage(ABC_DAY[q.get('RPTDATE')] || [], ['A', 'B', 'C']) }))), r = await scan(ws, m, { only: ['abc'] }); await m.close();
    assert.equal(r.code, 2); assert.match(r.src('abc').detail, /its layout may have changed/);
  });

  test('parcel lookups: trouble loses no lead, says why, and the next scan finishes', async () => {
    const only = ['la_sales', 'la_cofo', 'santa_monica'];
    for (const [answer, why] of [[{ status: 503 }, /did not answer/], [tooMany(40000), /rate limit/], [{ status: 404 }, /missing \(HTTP 404\)/], [{ status: 403 }, /refused/], [{ body: { error: { code: 400 } } }, /did not accept/]]) {
      const ws = workspace(); let m = await mock(on('parcels', answer)), r = await scan(ws, m, { only }); await m.close();
      assert.equal(r.src('la_sales').status, 'partial', r.out); assert.match(r.src('la_sales').detail, why); assert.match(r.src('la_sales').detail, /3 of 3 parcels/); assert.match(r.out, /parcels: 3 named on permits, 3 asked for, 0 answered, 0 known, 3 left/);
      assert.ok(r.lead(/^202 N Sample/) && r.lead(/^203 Sample/), 'the permits stay, on their own address'); assert.equal(r.lead(/^202 N Sample/).f.useCode, undefined); assert.equal(r.code, 0);
      if (answer.status === 429) { m = await mock(); r = await scan(ws, m, { only, now: LATER['3h'] }); await m.close(); assert.equal(m.hits.parcels, undefined, 'no lookups against a closed limit'); }
      m = await mock(); r = await scan(ws, m, { only, now: LATER['30h'] }); await m.close();
      assert.equal(r.src('la_sales').status, 'ok', r.out); assert.equal(r.lead(/^202 Sample/).f.useCode, '0100');
      m = await mock(on('parcels', answer)); r = await scan(ws, m, { only, now: LATER['30h'] }); await m.close(); assert.equal(m.hits.parcels, undefined, 'saved answers are used for a week');
    }
  });

  test('parcel lookups that fail four scans in a row ask for a person; old answers are used meanwhile', async () => {
    const ws = workspace(), only = ['la_sales', 'la_cofo']; let m = await mock(), r; await scan(ws, m, { only }); await m.close(); const codes = [];
    const c = json(ws, '.cache/parcels.json'); for (const k in c) c[k].t -= 9 * 864e5; writeFileSync(join(ws, '.cache/parcels.json'), JSON.stringify(c));
    for (let i = 0; i < 4; i++) { m = await mock(on('parcels', { status: 503 })); r = await scan(ws, m, { only }); await m.close(); codes.push(r.code); assert.equal(r.lead(/^202 Sample/).f.useCode, '0100'); assert.match(r.src('la_sales').detail, /2 use the answer from an earlier scan/); }
    assert.deepEqual(codes, [0, 0, 0, 4]);
  });

  test('sales down: permits still look up nothing, use saved parcels, and the page goes out', async () => {
    const ws = workspace(), only = ['la_sales', 'la_cofo']; let m = await mock(); const good = await scan(ws, m, { only }); await m.close();
    m = await mock(on('la_sales', { status: 503 })); const r = await scan(ws, m, { only }); await m.close();
    assert.equal(r.code, 0); assert.equal(r.data.leads.length, good.data.leads.length); assert.equal(m.hits.parcels, undefined);
  });
});

// ============================================================ running it for months
describe('operations', { concurrency: 4 }, () => {
  test('one source down leaves the other thirteen alone', async () => {
    const ws = workspace(), m = await mock(on('epic', { status: 503 })), r = await scan(ws, m); await m.close();
    for (const k of KEYS) assert.equal(r.src(k).status, k === 'epic' ? 'down' : 'ok'); assert.equal(r.code, 4, 'a source with nothing to fall back on needs a person');
  });
  test('--without leaves no trace of a source, and --rescore calls nothing', async () => {
    const ws = workspace(), m = await mock(); await scan(ws, m); const before = m.requests.length, one = json(ws, 'data/leads.json');
    const r = await run(ws, 'collect.mjs', ['--rescore']); assert.equal(r.code, 0, r.out); assert.equal(m.requests.length, before);
    const two = json(ws, 'data/leads.json'); assert.deepEqual(two.leads, one.leads); assert.deepEqual(two.meta.dropped, one.meta.dropped, 'the counts survive a re-score, repeats included');
    await run(ws, 'collect.mjs', ['--rescore', '--without', 'abc,la_sales']); const three = json(ws, 'data/leads.json'); await m.close();
    assert.ok(!three.sources.some((s) => ['abc', 'la_sales'].includes(s.key))); assert.ok(!three.leads.some((l) => l.f.sources.includes('abc') || l.f.group === 'sold' || l.f.saleDate)); assert.ok(three.leads.length > 5);
  });
  test('the new year: December records survive a January scan', async () => {
    const ws = workspace(), m = await mock(), r = await scan(ws, m, { now: '2027-01-04T20:00:00Z', only: ['la_permits', 'beverly_hills'] }); await m.close();
    assert.ok(r.lead(/^103 N Example/)); assert.ok(r.lead(/^204 Sample/), 'last month is December of last year');
    assert.match(decodeURIComponent(m.requests.find((x) => x.key === 'beverly_hills').q.replace(/\+/g, ' ')), /ISSUED_YEAR = '2027' AND ISSUED_MONTH IN \('01','1'\)\) OR \(ISSUED_YEAR = '2026' AND ISSUED_MONTH IN \('12','12'\)/);
  });
  test('saved history: carries what a scan needs, never raw samples or reports', async () => {
    const ws = workspace(), m = await mock(); await scan(ws, m); await m.close();
    const { mkdirSync, rmSync } = await import('node:fs'); mkdirSync(join(ws, '.cache/samples')); writeFileSync(join(ws, '.cache/samples/raw.json'), '{"x":1}'); writeFileSync(join(ws, '.cache/pull-report.txt'), 'x');
    mkdirSync(join(ws, '.cache/api-example')); writeFileSync(join(ws, '.cache/api-example/1.json'), '{"v":1}'); writeFileSync(join(ws, '.cache/scratch.json'), '{}'); writeFileSync(join(ws, '.cache/notes.mjs'), '//');
    assert.ok(existsSync(join(ws, '.cache/leads.raw.json')) && existsSync(join(ws, '.cache/stats.json')));
    const { gzipSync } = await import('node:zlib'); const kept = ['.cache/abc-days.json', '.cache/health.json', '.cache/parcels.json', ...KEYS.map((k) => `.cache/last-good/${k}.json`)];
    const before = gzipSync(JSON.stringify(Object.fromEntries(kept.map((f) => [f, readFileSync(join(ws, f)).toString('base64')])))).length;
    assert.equal((await run(ws, 'state.mjs', ['pack'], { SITE_PASSWORD: PW })).code, 0);
    assert.ok(statSync(join(ws, 'state/cache.enc')).size < before * 0.8, `the pack gzips the text, not base64 of it: ${statSync(join(ws, 'state/cache.enc')).size} against ${before}`);
    rmSync(join(ws, '.cache'), { recursive: true });
    assert.equal((await run(ws, 'state.mjs', ['unpack'], { SITE_PASSWORD: PW })).code, 0);
    const back = files(join(ws, '.cache')).map((f) => f.slice(ws.length + 1).replace(/\\/g, '/')).sort();
    assert.deepEqual(back, ['.cache/abc-days.json', '.cache/health.json', ...KEYS.map((k) => `.cache/last-good/${k}.json`), '.cache/parcels.json'].sort());
  });
  test('the job: started by hand only, one fixed end date, newest code, saved history pushed safely, a page floor', async () => {
    const y = readFileSync(join(ROOT, '.github/workflows/refresh.yml'), 'utf8'), sh = readFileSync(join(ROOT, 'scripts/publish.sh'), 'utf8');
    for (const re of [/ref: main/, /checkout@v5/, /setup-node@v5/, /bash scripts\/publish\.sh/, /VERIFY_MIN: '\d{3,}'/, /--min "\$VERIFY_MIN"/, /group: refresh/]) assert.match(y, re);
    assert.ok(!/--as-of|pages\/builds/.test(y));
    const { CLIENT } = await import('../scripts/source-info.mjs'); assert.ok(!/cron:|schedule:/.test(y), 'nothing refreshes the page on its own'); assert.match(y, /workflow_dispatch:/); assert.equal(CLIENT.schedule, undefined);
    const end = /collect\.mjs --fixed (\d{4}-\d\d-\d\d)/; assert.equal(end.exec(y)[1], end.exec(readFileSync(join(ROOT, 'package.json'), 'utf8'))[1], 'the job and npm run collect use the same end date'); assert.ok(!sh.includes('\r'), 'publish.sh keeps LF'); assert.match(readFileSync(join(ROOT, '.gitattributes'), 'utf8'), /\*\.sh text eol=lf/);
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); for (const s of Object.values(pkg.scripts)) for (const f of s.match(/scripts\/[\w-]+\.mjs/g) || []) assert.ok(existsSync(join(ROOT, f)), `${f} is named in package.json and missing`); assert.ok(!/[<>]/.test(pkg.description));
  });
  test('a fixed data set: its own dates, no permit from an earlier month, no scan status, and a re-score keeps it', async () => {
    const ws = workspace(), m = await mock(), day = NOW.slice(0, 10); await scan(ws, m, { args: ['--fixed', day] }); await m.close(); const one = json(ws, 'data/leads.json');
    const sold = one.leads.filter((l) => l.f.group === 'sold').map((l) => l.date).sort();
    assert.deepEqual(one.meta.fixed, { from: '2026-11-16', to: day, soldFrom: '2026-10-17', soldTo: sold[sold.length - 1] }); assert.equal(one.meta.health, null);
    assert.ok(one.leads.every((l) => l.f.group === 'sold' || l.date >= one.meta.fixed.from || (l.f.dateKind === 'month' && l.date.slice(0, 7) === day.slice(0, 7))), 'nothing but a sale is older than the period');
    const win = (k) => one.sources.find((s) => s.key === k).window; assert.equal(win('beverly_hills'), 'Month of issue only: December'); assert.equal(win('la_permits'), 'Nov 16 to Dec 16'); assert.ok(!one.meta.dropped.some((d) => /It returns/.test(d.text)));
    await run(ws, 'collect.mjs', ['--rescore']); const two = json(ws, 'data/leads.json'); assert.deepEqual(two.meta.fixed, one.meta.fixed); assert.deepEqual(two.leads, one.leads);
  });
  test('a fixed data set reads every license day again, and falls back to the saved days', async () => {
    const ws = workspace(), only = ['abc'], args = ['--fixed', NOW.slice(0, 10)]; let m = await mock(); await scan(ws, m, { only }); await m.close();
    m = await mock(); let r = await scan(ws, m, { only, args }); await m.close(); assert.equal(m.hits.abc, 23); assert.match(r.out, /23 report days, 0 from the saved archive, 0 not read, 3 filings/); const n = r.data.leads.length;
    m = await mock(on('abc', { status: 503 })); r = await scan(ws, m, { only, args }); await m.close(); assert.match(r.out, /3 filings/); assert.equal(r.data.leads.length, n, 'an outage loses nothing');
  });
  test('scan rows: written by scheduled scans only, and none on a re-score', async () => {
    const ws = workspace(), m = await mock(); await scan(ws, m, { only: ['placentia'] });
    assert.deepEqual(json(ws, '.cache/health.json').runs, [], 'a scan on a laptop leaves no row'); assert.deepEqual(json(ws, 'data/leads.json').meta.health.runs, []);
    await scan(ws, m, { only: ['placentia'], env: { GITHUB_ACTIONS: 'true' } }); const runs = json(ws, '.cache/health.json').runs; await m.close();
    assert.equal(runs.length, 1); assert.equal(runs[0].leads, json(ws, 'data/leads.json').leads.length, 'the row counts the page it made');
    await run(ws, 'collect.mjs', ['--rescore']); assert.deepEqual(json(ws, 'data/leads.json').meta.health.runs, [], 'a re-score shows no scan row that could disagree with it');
  });
  test('leak-check finds a lead\'s street, a dropped record\'s street and a company, in any case', async () => {
    const { mkdirSync, mkdtempSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { spawn } = await import('node:child_process');
    const ws = mkdtempSync(join(tmpdir(), 'leadgen-leak2-')); cpSync(join(ROOT, 'scripts'), join(ws, 'scripts'), { recursive: true }); mkdirSync(join(ws, 'data')); mkdirSync(join(ws, '.cache'));
    writeFileSync(join(ws, 'data/leads.json'), JSON.stringify({ meta: {}, leads: [{ kind: 'home', title: '4821 N Quillon Ave', address: '4821 N Quillon Ave, Unit 3', contacts: [{ role: 'Pool builder', org: 'Thistledown Builders Inc' }] }, { kind: 'business', title: 'Restaurant build-out, 90 Saffron Way', address: '90 Saffron Way', contacts: [] }], contractors: [{ company: 'Pellbrook Masonry Co' }] }));
    writeFileSync(join(ws, '.cache/leads.raw.json'), JSON.stringify({ leads: [{ address: '77 Marrowby Ln', contacts: [] }], parcels: {} }));
    writeFileSync(join(ws, '.gitignore'), 'data/\n.cache/\n'); writeFileSync(join(ws, 'README.md'), 'Example rows: 101 Example Ave, 12 Diner Blvd.\n');
    const check = () => new Promise((r) => { let out = ''; const p = spawn(process.execPath, ['scripts/leak-check.mjs'], { cwd: ws }); p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('close', (code) => r({ code, out })); });
    await new Promise((r) => spawn('git', ['init', '-q'], { cwd: ws }).on('close', r));
    let r = await check(); assert.equal(r.code, 0, r.out);
    for (const seed of ['Seen at 4821 QUILLON AVE N.', 'a deck at 4821 n quillon ave', 'call thistledown builders', 'PELLBROOK MASONRY did the wall', 'left out: 77 MARROWBY LN', 'see 90 Saffron Way']) {
      writeFileSync(join(ws, 'scripts/notes.mjs'), `// ${seed}\n`); r = await check(); assert.equal(r.code, 1, `${seed}: ${r.out}`); assert.match(r.out, /scripts\/notes\.mjs:1/);
    }
  });
  test('the guard works: a request to a real host stops the run', async () => {
    const ws = workspace(); await assert.rejects(run(ws, 'collect.mjs', ['--without', KEYS.filter((k) => k !== 'placentia').join(',')], { LEADGEN_NOW: NOW }), /tried to reach a real host/);
  });
});
