// Keep the collector's history between scheduled scans without committing anything readable.
//
//   node scripts/state.mjs unpack    state/cache.enc -> .cache/ and data/input/ (merges, never deletes)
//   node scripts/state.mjs pack      .cache/ and data/input/ -> state/cache.enc
//
// Carries only what the next scan needs, named one by one (KEEP below): each source's last good
// pull (the fallback when a host is down or rate limited), the health record, the saved parcel
// lookups (each cost a call), the saved ABC daily reports and other feed archives (a feed that
// only shows recent days has no other history), and files in data/input/. Nothing else goes in:
// not raw source samples, stats.json, leads.raw.json, reports, notes or scratch files, and not
// API response caches (api-*/), which hold rows before the privacy scrub and are rebuilt on demand.
// The JSON text is gzipped, then encrypted with SITE_PASSWORD: AES-256-GCM, key from
// PBKDF2-SHA256, 310,000 rounds.
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const FILE = 'state/cache.enc';
const ITER = 310000;
const KEEP = [/^\.cache\/last-good\/[\w-]+\.json$/, /^\.cache\/health\.json$/, /^\.cache\/parcels\.json$/, /^\.cache\/abc-days\.json$/, /^\.cache\/[\w-]*archive[\w-]*\.json$/, /^data\/input\//];
const mode = process.argv[2];
const password = process.env.SITE_PASSWORD;
if (!['pack', 'unpack'].includes(mode)) { console.error('usage: node scripts/state.mjs pack|unpack'); process.exit(1); }
if (!password) { console.error('SITE_PASSWORD is not set.'); process.exit(1); }

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...(await walk(p))); else out.push(p);
  }
  return out;
}
async function key(salt, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
const when = (b) => { try { const j = JSON.parse(b); return j.at || (j.runs && j.runs[0] && j.runs[0].at) || ''; } catch { return ''; } };

if (mode === 'pack') {
  const paths = [...(await walk('.cache')), ...(await walk('data/input'))].filter((p) => KEEP.some((re) => re.test(p))).sort();
  // Text as text, so gzip sees the JSON itself; anything that is not text is carried as base64.
  const files = {};
  for (const p of paths) { const b = await readFile(p), s = b.toString('utf8'); files[p] = Buffer.from(s, 'utf8').equals(b) ? s : { b64: b.toString('base64') }; }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(salt, 'encrypt'), gzipSync(JSON.stringify({ v: 2, files }), { level: 9 })));
  await mkdir('state', { recursive: true });
  const out = Buffer.concat([Buffer.from(salt), Buffer.from(iv), Buffer.from(c)]);
  await writeFile(FILE, out);
  console.log(`state: packed ${paths.length} files into ${FILE}, ${Math.round(out.length / 1024)} KB`);
} else {
  let buf;
  try { buf = await readFile(FILE); } catch { console.log(`state: no ${FILE} yet, starting fresh`); process.exit(0); }
  let files;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(16, 28) }, await key(buf.subarray(0, 16), 'decrypt'), buf.subarray(28));
    const j = JSON.parse(gunzipSync(Buffer.from(plain)));
    // Version 2 holds text; a pack from before holds every file as base64.
    files = Object.fromEntries(Object.entries(j.v === 2 ? j.files : j).map(([p, v]) => [p, typeof v === 'string' && j.v === 2 ? Buffer.from(v, 'utf8') : Buffer.from(typeof v === 'string' ? v : v.b64, 'base64')]));
  } catch {
    // Wrong password (it was changed) or a damaged file. Exit 3 so a scheduled job stops
    // instead of overwriting the saved history with an empty one.
    console.log(`::error::state: could not decrypt ${FILE}. If SITE_PASSWORD changed, unpack with the old password and pack with the new one.`);
    process.exit(3);
  }
  let wrote = 0, merged = 0;
  for (const [p, incoming] of Object.entries(files)) {
    if (!KEEP.some((re) => re.test(p))) continue; // an older pack may hold files that no longer belong
    await mkdir(p.slice(0, p.lastIndexOf('/')), { recursive: true });
    const local = await readFile(p).catch(() => null);
    if (local && /archive[^/]*\.json$/.test(p)) {
      // Archives: union of both sides, so neither loses entries.
      await writeFile(p, JSON.stringify({ ...JSON.parse(incoming), ...JSON.parse(local) })); merged++;
    } else if (!local || (/health\.json$|last-good\//.test(p) && when(incoming) >= when(local))) {
      await writeFile(p, incoming); wrote++;
    }
  }
  console.log(`state: ${Object.keys(files).length} files in ${FILE}, ${wrote} restored, ${merged} merged`);
}
