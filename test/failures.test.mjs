// Failure handling tests for the shared machinery: the real collect.mjs loop (with its
// SOURCES swapped for one mock API source and one manual source), apiClient, the encrypted
// history and the publish check. All data here is invented.
//
//   npm test
//
// Each real source against a mock of its own host: sources.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUARD } from './mock-apis.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const AS_OF = '2026-12-16';
const T = (s) => `2026-12-${s}Z`;
const PW = 'test-password-for-state';
const N = 25;
const NAMES = ['Testville Bakery', 'Quillon Hardware'];
const records = () => ({ records: Array.from({ length: N }, (_, i) => ({ id: `r${i}`, date: `2026-12-${String(1 + (i % 14)).padStart(2, '0')}`, name: `${NAMES[i % 2]} ${i}`, addr: `${100 + i} Main St` })) });

// The collector under test: template collect.mjs with SOURCES replaced by a mock-backed source.
const MOCK_SOURCES = `const SOURCES = [
  { key: 'mockapi', kind: 'business', core: true, short: 'Mock API', name: 'Mock API', publisher: 'Test', url: 'https://example.test', provides: 'x', contact: 'x', lag: 'x',
    fetch: async (w) => {
      const api = apiClient({ name: 'mock', gapMs: 5, ttlHours: 0, headers: { Authorization: 'Token ' + (process.env.MOCK_KEY || '') } });
      try { const d = await api.get(process.env.MOCK_URL + '/records'); return d ? d.records : []; }
      finally { w.status.calls = api.calls; w.status.waited = api.waited; }
    },
    map: (r) => ({ id: r.id, type: 'New business', date: r.date, title: r.name, address: r.addr, city: 'Testville', zip: '90001', contacts: [], f: { dateKind: 'started', county: 'Los Angeles County', naics: '722511' } }) },
  { key: 'upload', kind: 'business', manual: true, short: 'Upload', name: 'Uploaded file', publisher: 'Test', url: 'https://example.test', provides: 'x', contact: 'x', lag: 'x',
    fetch: async () => [], map: (r) => r },
];
`;
function workspace() {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-test-'));
  cpSync(join(ROOT, 'scripts'), join(ws, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'sources'), join(ws, 'sources'), { recursive: true });
  cpSync(join(ROOT, 'web'), join(ws, 'web'), { recursive: true, filter: (s) => !/[\\/]sed\w+$/.test(s) }); // not an editor's half-written file
  writeFileSync(join(ws, 'package.json'), '{"type":"module"}');
  let c = readFileSync(join(ws, 'scripts/collect.mjs'), 'utf8');
  c = c.slice(0, c.indexOf('const SOURCES = [')) + MOCK_SOURCES + c.slice(c.indexOf('const CHECKED'));
  c = c.replace("from './lib.mjs';", "from './lib.mjs';\nimport { apiClient } from './lib.mjs';");
  writeFileSync(join(ws, 'scripts/collect.mjs'), c);
  return ws;
}
async function mock(route) {
  const hits = { n: 0 };
  const srv = createServer((req, res) => {
    const n = ++hits.n; const r = route && route(n, req);
    if (r) { res.writeHead(r.status, r.headers || {}); return res.end(r.body ? JSON.stringify(r.body) : ''); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(records()));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  srv.unref(); // a failed assertion before close() must not keep the test run alive
  return { hits, url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}
const tooMany = (s) => () => ({ status: 429, headers: { 'Retry-After': String(s) } });
function run(ws, script, args = [], env = {}) {
  return new Promise((resolve) => {
    const clean = { ...process.env }; for (const k of ['GITHUB_STEP_SUMMARY', 'CI', 'SITE_PASSWORD', 'LEADGEN_NOW']) delete clean[k];
    const p = spawn(process.execPath, [join(ws, 'scripts', script), ...args], { cwd: ws, env: { ...clean, NODE_OPTIONS: GUARD, ...env } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}
async function collect(ws, m, env = {}) {
  const r = await run(ws, 'collect.mjs', ['--as-of', AS_OF], { MOCK_URL: m.url, MOCK_KEY: 'k', LEADGEN_MAX_WAIT: '3', LEADGEN_TRIES: '3', LEADGEN_NOW: T('16T12:00:00'), ...env });
  const data = existsSync(join(ws, 'data/leads.json')) ? JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')) : null;
  const src = data && data.meta.health && data.meta.health.sources.find((s) => s.key === 'mockapi');
  return { ...r, data, src };
}
const health = (ws) => JSON.parse(readFileSync(join(ws, '.cache/health.json'), 'utf8'));

test('healthy scan: connected, exit 0, last good pull saved', async () => {
  const ws = workspace(); const m = await mock();
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(r.src.status, 'ok');
  assert.equal(r.src.leads, N);
  assert.ok(existsSync(join(ws, '.cache/last-good/mockapi.json')));
  assert.equal(r.data.meta.health.sources.find((s) => s.key === 'upload').status, 'manual');
});

test('logs and the run summary carry no names', async () => {
  const ws = workspace(); const m = await mock();
  const summary = join(ws, 's.md');
  const r = await collect(ws, m, { GITHUB_STEP_SUMMARY: summary }); await m.close();
  for (const n of NAMES) { assert.ok(!r.out.includes(n)); assert.ok(!readFileSync(summary, 'utf8').includes(n)); }
});

test('short wait is waited out', async () => {
  const ws = workspace(); const m = await mock((n) => (n === 1 ? tooMany(1)() : null));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.src.status, 'ok');
  assert.ok(r.src.waited >= 1);
});

test('long wait: falls back, remembers the limit, later scans skip until it clears', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(tooMany(78736));
  const r = await collect(ws, m, { LEADGEN_NOW: T('16T23:00:00') }); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(r.src.status, 'capped');
  assert.equal(r.src.leads, N);
  assert.equal(m.hits.n, 1);
  m = await mock();
  const r2 = await collect(ws, m, { LEADGEN_NOW: T('17T11:00:00') }); await m.close();
  assert.equal(r2.src.status, 'paused');
  assert.equal(m.hits.n, 0, 'no calls against a closed limit');
  m = await mock();
  const r3 = await collect(ws, m, { LEADGEN_NOW: T('17T23:00:00') }); await m.close();
  assert.equal(r3.src.status, 'ok');
  assert.equal(health(ws).sources.mockapi.retryAt, null);
});

test('outage: retries, falls back, exit 0; four in a row: exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  const codes = [];
  for (let i = 0; i < 4; i++) { m = await mock(() => ({ status: 503 })); const r = await collect(ws, m); codes.push(r.code); assert.equal(r.src.leads, N); await m.close(); }
  assert.deepEqual(codes, [0, 0, 0, 4]);
});

test('empty answer never replaces a good pull', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 200, headers: { 'Content-Type': 'application/json' }, body: { records: [] } }));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.src.status, 'down');
  assert.equal(r.src.leads, N);
});

