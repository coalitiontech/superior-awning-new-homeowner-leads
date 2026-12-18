// Loaded into every child process the tests start (NODE_OPTIONS --import). The only address a
// test may reach is this computer: anything else stops the process and fails the test.
import http from 'node:http';
import https from 'node:https';

const stop = (what) => { console.error(`REAL-REQUEST ${what}`); process.exit(99); };
const local = (h) => ['127.0.0.1', 'localhost', '[::1]'].includes(h);
const real = globalThis.fetch;
globalThis.fetch = (input, init) => { const u = new URL(typeof input === 'string' ? input : input.url || String(input)); return local(u.hostname) ? real(input, init) : stop(u.hostname); };
for (const m of [http, https]) for (const f of ['request', 'get']) m[f] = () => stop(`${f} from node:http`);
