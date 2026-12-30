// view.js: the render layer. Archetype `board-pipeline`, with columns by lead group
// instead of outreach status (DESIGN-BRIEF.md, overrides). Filters, counts, status,
// sorting and the lead exports come from core.js; wording comes from config.js.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const data = window.__DATA__ || { meta: {}, leads: [], sources: [], rules: [], grades: [] };
  const fmt = LeadCore.formatters(data.meta || {});
  const cfg = window.LEAD_CONFIG(data, fmt);
  const core = LeadCore.create(data, cfg);
  const { esc, n0, date, short, money, lc } = fmt;
  const H = cfg.help, { GROUPS, GROUP } = cfg;
  const M = data.meta || {};
  const byId = new Map(data.leads.map((l) => [l.id, l]));

  // ------------------------------------------------------------ small stores
  const STORE = `leaddesk-${(M.name || 'leads').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-page-v1`;
  let kept = {}; try { kept = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { kept = {}; }
  const picks = new Set((kept.picks || []).filter((id) => byId.has(id)));
  let pickSize = kept.size || 40;
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ picks: [...picks], size: pickSize })); } catch (e) { /* storage full or blocked */ } };
  const say = (t) => { $('say').textContent = t; };

  const STEP = 12;      // cards added per column at a time
  const ROWS = 60;      // list rows added at a time
  const narrow = window.matchMedia('(max-width: 820px)'), mid = window.matchMedia('(max-width: 1200px)');
  const S = { aud: 'residential', mode: 'board', group: 'owner_project', col: 'owner_project', order: 'score', shown: {}, listShown: ROWS, filters: false, cityFind: '', q: '' };
  let passing = [], rows = [], selected = null, lastFocus = null;

  // ------------------------------------------------------------ source health (meta.health from collect.mjs)
  const HL = M.health || null, FIXED = M.fixed || null; // a fixed data set has dates and no source health
  const LEVEL = { ok: 'ok', partial: 'note', delayed: 'note', capped: 'wait', paused: 'wait', down: 'bad', auth: 'bad', manual: 'manual' };
  const SHORT = { ok: 'connected', partial: 'some lookups deferred', delayed: 'delayed', capped: 'paused, limit reached', paused: 'paused until its limit resets', down: 'not responding', auth: 'key refused', manual: 'manual' };
  const PAUSE = { capped: 'Paused, limit reached', paused: 'Paused until its limit resets' };
  // The last time the sources were asked: the scan time, or before any scheduled scan, the latest pull.
  const checkedAt = () => HL && (HL.at || (HL.sources || []).map((x) => x.lastAttempt || x.lastOk).filter(Boolean).sort().pop());
  const when = (t) => (t ? new Date(t).toLocaleString(M.locale || 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: M.timezone || undefined, timeZoneName: 'short' }) : 'never');
  const localTimes = (t) => String(t || '').replace(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) UTC/g, (m, d, h) => when(`${d}T${h}:00Z`));
  const differs = (a, b) => a && b && Math.abs(Date.parse(a) - Date.parse(b)) > 60e3;
  const mark = (status) => `<i class="sdot sdot-${LEVEL[status] || 'manual'}" aria-hidden="true"></i>`;
  const since = (days) => new Date(Date.parse(M.asOf) - days * 864e5).toISOString().slice(0, 10);
  function healthLine() {
    if (!HL) return '';
    const auto = HL.sources.filter((x) => x.status !== 'manual');
    const n = (lv) => auto.filter((x) => LEVEL[x.status] === lv).length;
    const src = (k) => H.plural(k, 'source', 'sources');
    // A source that has never answered has no earlier records to show, so the line does not say it has.
    const kept = (lv) => (auto.some((x) => LEVEL[x.status] === lv && x.leads) ? ', earlier records shown' : '');
    const nextTry = auto.filter((x) => LEVEL[x.status] === 'wait').map((x) => x.retryAt).filter(Boolean).sort()[0];
    const [st, text] = n('bad') ? ['down', `${src(n('bad'))} not responding${kept('bad')}`] : n('wait') ? ['capped', `${src(n('wait'))} paused for a request limit${nextTry ? `, next try after ${when(nextTry)}` : ''}${kept('wait')}`] : n('note') ? ['partial', 'Sources connected, some records delayed'] : ['ok', auto.length === 1 ? 'Source connected' : `All ${n0(auto.length)} sources connected`];
    return `<a href="#sources">${mark(st)}${text}</a> <span>Checked ${when(checkedAt())}</span>`;
  }

  function renderMeta() {
    document.title = `${M.title || 'Lead desk'} | ${M.name || ''}`;
    $('h1').textContent = M.title || 'Lead desk';
    $('sub').textContent = M.subtitle || '';
    const wins = [...new Set(data.leads.map((l) => l.f.win).filter(Boolean))].sort((a, b) => b - a);
    const w = wins.length > 1 ? `Sales since ${short(since(wins[0]))}, permits and filings since ${short(since(wins[wins.length - 1]))}` : `Since ${short(M.from)}`;
    // A source that dates by month only can show leads from before the window start: say so here, once.
    const byMonth = [...new Set(data.leads.filter((l) => l.f.dateKind === 'month').map((l) => H.srcArea(l.source)))];
    if (FIXED) $('status').innerHTML = `<span>Permits, licenses and new businesses: ${short(FIXED.from)} to ${date(FIXED.to)}</span>${FIXED.soldFrom ? `<span>Homes sold: ${short(FIXED.soldFrom)} to ${date(FIXED.soldTo)}, the latest the county had posted</span>` : ''}`;
    else $('status').innerHTML = `<span>${healthLine() || `Records up to ${date(M.asOf)}`}</span><span>${w}${byMonth.length ? ` (${esc(fmt.list(byMonth))} by month)` : ''}</span>`;
    $('footer').innerHTML = cfg.footer();
    if (M.sample) {
      $('sample').hidden = false;
      $('sample').innerHTML = '<b>Sample data.</b> Every address, company and record on this page is invented for layout review.';
      document.title = 'Sample data | ' + document.title;
    }
  }

  // ------------------------------------------------------------ the two exact details: heat cell and trigger strip
  // A state license: the number to copy, then the search page it goes into. The direct record link opens a blank form.
  const licAt = (c) => (/cslb\.ca\.gov/i.test(c.licenseUrl || '') ? ' at CSLB' : '');
  const licNo = (c) => `<span class="licno">${esc(c.license)}</span><button type="button" class="licopy" data-lic="${esc(c.license)}" aria-label="Copy license number ${esc(c.license)}">Copy</button>`;
  const licLook = (c) => (c.licenseUrl ? `<a class="liclook" href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">Look up license ${esc(c.license)}${licAt(c)}</a>` : '');
  const heat = (l, tag) => `<${tag || 'span'} class="heat g-${l.grade}"><b>${l.grade}</b><span>${l.score}</span></${tag || 'span'}>`;

  // One cell per day of the lead's own window, ending on the scan date. The filled cell is the trigger.
  const CW = 10, CG = 2, CH = 10;
  const dayPath = (from, to) => { let d = ''; for (let i = from; i <= to; i++) d += `M${i * CW} 0h${CW - CG}v${CH}h-${CW - CG}z`; return d; };
  function stripSymbols() {
    const wins = [...new Set(data.leads.map((l) => l.f.win || M.days || 30))];
    const svg = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${wins.map((w) => `<path id="strip${w}" d="${dayPath(0, w - 1)}"/>`).join('')}</defs></svg>`;
    document.body.insertAdjacentHTML('afterbegin', svg);
  }
  function strip(l) {
    const w = l.f.win || M.days || 30, f = l.f;
    const cell = (d) => Math.min(w - 1, w - 1 - H.ageOf(d));
    let on;
    if (f.dateKind === 'month') {
      const first = new Date(l.date + 'T12:00:00Z'), end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      on = `<path class="mo" d="${dayPath(Math.max(0, cell(l.date)), Math.min(w - 1, cell(end)))}"/>`;
    } else on = `<path class="on" d="${dayPath(Math.max(0, cell(l.date)), Math.max(0, cell(l.date)))}"/>`;
    const sale = f.saleDate && f.dateKind !== 'sale' && cell(f.saleDate) >= 0 ? `<path class="sale" d="${dayPath(cell(f.saleDate), cell(f.saleDate))}"/>` : '';
    return `<svg class="strip" viewBox="0 0 ${w * CW - CG} ${CH}" preserveAspectRatio="none" aria-hidden="true"><use href="#strip${w}"/>${sale}${on}</svg>`;
  }
  const whenLine = (l) => `<span>${esc(H.dateLabel(l))}</span>${FIXED || l.f.dateKind === 'month' ? '' : `<span>${H.ago(l.age == null ? H.ageOf(l.date) : l.age)}</span>`}`;

  // ------------------------------------------------------------ card
  const tick = (l, where) => `<label class="pick"><input type="checkbox" data-pick="${esc(l.id)}"${picks.has(l.id) ? ' checked' : ''}><span class="sr">Put ${esc(l.title)} on the mailing list</span>${where || ''}</label>`;
  function card(l) {
    const st = core.statusOf(l), facts = H.facts(l), chips = H.chips(l), sold = l.f.group === 'sold';
    const home = H.isHome(l);
    return `<article class="card${selected === l.id ? ' sel' : ''}" data-id="${esc(l.id)}">
      ${heat(l, 'div')}
      <div class="cb">
        <h3><button type="button" class="open" data-open="${esc(l.id)}">${esc(l.title)}</button></h3>
        <p class="where">${home || l.title.includes(l.address) ? '' : esc(l.address) + ', '}${esc(l.city)} ${esc(l.zip)}</p>
        ${sold ? '' : `<p class="what">${esc(l.type)}</p>`}
        ${facts.length ? `<p class="where">${facts.map(esc).join(', ')}</p>` : ''}
        ${chips.length || st !== core.statuses[0] ? `<p class="chips">${st !== core.statuses[0] ? `<b class="stat">${esc(st)}</b>` : ''}${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</p>` : ''}
        ${strip(l)}
        <p class="when">${whenLine(l)}</p>
      </div>
      ${tick(l)}
    </article>`;
  }

  // ------------------------------------------------------------ filters: nothing ticked means no limit
  const full = (g) => g.def || g.order;
  const isFull = (g) => { const s = core.F.sets[g.key], f = full(g); return s.size === f.length && f.every((v) => s.has(v)); };
  const labelOf = (g, v) => (g.labels && g.labels[v]) || v;
  function setOption(key, v, on) {
    const g = core.groups.find((x) => x.key === key), s = core.F.sets[key];
    S.shown = {}; S.listShown = ROWS;
    if (on && (isFull(g) || g.one || g.flag)) { core.only(key, v); return; }
    const next = new Set(isFull(g) ? [] : s); if (on) next.add(v); else next.delete(v);
    core.F.sets[key] = next.size ? next : new Set(full(g)); core.emit();
  }
  const clearGroup = (key) => { const g = core.groups.find((x) => x.key === key); core.F.sets[key] = new Set(full(g)); core.emit(); };
  const activeList = () => core.groups.filter((g) => !isFull(g)).map((g) => ({ key: g.key, text: g.flag ? g.label : `${g.label}: ${[...core.F.sets[g.key]].map((v) => labelOf(g, v)).join(', ')}` }))
    .concat(core.F.dfrom || core.F.dto ? [{ key: '@date', text: `Date: ${core.F.dfrom ? 'from ' + short(core.F.dfrom) : ''}${core.F.dto ? ' to ' + short(core.F.dto) : ''}` }] : [])
    .concat(core.F.q ? [{ key: '@q', text: `Search: ${S.q}` }] : []);

  function renderFilters() {
    const box = $('filters'); box.hidden = !S.filters; $('figs').hidden = S.filters; document.body.classList.toggle('filtering', S.filters);
    if (!S.filters) { box.innerHTML = ''; return; }
    const keepScroll = box.scrollTop, focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
    const opt = (g, v, c, kind) => { const on = !isFull(g) && core.F.sets[g.key].has(v); const id = `${g.key}|${v}`;
      return `<label class="opt${c ? '' : ' none'}"><input type="${kind || 'checkbox'}" name="f-${g.key}" data-f="${esc(id)}"${on ? ' checked' : ''}><span>${esc(g.flag ? g.label : labelOf(g, v))}</span><span class="n">${n0(c || 0)}</span></label>`; };
    const counts = tally();
    const parts = [], flags = [];
    for (const g of core.groups) {
      if (g.aud && g.aud !== S.aud) continue;
      const c = counts[g.key];
      if (g.flag) { if (c.yes || !isFull(g)) flags.push(opt(g, 'yes', c.yes)); continue; }
      let vals = g.order.filter((v) => v !== '-' && (c[v] || (!isFull(g) && core.F.sets[g.key].has(v)) || ['grade', 'county', 'status'].includes(g.key)));
      if (!vals.length) continue;
      if (g.key === 'city' || g.key === 'project') vals = vals.slice().sort((a, b) => (c[b] || 0) - (c[a] || 0));
      if (g.key === 'city' && S.cityFind) vals = vals.filter((v) => v.toLowerCase().includes(S.cityFind.toLowerCase()));
      parts.push([g.key, `<fieldset><legend>${esc(g.label)}</legend>${g.long ? `<input type="search" id="cityfind" data-f="cityfind" placeholder="Find a city" aria-label="Find a city" value="${esc(S.cityFind)}">` : ''}<div class="${g.long ? 'long' : ''}">${vals.map((v) => opt(g, v, c[v], g.one ? 'radio' : '')).join('') || '<p class="muted">No city by that name.</p>'}</div></fieldset>`]);
      if (g.key === 'county' && flags.length === 0) parts.push(['@flags', '']);
    }
    const html = parts.map(([k, h]) => (k === '@flags' ? (flags.length ? `<fieldset><legend>On the record</legend>${flags.join('')}</fieldset>` : '') +
      `<fieldset><legend>Date</legend><div class="quick">${[7, 14].map((d) => `<button type="button" class="btn ghost sm" data-last="${d}" data-f="last${d}"${core.F.dfrom === since(d) ? ' aria-pressed="true"' : ''}>${FIXED ? `Since ${short(since(d))}` : `Last ${d} days`}</button>`).join('')}</div>
       <div class="dates"><label>From <input type="date" id="dfrom" data-f="dfrom" value="${esc(core.F.dfrom)}"></label><label>To <input type="date" id="dto" data-f="dto" value="${esc(core.F.dto)}"></label></div></fieldset>` : h)).join('');
    box.innerHTML = `<div class="fhead"><h2>Filters</h2><button type="button" class="btn ghost sm" data-fclose data-f="fclose">Close</button></div>${html}
      <div class="ffoot"><button type="button" class="btn ghost" data-reset data-f="reset">Reset filters</button><button type="button" class="btn solid" data-fclose data-f="fdone">Show ${H.plural(rows.length, 'lead', 'leads')}</button></div>`;
    if (keepScroll) box.scrollTop = keepScroll;
    if (focus) { const el = box.querySelector(`[data-f="${CSS.escape(focus)}"]`); if (el) { el.focus({ preventScroll: true }); if (el.id === 'cityfind') el.setSelectionRange(el.value.length, el.value.length); } }
  }
  // Counts are for the side of the board in view, with every other filter applied. A lead counts for
  // a group when it passes all the others, so one pass over the leads fills every group.
  function tally() {
    const out = Object.fromEntries(core.groups.map((g) => [g.key, {}]));
    const add = (g, l) => { const v = g.get(l), c = out[g.key]; if (Array.isArray(v)) for (const k of v) c[k] = (c[k] || 0) + 1; else c[v] = (c[v] || 0) + 1; };
    const typed = core.F.q || core.F.dfrom || core.F.dto; // search and dates are checked by core.passes
    for (const l of data.leads) {
      if (!inAud(l)) continue;
      let miss = null, n = 0;
      for (const g of core.groups) { const s = core.F.sets[g.key], v = g.get(l); if (Array.isArray(v) ? !v.some((x) => s.has(x)) : !s.has(v)) { miss = g; if (++n > 1) break; } }
      if (n > 1 || (typed && !core.passes(l, miss ? miss.key : undefined))) continue;
      if (miss) add(miss, l); else for (const g of core.groups) add(g, l);
    }
    return out;
  }
  const inAud = (l) => (S.mode === 'list' ? l.f.group === S.group : l.f.audience === S.aud);

  // ------------------------------------------------------------ figures, toolbar, active filters
  function renderFigs() {
    $('figs').innerHTML = cfg.figures(passing, core.statusOf, data.leads.reduce((a, l) => a + (core.statusOf(l) !== 'New' && inAud(l) && core.passes(l, 'status') ? 1 : 0), 0), rows).map(([n, label, act], i) => `<button type="button" data-fig="${i}"${figOn(act) ? ' aria-pressed="true"' : ''}><b>${n0(n)}</b><span>${esc(label)}</span></button>`).join('');
  }
  const figOn = (a) => (a.only ? !isFull(core.groups.find((g) => g.key === a.only[0])) && core.F.sets[a.only[0]].size === 1 && core.F.sets[a.only[0]].has(a.only[1]) : a.list ? S.mode === 'list' && S.group === a.list : a.aud ? S.mode === 'board' && S.aud === a.aud : false);
  function figClick(a) {
    if (a.reset) { S.mode = 'board'; S.aud = 'residential'; doReset(); return; }
    if (a.list) { openList(a.list); return; }
    if (a.aud) { S.aud = a.aud; S.mode = 'board'; S.col = GROUPS.find((g) => g.aud === a.aud).key; render(); return; }
    if (a.worked) { core.F.sets.status = new Set(core.statuses.slice(1)); core.emit(); return; }
    if (figOn(a)) clearGroup(a.only[0]); else setOption(a.only[0], a.only[1], true);
  }

  function renderTools() {
    const c = { residential: 0, commercial: 0 }; for (const l of passing) c[l.f.audience]++;
    const n = activeList().filter((x) => x.key[0] !== '@' || x.key === '@date').length;
    const seg = (items, on, attr, label) => `<div class="seg" role="group" aria-label="${label}">${items.map(([k, t]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`;
    const typed = document.activeElement && document.activeElement.id === 'q';
    const left = S.mode === 'list'
      ? `<button type="button" class="btn ghost" data-board>Back to the board</button><label class="pickone"><span class="sr">Group</span><select id="lgroup">${GROUPS.map((g) => `<option value="${g.key}"${g.key === S.group ? ' selected' : ''}>${esc(g.label)}</option>`).join('')}</select></label>`
      : seg([['residential', `Homes <b>${n0(c.residential)}</b>`], ['commercial', `Businesses <b>${n0(c.commercial)}</b>`]], S.aud, 'data-aud', 'Homes or businesses');
    $('tools').innerHTML = `${left}
      ${S.mode === 'list' && !asCards() ? '' : seg([['score', 'Best first'], ['date', 'Newest first']], S.order, 'data-order', 'Order')}
      <input type="search" id="q" placeholder="Search address, city, ZIP, company" aria-label="Search leads" value="${esc(S.q)}">
      <button type="button" class="btn ghost" data-filters aria-expanded="${S.filters}">Filters${n ? ` <b>${n}</b>` : ''}</button>
      <button type="button" class="btn ghost" data-csv>Export ${H.plural(rows.length, 'lead', 'leads')} (CSV)</button>`;
    if (typed) { const q = $('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function renderActive() {
    const a = activeList();
    $('active').innerHTML = a.length ? a.map((x) => `<button type="button" data-clear="${esc(x.key)}">${esc(x.text.length > 90 ? x.text.slice(0, 88) + '...' : x.text)}<span aria-hidden="true">Remove</span><span class="sr">: remove this filter</span></button>`).join('') + '<button type="button" class="plain" data-reset>Reset filters</button>' : '';
  }

  // ------------------------------------------------------------ board
  const grouped = () => { const g = {}; for (const x of GROUPS) g[x.key] = []; for (const l of rows) g[l.f.group].push(l); return g; };
  const columnsNow = () => GROUPS.filter((g) => g.aud === S.aud);
  const ready = (l) => core.statusOf(l) === core.statuses[0] && !picks.has(l.id) && H.mailable(l);
  const readyUpTo = (list, max) => { let n = 0; for (const l of list) if (ready(l) && ++n === max) break; return n; };
  function colHtml(g, list) {
    const n = S.shown[g.key] || STEP, take = readyUpTo(list, pickSize);
    const empty = `<div class="empty"><p>No leads here match these filters.</p>${cfg.emptyNote(g.key) && noOrange(list, g) ? `<p>${esc(cfg.emptyNote(g.key))}</p>` : ''}<button type="button" class="btn ghost sm" data-reset>Reset filters</button></div>`;
    return `<section class="col${S.col === g.key ? ' on' : ''}" data-col="${g.key}" aria-label="${esc(g.label)}">
      <header><div><h2>${esc(g.label)}</h2><b class="cn">${n0(list.length)}</b></div><p>${esc(g.sub)}</p>
        <div class="ca">${list.length ? `<button type="button" class="btn line sm" data-best="${g.key}"${take ? '' : ' disabled'}>${take ? `Pick the ${S.order === 'date' ? 'newest' : 'best'} ${n0(take)} to mail` : 'All picked or worked'}</button><button type="button" class="link" data-list="${g.key}">See as a list</button>` : ''}</div></header>
      <div class="cards">${list.slice(0, n).map(card).join('') || empty}</div>
      ${list.length > n ? `<footer><button type="button" class="btn ghost" data-more="${g.key}">Show ${n0(Math.min(STEP, list.length - n))} more</button><span>${n0(n)} of ${n0(list.length)} shown</span></footer>` : ''}
    </section>`;
  }
  // The Orange County note belongs only where the county filter emptied the column.
  const noOrange = (list) => !list.length && core.F.sets.county.has('Orange County') && !core.F.sets.county.has('Los Angeles County');
  function renderBoard() {
    const g = grouped(), cols = columnsNow();
    if (!cols.some((c) => c.key === S.col)) S.col = cols[0].key;
    $('board').className = `board n${cols.length}`;
    $('board').innerHTML = cols.map((c) => colHtml(c, g[c.key])).join('');
    $('colswitch').hidden = false;
    $('colswitch').innerHTML = cols.map((c) => `<button type="button" data-colto="${c.key}" aria-pressed="${c.key === S.col}"><b>${n0(g[c.key].length)}</b>${esc(c.tab)}</button>`).join('');
  }

  // ------------------------------------------------------------ list of one group
  function renderList() {
    const g = GROUP[S.group], free = rows.filter(ready).length, take = Math.min(pickSize, free);
    $('colswitch').hidden = true; $('board').className = 'listview';
    const head = `<header class="lhead"><div><h2>${esc(g.label)} <b class="cn">${n0(rows.length)}</b></h2><p>${esc(g.sub)}</p></div>
      <div class="ca"><button type="button" class="btn line sm" data-best="${g.key}"${take ? '' : ' disabled'}>${take ? `Pick the first ${n0(take)} to mail` : 'All picked or worked'}</button>${free > take ? `<button type="button" class="link" data-best="${g.key}" data-all>Pick all ${n0(free)}</button>` : ''}</div></header>`;
    if (!rows.length) { $('board').innerHTML = head + `<div class="empty"><p>No leads here match these filters.</p>${noOrange(rows) && cfg.emptyNote(g.key) ? `<p>${esc(cfg.emptyNote(g.key))}</p>` : ''}<button type="button" class="btn ghost sm" data-reset>Reset filters</button></div>`; return; }
    const show = rows.slice(0, S.listShown);
    const more = rows.length > show.length ? `<div class="lmore"><button type="button" class="btn ghost" data-morerows>Show ${n0(Math.min(ROWS, rows.length - show.length))} more</button><span>${n0(show.length)} of ${n0(rows.length)} shown</span></div>` : '';
    if (asCards()) { $('board').innerHTML = head + `<div class="cards">${show.map(card).join('')}</div>` + more; return; }
    const sort = core.sort;
    const th = cfg.columns.map((c) => `<th scope="col" class="c-${c.k}"${sort.k === c.k ? ` aria-sort="${sort.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${c.k}">${esc(c.t)}${sort.k === c.k ? `<svg class="dir ${sort.dir}" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>` : ''}</button></th>`).join('');
    const two = (a, b) => `${a || ''}${b ? `<span class="l2">${b}</span>` : ''}`;
    const tr = (l) => { const c = H.company(l), f = H.facts(l), st = core.statusOf(l), chips = H.chips(l).filter((x) => !/Phone|Company/.test(x));
      return `<tr data-id="${esc(l.id)}"${selected === l.id ? ' class="sel"' : ''}><td class="c-pick">${tick(l)}</td><td class="c-grade">${heat(l)}</td>
        <td class="c-title">${two(`<button type="button" class="open" data-open="${esc(l.id)}">${esc(l.title)}</button>`, `${H.isHome(l) || l.title.includes(l.address) ? '' : esc(l.address) + ', '}${esc(l.city)} ${esc(l.zip)}`)}</td>
        <td class="c-type">${two(esc(l.type), chips.map((x, i) => esc(i ? lc(x) : x)).join(', '))}</td>
        <td class="c-date">${strip(l)}<span class="when">${whenLine(l)}</span></td>
        <td class="c-facts">${two(esc(f[0] || ''), f.slice(1).map(esc).join(', '))}</td>
        <td class="c-company">${c ? two(esc(c.org), c.phone ? esc(c.phone) : esc(c.role)) : H.isHome(l) ? '<span class="muted">By mail</span>' : '<span class="muted">No phone on record</span>'}</td>
        <td class="c-status">${st === core.statuses[0] ? `<span class="muted">${esc(st)}</span>` : `<b class="stat">${esc(st)}</b>`}</td></tr>`; };
    $('board').innerHTML = head + `<table class="list"><caption class="sr">${esc(g.label)}</caption><thead><tr><th scope="col" class="c-pick"><span class="sr">Mailing list</span></th>${th}<th scope="col" class="c-status">Status</th></tr></thead><tbody>${show.map(tr).join('')}</tbody></table>` + more;
  }
  function openList(key) { S.mode = 'list'; S.group = key; S.aud = GROUP[key].aud; S.col = key; S.listShown = ROWS; render(); window.scrollTo({ top: 0 }); }

  // ------------------------------------------------------------ mailing bar
  function renderPicks() {
    const list = [...picks].map((id) => byId.get(id)).filter(Boolean);
    const ok = list.filter((l) => H.mailRow(l) && !['Do not contact', 'Not now'].includes(core.statusOf(l)));
    const bar = $('pickbar'); bar.classList.toggle('has', !!list.length);
    const off = list.length - ok.length;
    bar.innerHTML = list.length
      ? `<p><b>${H.plural(list.length, 'address', 'addresses')}</b> picked to mail${off ? `<span class="muted">. ${n0(off)} left out of the file: no ZIP, or marked Not now or Do not contact</span>` : ''}</p>
         <div><button type="button" class="btn solid" data-mail${ok.length ? '' : ' disabled'}>Download mailing list (CSV)</button><button type="button" class="btn line" data-markall>Mark as contacted</button><button type="button" class="link" data-unpick>Clear</button></div>`
      : `<p>Tick an address to put it on the mailing list, or take the best of a column in one click.</p><label>Pick <input type="number" id="psize" min="1" max="999" value="${pickSize}"> at a time</label>`;
  }
  function pickBest(key, all) {
    const list = rows.filter((l) => l.f.group === key).filter(ready).slice(0, all ? undefined : pickSize);
    list.forEach((l) => picks.add(l.id)); keep(); render(); say(`${H.plural(list.length, 'address', 'addresses')} added to the mailing list`);
  }
  function downloadMail() {
    const list = [...picks].map((id) => byId.get(id)).filter((l) => l && !['Do not contact', 'Not now'].includes(core.statusOf(l)));
    core.exportMail(list); say('Mailing list downloaded');
  }
  function markAll() {
    const list = [...picks].map((id) => byId.get(id)).filter((l) => l && core.statusOf(l) === core.statuses[0]);
    picks.clear(); keep();
    // core.setStatus redraws the board each time, so write all but the last through one quiet pass.
    quiet = true; list.forEach((l) => core.setStatus(l, core.statuses[1])); quiet = false; render();
    say(`${H.plural(list.length, 'lead', 'leads')} marked as contacted`);
  }

  // ------------------------------------------------------------ render
  let quiet = false;
  // The order of all leads for a sort does not depend on the filters, so each order is worked out once.
  const orders = new Map(), words = new Intl.Collator(M.locale || 'en-US', { numeric: true });
  function inOrder() {
    const { k, dir } = core.sort, key = `${k}|${dir}`;
    if (!orders.has(key)) {
      const col = cfg.columns.find((c) => c.k === k) || { v: (l) => l.score }, m = dir === 'asc' ? 1 : -1;
      const v = new Map(data.leads.map((l) => [l, col.v(l)])), cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      const num = (x) => typeof x === 'number', iso = k === 'date';
      orders.set(key, data.leads.slice().sort((a, b) => { const x = v.get(a), y = v.get(b);
        return (num(x) && num(y) ? x - y : iso ? cmp(x, y) : words.compare(String(x ?? ''), String(y ?? ''))) * m || cmp(b.date, a.date) || b.score - a.score; }));
    }
    return orders.get(key);
  }
  function render() {
    if (quiet) return;
    if (S.mode === 'board' || narrow.matches) { const want = S.order === 'date' ? 'date' : 'grade'; if (core.sort.k !== want || core.sort.dir !== 'desc') { quiet = true; core.setSort(want); if (core.sort.dir !== 'desc') core.setSort(want); quiet = false; } }
    passing = inOrder().filter((l) => core.passes(l)); rows = passing.filter(inAud); layout();
    renderFilters(); renderTools(); renderActive(); renderFigs(); // filters first: reading their scroll position is free while the page is settled
    if (S.mode === 'list') renderList(); else renderBoard();
    renderPicks();
  }
  core.on(render);
  // With a record open, or filters open on a middle-sized screen, the board shows one column and a
  // switch, so nothing sits under the record and the open lead stays in view.
  const asCards = () => narrow.matches || !!selected;
  function layout() {
    document.body.classList.toggle('open', !!selected);
    document.body.classList.toggle('solo', narrow.matches || !!selected || (S.filters && mid.matches));
    document.querySelectorAll('#board > .col').forEach((c) => c.classList.toggle('on', c.dataset.col === S.col));
    document.querySelectorAll('#colswitch [data-colto]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.colto === S.col));
  }
  function relayout() { layout(); if (S.mode === 'list' && !narrow.matches) renderList(); }
  const doReset = () => { S.shown = {}; S.listShown = ROWS; S.cityFind = ''; S.q = ''; if ($('q')) $('q').value = ''; core.reset(); };

  // ------------------------------------------------------------ record drawer
  const dl = (pairs) => { const p = pairs.filter((x) => x[1] !== '' && x[1] != null && x[1] !== false); return p.length ? '<dl>' + p.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') + '</dl>' : ''; };
  const tel = (p) => `<a class="tel" href="tel:${esc(p.replace(/[^\d+]/g, ''))}">${esc(p)}</a>`;
  function neighbours(l) { const list = rows.filter((x) => x.f.group === l.f.group), i = list.findIndex((x) => x.id === l.id); return i < 0 ? [] : [list[i - 1], list[i + 1], i + 1, list.length]; }
  function openDrawer(id, who0) {
    const l = byId.get(id); if (!l) return;
    const first = !selected; if (first) lastFocus = document.activeElement;
    selected = id;
    if (first && mid.matches && S.filters) { S.filters = false; renderFilters(); renderTools(); }
    if (S.mode === 'board' && l.f.audience === S.aud) S.col = l.f.group;
    if (first) relayout(); else layout();
    document.querySelectorAll('[data-id]').forEach((e) => e.classList.toggle('sel', e.dataset.id === id));
    const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.address}, ${l.city}, ${l.region || ''} ${l.zip || ''}`)}`;
    const contacts = l.contacts.map((c) => `<div class="contact"><h4>${esc(c.org || c.role)}</h4>${dl([
      ['Role', c.org ? esc(c.role) : ''],
      ['Named on', c.org && c.on ? esc(H.onPhrases(H.onList(c.on))).replace(/^the /, 'The ') : ''],
      ['Write to', c.mailName ? esc(c.mailName) : ''],
      ['Phone', c.phone ? tel(c.phone) : ''],
      ['License', c.license ? `${licNo(c)}${licLook(c)}` : ''],
      [esc(c.addressNote || (/mailing/i.test(c.role) ? 'Mail goes to' : c.org && c.address ? 'Business address' : 'Address')), esc(c.address || (c.mailName && !c.org ? `${l.address}, ${l.city}, ${l.region || ''} ${l.zip || ''}` : '')) + (c.org && H.addrNote(c) ? `<span class="l2">${H.addrNote(c)}</span>` : '')],
    ])}</div>`).join('');
    const cautions = cfg.cautions(l), offers = H.services(l), recips = cfg.letters.recipients(l);
    const permits = (l.f.permits || []).map((p) => `<li><b>${esc(p.label)}</b><span>${esc((H.DATE_LABEL[p.dateKind] || short)(p.date))}${p.id ? `, no. ${esc(p.id)}` : ''}${p.valuation ? `, valued at ${money(p.valuation)}` : ''}${p.beforeSale ? '. From before the sale' : ''}</span>${p.desc ? `<q>${esc(p.desc.length > 160 ? p.desc.slice(0, 157) + '...' : p.desc)}</q>` : ''}<span class="muted">${esc(H.srcShort(p.source))}</span></li>`).join('');
    const [prev, next, pos, total] = neighbours(l);
    const w = l.f.win || M.days;
    $('drawer').innerHTML = `
      <header class="dh">
        <div class="dnav"><span class="muted">${pos ? `${n0(pos)} of ${n0(total)} in ${esc(GROUP[l.f.group].label)}` : esc(GROUP[l.f.group].label)}</span>
          <button type="button" class="btn ghost sm" data-go="${prev ? esc(prev.id) : ''}"${prev ? '' : ' disabled'}>Previous</button><button type="button" class="btn ghost sm" data-go="${next ? esc(next.id) : ''}"${next ? '' : ' disabled'}>Next</button>
          <button type="button" class="btn ghost sm" data-close>Close</button></div>
        <div class="dt">${heat(l, 'div')}<div><h2 id="dtitle" tabindex="-1">${esc(l.title)}</h2><p>${H.isHome(l) || l.title.includes(l.address) ? '' : esc(l.address) + ', '}${esc(l.city)}, ${esc(l.region || '')} ${esc(l.zip)}</p><p class="what">${esc(l.type)}</p></div></div>
        <div class="dstrip">${strip(l)}<p class="when"><span>${short(since(w))}</span><b>${esc(H.dateLabel(l))}${FIXED || l.f.dateKind === 'month' ? '' : `, ${H.ago(l.age == null ? H.ageOf(l.date) : l.age)}`}</b><span>${short(M.asOf)}</span></p>${l.f.dateKind === 'month' ? `<p class="wnote">${esc(H.monthNote(l))}</p>` : ''}</div>
        <div class="dact"><label>Status <select data-status>${core.statuses.map((s) => `<option${core.statusOf(l) === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          ${H.mailRow(l) ? tick(l, '<span>On the mailing list</span>') : '<span class="muted">No ZIP on the record, so it cannot be mailed</span>'}</div>
      </header>
      <section><h3>Who to contact</h3>${contacts}${cfg.noPhone(l) ? `<p class="muted">${esc(cfg.noPhone(l))}</p>` : ''}</section>
      <section><h3>Why now</h3><p class="why">${esc(cfg.whyNow(l))}</p></section>
      ${cautions.length ? `<section class="check"><h3>Check before you write or call</h3><ul>${cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>` : ''}
      ${offers.length ? `<section><h3>What to offer</h3><ul class="offers">${offers.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><span>${esc(s.why)}</span></li>`).join('')}</ul></section>` : ''}
      <section><h3>Letter</h3>
        ${recips.length > 1 ? `<div class="seg" role="group" aria-label="Recipient">${recips.map((r) => `<button type="button" data-who="${r.key}">${esc(r.label)}</button>`).join('')}</div>` : ''}
        <textarea class="letter" id="letter" aria-label="${esc(recips[0].label)}" spellcheck="true"></textarea>
        <p class="muted" id="holes"></p>
        <div class="acts"><button type="button" class="btn line" data-copy>Copy letter</button><button type="button" class="btn ghost" data-sender aria-expanded="false">Your details</button></div>
        <div id="senderbox" hidden>${cfg.letters.senderFields.map(([k, t, ph]) => `<label>${esc(t)}<input type="text" data-s="${k}" placeholder="${esc(ph)}" value="${esc(core.sender[k] || '')}"></label>`).join('')}<p class="muted">Saved in this browser and used in every letter.</p></div>
      </section>
      <section><h3><label for="note">Notes</label></h3><textarea id="note" data-note rows="3" placeholder="Saved in this browser only">${esc(core.noteOf(l))}</textarea></section>
      ${permits ? `<section><h3>${H.plural(l.f.permits.length, 'permit', 'permits')} on file</h3><ul class="permits">${permits}</ul></section>` : ''}
      <section><h3>Record</h3>${dl(cfg.record(l))}<p class="links"><a href="${maps}" target="_blank" rel="noopener">Map</a>${(l.links || []).map((k) => `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(k.label)}</a>`).join('')}</p></section>
      <section><h3>Why grade ${l.grade}</h3><table class="why-t"><tbody>${(l.why || []).map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.pts > 0 ? '+' : ''}${r.pts}</td></tr>`).join('')}<tr class="sum"><td>Score</td><td class="num">${l.score}</td></tr></tbody></table>${FIXED ? `<p class="muted">Days are counted back from ${date(FIXED.to)}.</p>` : ''}</section>`;
    const d = $('drawer'); d.hidden = false; d.scrollTop = 0;
    let who = recips.some((r) => r.key === who0) ? who0 : (recips.find((r) => r.org && `co:${r.org}` === who0) || recips.find((r) => r.org && /^co:/.test(who0 || '')) || recips[0]).key;
    const fill = () => {
      const text = cfg.letters.draft(l, who, core.sender); $('letter').value = text;
      const holes = [...new Set(text.match(/\[[^\]]+\]/g) || [])];
      $('holes').textContent = holes.length ? `${H.plural(holes.length, 'blank', 'blanks')} to fill before it goes out: ${holes.map((h) => h.slice(1, -1)).join(', ')}. Use Your details.` : '';
      d.querySelectorAll('[data-who]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.who === who));
    };
    fill();
    const here = document.querySelector(`main:not([hidden]) [data-id="${CSS.escape(id)}"]`); if (here && !narrow.matches) here.scrollIntoView({ block: 'nearest' });
    if (who0) d.querySelector('.letter').scrollIntoView({ block: 'center' });
    $('dtitle').focus({ preventScroll: true });
    d.onclick = (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if ('close' in t.dataset) closeDrawer();
      else if (t.dataset.go) openDrawer(t.dataset.go);
      else if (t.dataset.who) { who = t.dataset.who; fill(); }
      else if ('copy' in t.dataset) { const done = (x) => { t.textContent = x; setTimeout(() => { t.textContent = 'Copy letter'; }, 1600); };
        const old = () => { $('letter').select(); done(document.execCommand('copy') ? 'Copied' : 'Press Ctrl+C'); };
        if (navigator.clipboard) navigator.clipboard.writeText($('letter').value).then(() => done('Copied'), old); else old(); }
      else if ('sender' in t.dataset) { const b = $('senderbox'); b.hidden = !b.hidden; t.setAttribute('aria-expanded', !b.hidden); if (!b.hidden) b.querySelector('input').focus(); }
    };
    d.oninput = (e) => { if (e.target.dataset.s) { core.setSender(e.target.dataset.s, e.target.value.trim()); fill(); } };
    d.onchange = (e) => {
      const t = e.target;
      if ('status' in t.dataset) { if (t.value === 'Do not contact') { picks.delete(l.id); keep(); const b = d.querySelector('[data-pick]'); if (b) b.checked = false; } core.setStatus(l, t.value); say(`Status set to ${t.value}`); }
      else if ('note' in t.dataset) core.setNote(l, t.value);
    };
  }
  function closeDrawer() {
    const d = $('drawer'); if (d.hidden) return;
    const note = $('note'), l = byId.get(selected); if (note && l && note.value !== core.noteOf(l)) core.setNote(l, note.value);
    d.hidden = true; d.innerHTML = '';
    const id = selected; selected = null; relayout(); document.querySelectorAll('.sel[data-id]').forEach((x) => x.classList.remove('sel'));
    const back = document.querySelector(`main [data-open="${CSS.escape(id)}"]`) || lastFocus; if (back && back.isConnected) { back.focus({ preventScroll: true }); (back.closest('[data-id]') || back).scrollIntoView({ block: 'nearest' }); }
  }

  // ------------------------------------------------------------ document tabs. Cells carry their heading so tables stack on a phone.
  const table = (cols, body, cls) => `<table class="dt-table ${cls || ''}"><thead><tr>${cols.map((c) => `<th scope="col"${c[0] === '#' ? ' class="num"' : ''}>${esc(c.replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${body.map((r) => (r.sub ? `<tr class="sub"><td colspan="${cols.length}">${r.sub}</td></tr>` : r.group ? `<tr class="grp"><td colspan="${cols.length}">${r.group}</td></tr>` : `<tr>${r.map((v, i) => `<td data-l="${esc(cols[i].replace(/^#/, ''))}"${cols[i][0] === '#' ? ' class="num"' : ''}>${v == null ? '' : v}</td>`).join('')}</tr>`)).join('')}</tbody></table>`;
  const host = (u) => esc(String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '').slice(0, 64));

  // ---- Companies to call
  const C = { q: '', phone: false, sort: 'recent', open: new Set() };
  const COMP = cfg.COMPANIES.map((c) => { const ls = c.ids.map((id) => byId.get(id)).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date)); return { ...c, ls, last: ls[0] ? ls[0].date : '', cities: [...new Set(ls.map((l) => l.city))] }; }).filter((c) => c.ls.length);
  function renderCompanies() {
    $('view-companies').innerHTML = `<h2>Companies to call</h2>
      <p class="lede">${COMP.length ? `${H.plural(COMP.length, 'builder, pool or landscaping company is', 'builders, pool and landscaping companies are')} named on the permits behind these leads, ${n0(COMP.filter((c) => c.phone).length)} with a phone. Each is listed once, however many jobs it has.` : 'No builder, pool or landscaping company is named on a permit here.'} New restaurants and shops have no phone in the records: find them under Businesses on the Leads tab.</p>
      ${COMP.length ? `<div class="tools"><input type="search" id="cq" placeholder="Search company, city, role" aria-label="Search companies"><label class="opt inline"><input type="checkbox" id="cp"><span>With a phone on file</span></label>
      <label class="pickone">Order <select id="cs"><option value="recent">Latest activity first</option><option value="jobs">Most jobs first</option><option value="name">By name</option></select></label>
      <button type="button" class="btn solid" id="ccsv">Export companies (CSV)</button><span class="muted" id="cn"></span></div><div id="crows"></div>` : ''}`;
    if (COMP.length) drawCompanies();
  }
  const by = { recent: (a, b) => b.last.localeCompare(a.last) || b.ls.length - a.ls.length, jobs: (a, b) => b.ls.length - a.ls.length || b.last.localeCompare(a.last), name: (a, b) => a.company.localeCompare(b.company) };
  const compNow = () => COMP.filter((c) => (!C.phone || c.phone) && (!C.q || C.q.toUpperCase().split(/\s+/).every((w) => [c.company, c.role, c.phone, c.license, ...c.cities].join(' ').toUpperCase().includes(w)))).sort(by[C.sort]);
  const latest = (l) => `${esc(H.dateLabel(l))}${FIXED || l.f.dateKind === 'month' ? '' : `<span class="l2">${H.ago(H.ageOf(l.date))}</span>`}`;
  const leadLink = (l) => `<button type="button" class="link" data-open="${esc(l.id)}">${esc(l.title)}, ${esc(l.city)}</button>`;
  function drawCompanies() {
    const list = compNow(); $('cn').textContent = `${H.plural(list.length, 'company', 'companies')}`;
    $('crows').innerHTML = list.length ? table(['Company', 'Latest on their permits', 'Phone or license', 'Jobs on this list', ''], list.flatMap((c) => {
      const open = C.open.has(c.company), many = c.ls.length > 1;
      const lic = c.license ? `<span class="licrow">License ${licNo(c)}</span>${licLook(c)}` : '';
      return [[`<b>${esc(c.company)}</b><span class="l2">${esc(c.role)}</span>${c.address ? `<span class="l2">${esc(c.address)}${H.addrNote(c) ? `. ${H.addrNote(c)}` : ''}</span>` : ''}`, latest(c.ls[0]),
        c.phone ? tel(c.phone) + (lic ? `<span class="l2">${lic}</span>` : '') : lic || '<span class="muted">Neither on the record</span>',
        many ? `<button type="button" class="btn ghost sm" data-jobs="${esc(c.company)}" aria-expanded="${open}">${open ? 'Hide' : 'Show'} ${H.plural(c.ls.length, 'job', 'jobs')}</button>` : leadLink(c.ls[0]),
        `<button type="button" class="btn line sm" data-open="${esc(c.ls[0].id)}" data-who0="co:${esc(c.company)}">${c.address ? 'Open the letter' : 'Open the note'}</button>`]]
        .concat(open && many ? [{ sub: `<ul class="jobs">${c.ls.map((l) => `<li><span class="jd">${esc(H.dateLabel(l))}</span>${leadLink(l)}<span class="jw">${esc(l.type)}</span></li>`).join('')}</ul>` }] : []);
    }), 'companies') : '<div class="empty"><p>No company matches. Clear the search or the phone filter.</p></div>';
  }
  function csvFile(name, rows2) {
    const csv = rows2.map((r) => r.map((v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  const slug = (M.name || 'leads').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const exportCompanies = () => csvFile(`${slug}-companies-${fmt.today()}.csv`, [['Company', 'Role', 'Phone', 'License', 'Address', 'ZIP', 'Address note', 'Jobs on this list', 'Latest date', 'Latest event', 'Job addresses, newest first']].concat(compNow().map((c) => [c.company, c.role, c.phone, c.license, c.address, ((c.address || '').match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || '', H.addrNote(c), c.ls.length, c.ls[0].f.dateKind === 'month' ? c.last.slice(0, 7) : c.last, H.dateLabel(c.ls[0]), c.ls.map((l) => `${l.address}, ${l.city}`).join('; ')])));

  // ---- Services
  function renderServices() {
    const n = {}; for (const l of data.leads) for (const s of H.services(l)) n[s.id] = (n[s.id] || 0) + 1;
    const AUD = { residential: 'Homes', commercial: 'Businesses', both: 'Homes and businesses' };
    // Summaries carry notes about where a page sits on the site. Those help us, not the reader.
    const clean = (t) => String(t || '').split(/(?<=\.)\s+/).filter((x) => !/menu group|does not name|repeats the/i.test(x)).join(' ');
    $('view-services').innerHTML = `<h2>Services</h2><p class="lede">${H.plural(cfg.SERVICES.length, 'service', 'services')} from ${host(M.site)}. Each lead gets up to four, picked by what its record shows. The site prints no prices, so none are shown.</p>
      ${table(['Service', 'For', 'What it is', '#Leads matched'], cfg.SERVICES.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || a.title.localeCompare(b.title)).map((s) => [`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`, AUD[s.audience] || '', esc(clean(s.summary)), n0(n[s.id] || 0)]), 'services')}`;
  }

  // ---- Sources
  function renderSources() {
    const src = data.sources || [], used = src.filter((s) => !s.manual);
    const dropped = (M.dropped || []).filter((d) => d.n).sort((a, b) => b.n - a.n);
    const failed = src.filter((s) => s.error);
    const sentence = (t) => { const s = String(t).trim(); return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.'); };
    const health = HL ? `<h3>Source status</h3>
      <p>${esc(HL.schedule || '')} ${HL.at ? `Last scan ${when(HL.at)}` : `Data last pulled ${when(checkedAt())}, before the first scheduled scan`}. Public sites limit how often a program may ask. A pause for that is normal: the records from the last good pull stay on the page, and a later scan tries again at the time shown here.</p>
      <p>In this table a lead counts under every source that has a record of it, so the column adds up to more than the page total.</p>
      ${table(['Source', 'Status', 'Last good pull', '#Leads with its records', 'Detail'], HL.sources.map((x) => [`<b>${esc(x.name)}</b>`, `${mark(x.status)}${esc(PAUSE[x.status] || x.label)}`, x.status === 'manual' ? '' : when(x.lastOk) + (LEVEL[x.status] !== 'ok' && differs(x.dataFrom, x.lastOk) ? `<span class="l2">showing the pull of ${when(x.dataFrom)}</span>` : ''), n0(x.leads), esc(localTimes(x.detail)) + (x.calls ? `<span class="l2">${H.plural(x.calls, 'call', 'calls')} this scan${x.waited ? `, ${n0(x.waited)} s waiting` : ''}</span>` : '')]), 'status')}
      ${(HL.runs || []).length ? `<h3>Recent scans</h3>${table(['Scan', 'Sources', '#Leads'], HL.runs.map((r) => { const bad = Object.entries(r.s).filter(([, v]) => !['ok', 'manual'].includes(v)), all = Object.values(r.s).filter((v) => v !== 'manual').length;
        return [when(r.at), bad.length ? bad.map(([k, v]) => `<span class="run">${mark(v)}${esc(H.srcShort(k))}: ${SHORT[v] || esc(v)}</span>`).join('') + (all > bad.length ? `<span class="run">${mark('ok')}${n0(all - bad.length)} connected</span>` : '') : `${mark('ok')}${all === 1 ? 'Connected' : `All ${n0(all)} connected`}`, n0(r.leads)]; }), 'runs')}` : `<h3>Recent scans</h3><p>No scheduled scans yet.${HL.schedule ? ' ' + esc(HL.schedule) : ''}</p>`}` : '';
    $('view-sources').innerHTML = `<h2>Sources</h2>
      <p class="lede">${n0(data.leads.length)} leads from ${H.plural(used.length, 'public source', 'public sources')}${FIXED ? `. The data set is fixed and does not refresh: permits, licenses and new businesses from ${short(FIXED.from)} to ${date(FIXED.to)}${FIXED.soldFrom ? `, and homes sold from ${short(FIXED.soldFrom)} to ${date(FIXED.soldTo)}. The county posts sales about four weeks late, so those were the latest it had` : ''}.` : `, as of ${date(M.asOf)}. ${HL ? 'The page updates after each scan.' : 'This is a single scan and does not refresh.'}`}</p>
      <p>${esc(cfg.orangeNote)}</p><p>${esc(cfg.saleNote)}</p>
      ${failed.length ? `<p>${FIXED ? 'Taken from an earlier pull' : 'Not fresh in this scan'}: ${esc(fmt.list(failed.map((s) => s.name)))}.${HL ? ' The table below shows which pull each one comes from.' : ''}</p>` : ''}
      ${M.heldBack ? `<p>${H.plural(M.heldBack, 'lower scored lead is', 'lower scored leads are')} held back to keep the page quick.</p>` : ''}
      ${health}
      <h3>Sources used</h3><p>In this table each lead counts once, under the source that set its date.</p>
      ${table(['Source', 'Publisher', 'What it gives', 'Contact on the record', FIXED ? 'Publisher updates' : 'How fresh', FIXED ? 'Dates' : 'Window', '#Leads it dated'], used.map((s) => [`<b>${esc(s.name)}</b>${s.area ? `<span class="l2">${esc(s.area)}</span>` : ''}`, `${esc(s.publisher)}<span class="l2"><a href="${esc(s.url)}" target="_blank" rel="noopener">${host(s.url)}</a></span>`, esc(s.provides), esc(s.contact), esc(s.lag), esc(s.window || `Last ${n0(s.days || M.days)} days`), n0(s.count)]), 'used')}
      ${dropped.length ? `<h3>Left out, and why</h3><p>${H.plural(dropped.reduce((a, d) => a + d.n, 0), 'record was', 'records were')} read and not turned into leads.</p>${table(['#Records', 'Reason'], dropped.map((d) => [n0(d.n), esc(sentence(d.text))]), 'left')}` : ''}
      <h3>What each source provides</h3>
      ${table(['Field'].concat(cfg.fieldMatrix.cols), cfg.fieldMatrix.rows.map((r) => r.map((v, i) => (i ? `<span class="${/^(No|n\/a|Not)/.test(v) ? 'muted' : ''}">${esc(v)}</span>` : `<b>${esc(v)}</b>`))), 'matrix')}
      ${(data.checked || []).length ? `<h3>Checked and not used</h3>${table(['Source', 'Why not'], data.checked.map((s) => [`<b>${esc(s.name)}</b>${s.url ? `<span class="l2"><a href="${esc(s.url)}" target="_blank" rel="noopener">${host(s.url)}</a></span>` : ''}`, esc(s.why)]), 'left2')}` : ''}
      <h3>How a lead is built</h3><ul>${cfg.howBuilt.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  // ---- Scoring, generated from data.rules
  function renderScoring() {
    const G = data.grades || [], total = data.leads.length || 1;
    const spread = (ls) => G.map((g) => n0(ls.filter((l) => l.grade === g.g).length)).concat(n0(ls.length));
    const groups = [...new Set((data.rules || []).map((r) => r.group))], pts = (n) => `${n > 0 ? '+' : ''}${n}`;
    const ex = data.leads[0], raw = ex ? (ex.why || []).reduce((a, r) => a + r.pts, 0) : 0;
    $('view-scoring').innerHTML = `<h2>Scoring</h2>
      <p class="lede">Each lead scores from 0 to 100: the points of every rule it matches, added up. This page is written by the scoring code, so it always agrees with the board.${FIXED ? ` Days are counted back from ${date(FIXED.to)}.` : ''}</p>
      <h3>Grades</h3>
      ${table(['Grade', 'Score', 'What to do', '#Leads'], G.map((g, i) => [`<span class="heat g-${g.g}"><b>${g.g}</b></span>`, `${g.min < 0 ? 0 : g.min} to ${i ? G[i - 1].min - 1 : 100}`, esc(g.action || ''), n0(data.leads.filter((l) => l.grade === g.g).length)]), 'grades')}
      <h3>Grades by group</h3>
      ${table(['Group'].concat(G.map((g) => '#' + g.g), '#All'), GROUPS.map((g) => [esc(g.label)].concat(spread(data.leads.filter((l) => l.f.group === g.key)))), 'spread')}
      <h3>Rules</h3>
      ${table(['Rule', '#Points', '#Leads matching'], groups.flatMap((g) => [{ group: `<b>${esc(g)}</b> ${esc((data.groups || {})[g] || '')}` }].concat(data.rules.filter((r) => r.group === g).map((r) => [esc(r.label), pts(r.pts), `${n0(r.n)} <span class="muted">(${Math.round((100 * r.n) / total)}%)</span>`]))), 'rules')}
      ${ex ? `<h3>Worked example</h3><p>The top lead: <button type="button" class="link" data-open="${esc(ex.id)}">${esc(ex.title)}, ${esc(ex.city)}</button>. ${esc(ex.type)}. ${esc(H.dateLabel(ex))}.</p>
      ${table(['Rule matched', '#Points'], (ex.why || []).map((r) => [esc(r.label), pts(r.pts)]).concat(raw !== ex.score ? [['Points added up', String(raw)], [`Score is kept between 0 and 100`, pts(ex.score - raw)]] : [], [['<b>Score</b>', `<b>${ex.score}, grade ${ex.grade}</b>`]]), 'rules')}` : ''}
      <h3>Before you write or call</h3><ul>${cfg.outreach.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  // ------------------------------------------------------------ tabs and events
  const TABS = ['leads', 'companies', 'services', 'sources', 'scoring'];
  const DRAW = { companies: renderCompanies, services: renderServices, sources: renderSources, scoring: renderScoring }, drawn = new Set();
  function showTab() {
    const t = (location.hash || '#leads').slice(1), tab = TABS.includes(t) ? t : 'leads';
    if (DRAW[tab] && !drawn.has(tab)) { DRAW[tab](); drawn.add(tab); }
    TABS.forEach((k) => { $('view-' + k).hidden = k !== tab; });
    document.querySelectorAll('#tabs a').forEach((x) => { if (x.dataset.tab === tab) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    $('pickbar').hidden = tab !== 'leads';
    closeDrawer(); window.scrollTo(0, 0);
  }
  // Copy a license number in one tap, for pasting into the state's search page.
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-lic]'); if (!t) return;
    const n = t.dataset.lic, done = (x) => { t.textContent = x; say(x === 'Copied' ? `License ${n} copied` : x); setTimeout(() => { t.textContent = 'Copy'; }, 1600); };
    const old = () => { const r = document.createRange(); r.selectNodeContents(t.previousElementSibling); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); done(document.execCommand('copy') ? 'Copied' : 'Press Ctrl+C'); };
    if (navigator.clipboard) navigator.clipboard.writeText(n).then(() => done('Copied'), old); else old();
  });
  window.addEventListener('hashchange', () => { if (location.hash !== '#board') showTab(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('drawer').hidden) closeDrawer(); else if (S.filters) { S.filters = false; render(); const b = document.querySelector('[data-filters]'); if (b) b.focus(); }
  });
  [narrow, mid].forEach((m) => m.addEventListener('change', () => render()));

  $('view-leads').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) { const c = e.target.closest('[data-id]'); if (c && !e.target.closest('label, input, a')) openDrawer(c.dataset.id); return; }
    const d = t.dataset;
    if (d.open) openDrawer(d.open);
    else if (d.aud) { S.aud = d.aud; S.col = GROUPS.find((g) => g.aud === d.aud).key; render(); }
    else if (d.order) { S.order = d.order; S.shown = {}; render(); }
    else if (d.colto) { S.col = d.colto; render(); }
    else if (d.more) { S.shown[d.more] = (S.shown[d.more] || STEP) + STEP; const y = window.scrollY; render(); window.scrollTo(0, y); }
    else if (d.list) openList(d.list);
    else if (d.best) pickBest(d.best, 'all' in d);
    else if (d.sort) core.setSort(d.sort);
    else if (d.fig) figClick(cfg.figures(passing, core.statusOf, 0, rows)[+d.fig][2]);
    else if (d.last) { const f = since(+d.last); core.setDates(core.F.dfrom === f ? '' : f, ''); }
    else if (d.clear) { if (d.clear === '@q') { S.q = ''; core.setQuery(''); } else if (d.clear === '@date') core.setDates('', ''); else clearGroup(d.clear); }
    else if ('board' in d) { S.mode = 'board'; render(); window.scrollTo(0, 0); }
    else if ('morerows' in d) { S.listShown += ROWS; render(); }
    else if ('reset' in d) doReset();
    else if ('filters' in d) { S.filters = !S.filters; render(); const b = document.querySelector(S.filters ? '#filters [data-fclose]' : '[data-filters]'); if (b) b.focus(); }
    else if ('fclose' in d) { S.filters = false; render(); const b = document.querySelector('[data-filters]'); if (b) b.focus(); }
    else if ('csv' in d) { core.exportLeads(rows); say('Leads downloaded'); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.pick) {
      if (t.checked) picks.add(t.dataset.pick); else picks.delete(t.dataset.pick);
      keep(); document.querySelectorAll(`[data-pick="${CSS.escape(t.dataset.pick)}"]`).forEach((x) => { x.checked = t.checked; }); renderPicks(); refreshBest();
    } else if (t.id === 'psize') { pickSize = Math.max(1, Math.min(999, parseInt(t.value, 10) || 40)); keep(); render(); }
    else if (t.id === 'lgroup') openList(t.value);
    else if (t.id === 'dfrom' || t.id === 'dto') core.setDates($('dfrom').value, $('dto').value);
    else if (t.dataset.f && t.dataset.f.includes('|')) { const [k, ...v] = t.dataset.f.split('|'); if (!t.checked && core.groups.find((g) => g.key === k).flag) clearGroup(k); else setOption(k, v.join('|'), t.checked); }
    else if (t.id === 'cp') { C.phone = t.checked; drawCompanies(); }
    else if (t.id === 'cs') { C.sort = t.value; drawCompanies(); }
  });
  // Ticking one card changes how many are left to pick, without redrawing the cards under the pointer.
  function refreshBest() {
    document.querySelectorAll('[data-best]:not([data-all])').forEach((b) => { const n = Math.min(pickSize, rows.filter((l) => l.f.group === b.dataset.best && ready(l)).length); b.disabled = !n; b.textContent = n ? b.textContent.replace(/[\d,.]+/, n0(n)) : 'All picked or worked'; });
  }
  let qt;
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { clearTimeout(qt); qt = setTimeout(() => { S.shown = {}; S.listShown = ROWS; S.q = t.value.trim(); core.setQuery(S.q); }, 160); }
    else if (t.id === 'cityfind') { S.cityFind = t.value; renderFilters(); }
    else if (t.id === 'cq') { C.q = t.value.trim(); drawCompanies(); }
  });
  $('pickbar').addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset; if ('mail' in d) downloadMail(); else if ('markall' in d) markAll(); else if ('unpick' in d) { picks.clear(); keep(); render(); } });
  ['view-companies', 'view-scoring'].forEach((v) => $(v).addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.open) openDrawer(t.dataset.open, t.dataset.who0); else if (t.dataset.jobs) { const k = t.dataset.jobs; if (!C.open.delete(k)) C.open.add(k); drawCompanies(); const b = document.querySelector(`[data-jobs="${CSS.escape(k)}"]`); if (b) b.focus({ preventScroll: true }); } else if (t.id === 'ccsv') exportCompanies(); }));

  stripSymbols(); renderMeta(); render(); showTab();
})();