test('key refused: falls back, exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 401 }));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 4, r.out);
  assert.equal(r.src.status, 'auth');
});

test('stale fallback (over 3 days): exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 503 }));
  const r = await collect(ws, m, { LEADGEN_NOW: T('20T12:00:00') }); await m.close();
  assert.equal(r.code, 4, r.out);
});

test('first scan hits a long limit: nothing to publish, exit 2', async () => {
  const ws = workspace(); const m = await mock(tooMany(78736));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 2, r.out);
});

test('--rescore keeps the scan status without calling anything', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m);
  const before = m.hits.n;
  const r = await run(ws, 'collect.mjs', ['--rescore']); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(m.hits.n, before);
  assert.equal(JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')).meta.health.sources[0].status, 'ok');
});

test('history: round trip, wrong password exit 3, archives merged', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m); await m.close();
  writeFileSync(join(ws, '.cache/feed-archive.json'), JSON.stringify({ a: 1 }));
  assert.equal((await run(ws, 'state.mjs', ['pack'], { SITE_PASSWORD: PW })).code, 0);
  const enc = readFileSync(join(ws, 'state/cache.enc'));
  for (const n of NAMES) assert.ok(!enc.includes(n));
  writeFileSync(join(ws, '.cache/feed-archive.json'), JSON.stringify({ b: 2 }));
  assert.equal((await run(ws, 'state.mjs', ['unpack'], { SITE_PASSWORD: 'wrong' })).code, 3);
  rmSync(join(ws, '.cache/last-good'), { recursive: true });
  assert.equal((await run(ws, 'state.mjs', ['unpack'], { SITE_PASSWORD: PW })).code, 0);
  assert.ok(existsSync(join(ws, '.cache/last-good/mockapi.json')));
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(ws, '.cache/feed-archive.json'), 'utf8'))).sort(), ['a', 'b']);
});

test('publish check: good build passes; thin, mismatched or wrong-password builds fail', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m); await m.close();
  assert.equal((await run(ws, 'build.mjs', [], { SITE_PASSWORD: PW })).code, 0);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: PW })).code, 0);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '1000'], { SITE_PASSWORD: PW })).code, 1);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: 'wrong' })).code, 1);
  const d = JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')); d.leads.pop();
  writeFileSync(join(ws, 'data/leads.json'), JSON.stringify(d));
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: PW })).code, 1);
  assert.notEqual((await run(ws, 'build.mjs')).code, 0, 'no password, no build');
});

