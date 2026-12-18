// Shared helpers for the collector. Node 18+, no packages.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// A plain tool name: no contact details, no company, not a browser and not an AI crawler.
export const UA = process.env.LEADGEN_UA || 'public-records-collector/1.0';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };

// ------------------------------------------------------------ rate-limited APIs
// Many APIs cap calls per minute AND per hour AND per day (a free token might allow 5 a
// minute plus hourly and daily caps). A 429 carries Retry-After in seconds.
// The policy, used by apiClient and by collect.mjs:
//   short wait (up to LEADGEN_MAX_WAIT s, default 600): wait it out and carry on
//   long wait: throw trouble('cap') with retryAt; collect.mjs skips the source on later
//     scans until then and shows its last good pull
//   401/403: trouble('auth'); server errors and no connection: back off, then trouble('down')
// LEADGEN_NOW (an ISO time) moves the clock, so tests can step past a limit without waiting.
const T0 = Date.now(), FAKE = process.env.LEADGEN_NOW ? Date.parse(process.env.LEADGEN_NOW) : 0;
export const NOW = () => (FAKE ? FAKE + (Date.now() - T0) : Date.now());
export const MAX_WAIT = () => +(process.env.LEADGEN_MAX_WAIT || 600) * 1000;
export const TRIES = () => +(process.env.LEADGEN_TRIES || 6);
export const dur = (ms) => (ms < 90e3 ? `${Math.round(ms / 1e3)} s` : ms < 90 * 60e3 ? `${Math.round(ms / 60e3)} min` : `${(ms / 36e5).toFixed(1).replace(/\.0$/, '')} hours`);
export const trouble = (kind, msg, extra = {}) => Object.assign(new Error(msg), { kind, ...extra });
export class RateCapError extends Error {
  constructor(url, ms) { super(`rate limit reached; the API asked to wait ${dur(ms)}`); this.kind = 'cap'; this.wait = ms / 1000; this.retryAt = NOW() + ms; }
}
function retryWait(r, fallback) {
  const ra = +r.headers.get('retry-after');
  const ms = ra ? ra * 1000 + 1000 : fallback;
  if (ms > MAX_WAIT()) throw new RateCapError(r.url, ms);
  return ms;
}
// LEADGEN_MOCK sends every request to one local address with the real host as the first path
// part (http://127.0.0.1:9000/lda.gov/api/v1/...), and drops the pacing. Tests only.
const MOCK = process.env.LEADGEN_MOCK || '';
const address = (url) => (MOCK ? url.replace(/^https:\//, MOCK) : url);

// A paced client: one call per gapMs, Retry-After honored, every response cached on disk for
// ttlHours (0 = never written), so a scan cut off by a limit resumes without re-spending calls.
//   const api = apiClient({ name: 'permits', gapMs: 12500, headers: { Authorization: 'Token ' + process.env.PERMITS_API_KEY } });
//   const page = await api.get(url);          api.calls: real requests made; api.waited: ms spent waiting
//   await api.post(url, body);                a JSON body; never cached
//   await api.form(url, fields);              a web form body (ArcGIS queries)
//   await api.text(url, { encoding, headers }) -> { text, modified } or { notModified: true }
// bad(value) names what is wrong with an answer that came back 200 but is an error inside
// (ArcGIS does this); it is then retried like a server error. tries caps the attempts for a
// host that must not be asked often. keyless: no key is sent, so a 401 or 403 is the site
// refusing the request, not a bad key.
export function apiClient({ name, gapMs = 1000, headers = {}, ttlHours = 20, bad = null, tries = Infinity, keyless = false, timeoutMs = 60e3, redirect = 'follow' }) {
  const dir = new URL(`../.cache/api-${name}/`, import.meta.url);
  let last = 0;
  if (MOCK) gapMs = 0;
  const backoff = +process.env.LEADGEN_BACKOFF_MS || Math.max(gapMs, 1500), limit = () => Math.min(TRIES(), tries);
  const read = { json: (r) => r.json(), text: async (r, o) => ({ text: new TextDecoder(o.encoding || 'utf-8').decode(await r.arrayBuffer()), modified: r.headers.get('last-modified') || '' }) };
  async function call(url, init, how, o = {}) {
    let lastErr = 'no answer';
    for (let i = 0; i < limit(); i++) {
      const wait = last + gapMs - Date.now(); if (wait > 0) await sleep(wait);
      last = Date.now(); api.calls++;
      const r = await fetch(address(url), { redirect, ...init, signal: AbortSignal.timeout(+process.env.LEADGEN_TIMEOUT_MS || timeoutMs), headers: { 'User-Agent': UA, Accept: how === 'json' ? 'application/json' : '*/*', ...headers, ...(init.headers || {}) } }).catch(() => null);
      if (r && r.status === 304) return { notModified: true };
      if (r && r.ok) {
        const v = await read[how](r, o).catch(() => undefined); // a page instead of JSON, or a body cut short
        const why = v === undefined ? 'an unreadable answer' : bad && bad(v); if (!why) return v;
        if (why instanceof Error) throw why; // an error that asking again cannot fix
        lastErr = why;
      } else {
        if (r && (r.status === 401 || r.status === 403)) throw trouble('auth', keyless ? `${name} refused the request (HTTP ${r.status})` : `${name} refused the key (HTTP ${r.status})`, { keyless });
        if (r && (r.status === 404 || r.status === 410)) return null;
        if (r && (r.status === 400 || r.status === 422)) throw trouble('down', `${name} did not accept the query (HTTP ${r.status}); its fields may have changed`);
        lastErr = r ? `HTTP ${r.status}` : 'network error';
      }
      const ms = r && r.status === 429 ? retryWait(r, 60e3) : Math.min(backoff * 2 ** i, 120e3);
      if (i + 1 >= limit()) break;
      api.waited += ms;
      console.log(`${name}: ${lastErr}, waiting ${dur(ms)}`);
      await sleep(ms);
    }
    throw trouble('down', `${name} did not answer after ${limit()} tries (${lastErr})`);
  }
  const api = {
    calls: 0, waited: 0,
    async get(url) {
      const f = new URL(createHash('sha1').update(url).digest('hex') + '.json', dir);
      if (ttlHours) try { const c = JSON.parse(await readFile(f, 'utf8')); if (NOW() - c.t < ttlHours * 36e5) return c.v; } catch { /* miss */ }
      const v = await call(url, {}, 'json');
      if (ttlHours && v) { await mkdir(dir, { recursive: true }); await writeFile(f, JSON.stringify({ t: NOW(), v })); }
      return v;
    },
    post: (url, body) => call(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }, 'json'),
    form: (url, fields) => call(url, { method: 'POST', body: new URLSearchParams(fields), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 'json'),
    text: (url, o = {}) => call(url, { headers: o.headers }, 'text', o),
  };
  return api;
}

// ------------------------------------------------------------ source adapters
// Both keep what they have when trouble comes after the first page: they mark the status
// partial and return the rows so far (collect.mjs fills the rest from the last good pull).
// Trouble on the first page is thrown.
const part = (st, e, what) => { st.partial = true; st.retryAt = e.retryAt || st.retryAt || null; st.deferred.set('rows', what); st.notes.push(`Stopped part way: ${e.message}. The rest comes from the last complete pull and is read again next scan.`); };
// ArcGIS puts errors inside a 200 answer. Asking again helps with a server error, not with a
// refused token (the layer was made private) or a field that no longer exists.
export const arcgisBad = (name) => (d) => {
  if (!d || typeof d !== 'object') return 'an unreadable answer';
  if (!d.error) return Array.isArray(d.features) ? '' : 'an answer with no rows list';
  const c = +d.error.code;
  if ([401, 403, 498, 499].includes(c)) return trouble('auth', `${name} refused the request (code ${c})`, { keyless: true });
  if (c === 400) return trouble('down', `${name} did not accept the query (code 400); its fields may have changed`);
  return `error ${c || 'unknown'} inside the answer`;
};
export async function arcgis(api, st, layer, { where, outFields, orderBy, page = 2000 }) {
  const rows = [];
  for (;;) {
    let d;
    try { d = await api.form(`${layer}/query`, { f: 'json', where, outFields, returnGeometry: 'false', resultOffset: rows.length, resultRecordCount: page, ...(orderBy ? { orderByFields: orderBy } : {}) }); if (!d) throw trouble('down', 'The layer is missing (HTTP 404)'); }
    catch (e) { if (!e.kind || !rows.length) throw e; part(st, e, 'rows after the first page'); return rows; }
    rows.push(...d.features.map((f) => f.attributes));
    if (!d.exceededTransferLimit || !d.features.length) return rows;
  }
}
// Socrata SODA. Pages with $offset until a short page.
export async function socrata(api, st, url, { where, select, order, page = 5000 }) {
  const rows = [];
  for (;;) {
    let d;
    try { d = await api.get(`${url}?${new URLSearchParams({ $select: select, $where: where, $order: order, $limit: page, $offset: rows.length })}`); if (!d) throw trouble('down', 'The dataset is missing (HTTP 404)'); if (!Array.isArray(d)) throw trouble('down', 'The answer was not a list of rows'); }
    catch (e) { if (!e.kind || !rows.length) throw e; part(st, e, 'rows after the first page'); return rows; }
    rows.push(...d);
    if (d.length < page) return rows;
  }
}
// CSV: small RFC 4180 parser (quotes, escaped quotes, CRLF). Returns objects keyed by header.
export function parseCSV(text) {
  text = text || ''; const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); out.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  const [head, ...rest] = out.filter((r) => r.some((x) => x !== ''));
  const keys = (head || []).map((h) => h.replace(/^﻿/, '').trim());
  return rest.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// ------------------------------------------------------------ text helpers
const UPPER = /\b(Ne|Nw|Se|Sw|Llc|Inc|Lp|Llp|Ii|Iii|Iv|Adu|Dba|Usa|Pc|Apc|Md|Dds|Cpa|Hvac|Us)\b/g;
export const title = (s) => (s || '').toLowerCase().replace(/(^|[^a-z'\u2019])([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(UPPER, (m) => m.toUpperCase()).replace(/\(([a-z]{2,6})\)/gi, (m, x) => '(' + x.toUpperCase() + ')');
export const iso = (s) => (s || '').slice(0, 10);
export const ymd = (s) => (s ? `${String(s).slice(0, 4)}-${String(s).slice(4, 6)}-${String(s).slice(6, 8)}` : '');
export const fromEpoch = (ms) => (ms ? new Date(+ms).toISOString().slice(0, 10) : '');
export const num = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? null : +v);
export const norm = (x) => (x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// FNV-1a, for stable picks.
export function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