// Nothing on the page may need a person (or an AI) to keep it true: every count, date and
// claim comes from the data at build time. Fails when a fixed year, price or claim creeps in.
test('page code has no fixed years, prices or claims', () => {
  for (const f of ['web/view.js', 'web/config.js']) {
    const code = readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!(code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || []).some((s) => /\b20\d\d\b/.test(s)), `${f} has a fixed year in a sentence`);
    assert.ok(!/\$\s?\d/.test(code), `${f} has a fixed price`);
    // "planned" alone is fine here: the page talks about a household's planned patio, not about features.
    assert.ok(!/\b(mostly|will come|coming soon|planned (feature|source|update|release)s?)\b/i.test(code), `${f} has a claim that will go stale`);
  }
  // Source descriptions, the reasons things are left out and the cautions reach the page too.
  for (const f of ['scripts/collect.mjs', 'scripts/source-info.mjs', 'scripts/model.mjs']) {
    const code = readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/\$\s?\d/.test(code), `${f} quotes a price`);
    assert.ok(!(code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || []).some((s) => /\b20\d\d\b/.test(s)), `${f} has a fixed year in a sentence`);
  }
});

test('amounts keep their zeros, and the scan date is the client\'s day, not UTC', async () => {
  const src = readFileSync(join(ROOT, 'web/core.js'), 'utf8');
  const body = /kmoney: \(n\) => (.*),\r?\n/.exec(src)[1];
  const kmoney = new Function('n', 'sym', 'whole', `return ${body}`);
  for (const [n, want] of [[1e6, '$1M'], [1.05e6, '$1.05M'], [1e7, '$10M'], [3.1e7, '$31M'], [1.2e8, '$120M']]) assert.equal(kmoney(n, '$', { format: String }), want);
  const collect = readFileSync(join(ROOT, 'scripts/collect.mjs'), 'utf8');
  assert.match(collect, /'--as-of', new Date\(\)\.toLocaleDateString\('en-CA', \{ timeZone: TIMEZONE \}\)/);
  assert.ok(!/--as-of/.test(existsSync(join(ROOT, '.github/workflows/refresh.yml')) ? readFileSync(join(ROOT, '.github/workflows/refresh.yml'), 'utf8') : ''), 'the job must not pass a UTC date');
});

test('leak-check finds a lead name in a file git would publish, and skips ignored and allowed files', (t) => {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-leak-')); t.after(() => rmSync(ws, { recursive: true, force: true }));
  cpSync(join(ROOT, 'scripts'), join(ws, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'web'), join(ws, 'data'), { recursive: true });
  writeFileSync(join(ws, 'data/leads.json'), JSON.stringify({ meta: {}, leads: [{ title: 'The Quillon Hardware Group, LLC', contacts: [{ name: 'Office Manager' }, { name: 'Perrin Oakstead' }] }] }));
  writeFileSync(join(ws, '.gitignore'), 'data/\n.env\nNOTES.md\n'); writeFileSync(join(ws, '.env'), 'EXAMPLE_KEY=abcdef123456\n');
  writeFileSync(join(ws, 'NOTES.md'), 'Quillon Hardware Group is an A'); writeFileSync(join(ws, 'README.md'), 'The office manager gets the letter.');
  const run = (...a) => new Promise((r) => { let out = ''; const p = spawn(process.execPath, ['scripts/leak-check.mjs', ...a], { cwd: ws }); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => r({ code, out })); });
  return (async () => {
    await new Promise((r) => spawn('git', ['init', '-q'], { cwd: ws }).on('close', r));
    assert.equal((await run()).code, 0, 'ignored files do not count');
    writeFileSync(join(ws, 'README.md'), 'Quillon Hardware Group is our best lead.\nAsk for Perrin Oakstead.\nabcdef123456\n');
    const bad = await run(); assert.equal(bad.code, 1); assert.match(bad.out, /README\.md:1/); assert.match(bad.out, /README\.md:2/); assert.match(bad.out, /README\.md:3 {2}a value from \.env/);
    assert.ok(!bad.out.includes('abcdef123456'), 'never prints the secret');
    const allowed = await run('--allow', 'README.md'); assert.equal(allowed.code, 1, 'an allowed file may name an employer, never hold a key'); assert.ok(!/README\.md:1/.test(allowed.out));
  })();
});
