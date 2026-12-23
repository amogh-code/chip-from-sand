// The workshop: build each part from gates, watch it work, put it into the chip.
import { PUZZLES, toCell, settle, judge, fromGate } from '../src/puzzles.js'; import { CELLS } from '../src/cells.js'; import { leafLayout } from '../src/leaf.js';
const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
const boards = new Map(); let host, api, level = 0, bd, drag = null, chosen = null, live = [], result = null, steady = true, message = null, flick = 0;
const parts = () => api.parts, lib = () => { const l = { ...CELLS }; PUZZLES.forEach((p) => { if (parts()[p.type]) l[p.type] = parts()[p.type]; }); return l; };
const tall = () => innerWidth < 821, VW = () => (tall() ? 640 : 1000), VH = () => (tall() ? 620 : 620);
const size = (t) => [t === 'NAND' || t === 'HA' ? 104 : 118, Math.max(CELLS[t].in.length, CELLS[t].out.length) > 2 ? 104 : 76];

function fresh(p) {
  // Bricks start in columns, ordered by how far they are from the switches.
  const d = p.bricks.map(() => 1); for (let k = 0; k < 8; k++) p.wires.forEach(([a, b]) => { const i = parseInt(a), j = parseInt(b); if (i >= 0 && j >= 0 && k < 5 && !(p.type === 'LATCH' && i >= 2)) d[j] = Math.max(d[j], d[i] + 1); });
  if (p.at) return { bricks: p.bricks.map((t, i) => ({ id: i, t, x: VW() * (tall() ? 0.5 + (p.at[i][0] - 0.5) * 0.92 : p.at[i][0]), y: VH() * p.at[i][1] })), wires: [], sw: CELLS[p.type].in.map(() => 0), next: 100 };
  const cols = Math.max(...d), x0 = tall() ? 175 : 270, x1 = VW() - (tall() ? 175 : 270), seen = {}, per = {}; d.forEach((v) => { per[v] = (per[v] || 0) + 1; });
  return { bricks: p.bricks.map((t, i) => { const k = (seen[d[i]] = (seen[d[i]] || 0) + 1), n = per[d[i]], gap = Math.min(170, 430 / n); return { id: i, t, x: cols === 1 ? VW() / 2 : x0 + ((x1 - x0) * (d[i] - 1)) / (cols - 1), y: VH() / 2 - 10 + (k - (n + 1) / 2) * gap }; }), wires: [], sw: CELLS[p.type].in.map(() => 0), next: 100 };
}
const P = () => PUZZLES[level];
function pins() {
  const p = P(), c = CELLS[p.type], out = [], put = (id, x, y, src, name) => out.push({ id, x, y, src, name }), H = VH(), sp = (n, k) => H / 2 - 10 + (k - (n - 1) / 2) * Math.min(150, 420 / n);
  c.in.forEach((n, k) => put(`in:${n}`, tall() ? 96 : 116, sp(c.in.length, k), true, n)); c.out.forEach((n, k) => put(`out:${n}`, VW() - (tall() ? 96 : 116), sp(c.out.length, k), false, n));
  for (const b of bd.bricks) { const [w, h] = size(b.t), t = CELLS[b.t]; t.in.forEach((n, k) => put(`${b.id}:${n}`, b.x - w / 2 - 16, b.y + (k - (t.in.length - 1) / 2) * (h / (t.in.length + 0.35)), false, n)); t.out.forEach((n, k) => put(`${b.id}:${n}`, b.x + w / 2 + 16, b.y + (k - (t.out.length - 1) / 2) * (h / (t.out.length + 0.35)), true, n)); }
  return out;
}
const norm = () => { const ix = new Map(bd.bricks.map((b, i) => [String(b.id), i])), f = (p) => { const [a, n] = p.split(':'); return a === 'in' || a === 'out' ? p : `${ix.get(a)}:${n}`; }; return [bd.bricks.map((b) => b.t), bd.wires.map(([a, b]) => [f(a), f(b)]), f]; };
function work(fresh) {
  const [b, w, f] = norm(), l = lib(), full = toCell(P().type, b, w, l, true), r = settle(full.cell, bd.sw, fresh ? null : live.length === full.cell.g.length + full.cell.in.length ? live : null); live = r.s; steady = r.steady;
  const at = new Map(); pins().forEach((p) => { if (p.src) at.set(p.id, live[full.at(f(p.id))] || 0); }); bd.wires.forEach(([a, c]) => at.set(c, at.get(a))); bd.at = at;
  const cut = toCell(P().type, b, w, l); result = { ...judge(P().type, cut.cell, CELLS), open: cut.open, cell: cut.cell }; result.ok = result.ok && !cut.open.length && fromGate(cut.cell);
}
const bend = (a, b) => { const dx = b.x - a.x; if (dx > 30) { const m = a.x + dx * 0.5; return `M${a.x} ${a.y}L${m} ${a.y}L${m} ${b.y}L${b.x} ${b.y}`; } const my = (a.y + b.y) / 2 + (Math.abs(a.y - b.y) < 60 ? 70 : 0); return `M${a.x} ${a.y}L${a.x + 18} ${a.y}L${a.x + 18} ${my}L${b.x - 18} ${my}L${b.x - 18} ${b.y}L${b.x} ${b.y}`; };
function art() {
  const all = pins(), at = new Map(all.map((p) => [p.id, p])), hi = 'var(--ruby)', lo = 'var(--pale)', v = (id) => (bd.at.get(id) ? hi : lo); let s = '';
  bd.wires.forEach(([a, b], i) => { const p = at.get(a), q = at.get(b); if (!p || !q) return; const d = bend(p, q); s += `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="11"/><path d="${d}" fill="none" stroke="${v(a)}" stroke-width="8"${bd.new === b ? ' class="drawn" pathLength="1"' : ''}/>`; });
  if (drag?.pin) { const p = at.get(drag.pin); if (p) s += `<path d="${p.src ? bend(p, drag) : bend(drag, p)}" fill="none" stroke="var(--ink)" stroke-width="5" stroke-dasharray="12 7"/>`; }
  for (const b of bd.bricks) { const [w, h] = size(b.t), x = b.x - w / 2, y = b.y - h / 2, on = bd.at.get(`${b.id}:${CELLS[b.t].out[0]}`), body = b.t === 'NAND' ? `<path d="M${x} ${y}h${w - 16 - h / 2}a${h / 2} ${h / 2} 0 0 1 0 ${h}H${x}z"/><circle cx="${x + w - 7}" cy="${b.y}" r="8"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`; s += `<g data-b="${b.id}" fill="${on ? hi : lo}" stroke="var(--ink)" stroke-width="${chosen === b.id ? 5 : 2.5}" style="cursor:grab">${body}<text x="${b.x - (b.t === 'NAND' ? 10 : 0)}" y="${b.y + 8}" class="t" fill="${on ? '#fff' : 'var(--ink)'}">${b.t === 'NAND' ? 'NAND' : esc(PUZZLES.find((p) => p.type === b.t).name.replace('One plus one', '1 + 1'))}</text></g>`; if (chosen === b.id) s += `<g data-x="${b.id}" style="cursor:pointer"><circle cx="${x + w - 4}" cy="${y - 6}" r="17" fill="var(--ink)"/><path d="M${x + w - 11} ${y - 13}l14 14m0-14l-14 14" stroke="var(--paper)" stroke-width="3"/></g>`; }
  const c = CELLS[P().type];
  all.forEach((p) => { const [k] = p.id.split(':'); if (k === 'in') { const i = c.in.indexOf(p.name), on = bd.sw[i]; s += `<g data-s="${i}" style="cursor:pointer"><rect x="${p.x - 90}" y="${p.y - 33 + (on ? 4 : 0)}" width="66" height="66" fill="${on ? hi : 'var(--sheet)'}" stroke="var(--ink)" stroke-width="2.5"/>${on ? '' : `<rect x="${p.x - 90}" y="${p.y + 33}" width="66" height="6" fill="var(--ink)"/>`}<text x="${p.x - 57}" y="${p.y + 11 + (on ? 4 : 0)}" class="k" fill="${on ? '#fff' : 'var(--ink)'}">${p.name}</text></g><path d="M${p.x - 24} ${p.y}H${p.x}" stroke="var(--ink)" stroke-width="3"/>`; }
    if (k === 'out') { const on = bd.at.get(p.id), un = !steady; s += `<path d="M${p.x} ${p.y}h24" stroke="var(--ink)" stroke-width="3"/><circle cx="${p.x + 56}" cy="${p.y}" r="32" fill="${on === undefined ? 'none' : on ? hi : lo}" stroke="var(--ink)" stroke-width="2.5"${on === undefined ? ' stroke-dasharray="7 5"' : ''}${un ? ' class="buzz"' : ''}/><text x="${p.x + 56}" y="${p.y + 10}" class="k" fill="${on ? '#fff' : 'var(--ink)'}">${p.name === 'co' ? 'c' : p.name === 'qn' ? 'q̄' : p.name}</text>`; }
    const lit = drag?.pin && at.get(drag.pin) && at.get(drag.pin).src !== p.src, own = drag?.pin === p.id; s += `<circle data-p="${p.id}" cx="${p.x}" cy="${p.y}" r="${lit ? 14 : own ? 13 : 10}" fill="${lit || own ? 'var(--ink)' : v(p.id)}" stroke="var(--ink)" stroke-width="2.5"/><circle data-p="${p.id}" cx="${p.x}" cy="${p.y}" r="30" fill="transparent" style="cursor:crosshair"/>`; });
  $('#board').innerHTML = `<style>.t{font:20px RoutedWide,Routed;text-anchor:middle;stroke:none}.k{font:32px RoutedWide,Routed;text-anchor:middle;stroke:none}.drawn{stroke-dasharray:1;animation:dr .5s}@keyframes dr{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.buzz{animation:bz .12s infinite alternate}@keyframes bz{to{opacity:.3}}text{pointer-events:none}</style>` + s; bd.new = null;
}
function side() {
  const p = P(), c = CELLS[p.type], done = (t) => !!parts()[t], cell = (v) => `<i class="${v === null || v === undefined ? 'u' : v ? 'h' : ''}"></i>`;
  host.querySelector('.list').innerHTML = PUZZLES.map((q, i) => `<button type="button" data-l="${i}" class="${i === level ? 'on ' : ''}${done(q.type) ? 'done' : ''}" ${i && !done(PUZZLES[i - 1].type) && !done(q.type) ? 'disabled' : ''}>${q.name}</button>`).join('');
  host.querySelector('.head').innerHTML = `<h2>${p.name}</h2><p class="say">${p.say}</p>`;
  const now = p.type === 'LATCH' ? -1 : result.rows.findIndex((r) => r.in.every((v, i) => v === bd.sw[i]));
  host.querySelector('.truth').innerHTML = `<table><tr>${c.in.map((n) => `<th>${n}</th>`).join('')}<th class="mid" colspan="${c.out.length}">wanted</th><th class="mid" colspan="${c.out.length}">yours</th></tr>${result.rows.map((r, i) => `<tr class="${r.ok ? 'good' : ''}${i === now ? ' now' : ''}">${r.in.map((v) => `<td>${cell(v)}</td>`).join('')}${r.out.map((v, k) => `<td class="${k ? '' : 'mid'}">${cell(v)}</td>`).join('')}${r.got.map((v, k) => `<td class="${k ? '' : 'mid'}">${cell(v)}</td>`).join('')}</tr>`).join('')}</table>`;
  const bricks = p.only || ['NAND', ...PUZZLES.slice(0, level).map((q) => q.type).filter((t) => t !== 'MUX' || level > 4)].filter((t) => t !== p.type), foot = host.querySelector('.foot');
  if (message) { foot.innerHTML = `<b style="font:400 24px RoutedWide">${esc(message.text)}</b>${message.ok ? `<button type="button" class="go" data-a="see">See it running</button>${level < PUZZLES.length - 1 ? `<button type="button" class="plain" data-a="next">Next: ${PUZZLES[level + 1].name}</button>` : ''}` : '<button type="button" class="plain" data-a="ok">OK</button>'}`; return; }
  foot.innerHTML = `<div class="tray">${bricks.map((t) => `<button type="button" data-add="${t}">+ ${t === 'NAND' ? 'NAND' : PUZZLES.find((q) => q.type === t).name}</button>`).join('')}</div><button type="button" class="plain sp" data-a="hint">Show a wire</button><button type="button" class="go" data-a="put" ${result.ok ? '' : 'disabled'}>Put it in the chip</button>`;
}
function all(f) { work(f); art(); side(); }
function pick(i) { level = i; const t = P().type, key = t + tall(); if (!boards.has(key)) boards.set(key, fresh(P())); bd = boards.get(key); chosen = drag = message = null; $('#board').setAttribute('viewBox', `0 0 ${VW()} ${VH()}`); all(true); }
function join(a, b) { const at = new Map(pins().map((p) => [p.id, p])), p = at.get(a), q = at.get(b); if (!p || !q || p.src === q.src) return false; const [s, d] = p.src ? [a, b] : [b, a]; bd.wires = bd.wires.filter((w) => w[1] !== d); bd.wires.push([s, d]); return true; }
function hint() {
  const p = P(); p.bricks.forEach((t, i) => { if (!bd.bricks.some((b) => b.id === i)) bd.bricks.push({ ...fresh(p).bricks[i] }); }); const miss = p.wires.find(([a, b]) => !bd.wires.some((w) => w[0] === a && w[1] === b)); if (!miss) { bd.bricks = bd.bricks.filter((b) => b.id < 100); bd.wires = p.wires.map((w) => [...w]); } else { join(...miss); bd.new = miss[1]; } all(true);
}
async function put() {
  const t = P().type, cell = result.cell; if (cell.g.length > 24) { message = { text: 'Too big to fit. Try fewer gates.' }; side(); return; }
  try { leafLayout(t, { ...lib(), [t]: cell }); } catch { message = { text: 'Too tangled to fit. Try fewer gates.' }; side(); return; }
  host.querySelector('.foot').innerHTML = '<b style="font:400 24px RoutedWide">Testing the whole computer…</b>'; const r = await api.install({ ...parts(), [t]: cell }, t); if (r.ok) api.parts = { ...parts(), [t]: cell };
  const n = api.count(t); message = r.ok ? { ok: true, text: `It works. ${n === 1 ? '1 copy is' : `${n.toLocaleString('en-US')} copies are`} in your chip.` } : { text: `Only ${r.n} of ${r.of} tests pass with it. The old part stays.` }; side();
}
const spot = (e) => { const r = $('#board').getBoundingClientRect(), k = Math.min(r.width / VW(), r.height / VH()); return [(e.clientX - r.left - (r.width - VW() * k) / 2) / k, (e.clientY - r.top - (r.height - VH() * k) / 2) / k]; };
const near = (x, y, not) => { let best = null, d = 44; for (const p of pins()) { const e = Math.hypot(p.x - x, p.y - y); if (e < d && p.id !== not) { d = e; best = p; } } return best; };
export function openWorkshop(a) {
  api = a; host = $('#work');
  if (!host.firstChild) {
    host.innerHTML = '<button class="close" type="button" aria-label="Close" data-touch>×</button><div class="shell"><div class="head"></div><div class="list"></div><svg id="board" preserveAspectRatio="xMidYMid meet" role="application" aria-label="Drag from dot to dot to join them with a wire"></svg><div class="truth"></div><div class="foot"></div></div>';
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.l) return pick(+b.dataset.l);
      if (b.dataset.add) { const k = bd.bricks.length; bd.bricks.push({ id: bd.next++, t: b.dataset.add, x: VW() / 2 + (k % 3 - 1) * 46, y: VH() - 90 - (k % 4) * 26 }); return all(true); }
      const go = { hint, put, ok() { message = null; side(); }, next() { pick(level + 1); }, see() { host.close(); api.leave(P().type); } }[b.dataset.a]; go?.();
    });
    const bdEl = $('#board');
    bdEl.addEventListener('pointerdown', (e) => {
      if (message) { message = null; } const [x, y] = spot(e), t = e.target.closest('[data-p],[data-s],[data-b],[data-x]'); bdEl.setPointerCapture(e.pointerId);
      if (t?.dataset.x) { const id = +t.dataset.x; bd.bricks = bd.bricks.filter((b) => b.id !== id); bd.wires = bd.wires.filter((w) => !w.some((p) => p.startsWith(id + ':'))); chosen = null; return all(true); }
      const p = near(x, y); if (p && (!t || t.dataset.p || Math.hypot(p.x - x, p.y - y) < 26)) {
        if (drag?.pin && drag.idle) { const from = drag.pin; drag = null; if (from !== p.id && join(from, p.id)) return all(true); }
        const w = !p.src && bd.wires.find((q) => q[1] === p.id); if (w) { bd.wires = bd.wires.filter((q) => q !== w); drag = { pin: w[0], x, y, sx: x, sy: y, pulled: true }; work(true); } else drag = { pin: p.id, x, y, sx: x, sy: y }; chosen = null; return art();
      }
      drag = null; if (t?.dataset.s) { bd.sw[+t.dataset.s] ^= 1; return all(false); }
      if (t?.dataset.b) { const b = bd.bricks.find((q) => q.id === +t.dataset.b); drag = { brick: b, dx: b.x - x, dy: b.y - y, sx: x, sy: y }; return; } chosen = null; art();
    });
    bdEl.addEventListener('pointermove', (e) => { if (!drag || drag.idle || !e.buttons) return; const [x, y] = spot(e); if (drag.brick) { drag.brick.x = x + drag.dx; drag.brick.y = y + drag.dy; } else { const p = near(x, y, drag.pin), me = pins().find((q) => q.id === drag.pin); drag.x = p && p.src !== me.src ? p.x : x; drag.y = p && p.src !== me.src ? p.y : y; } art(); });
    const up = (e) => {
      if (!drag || drag.idle) return; const [x, y] = spot(e), still = Math.hypot(x - drag.sx, y - drag.sy) < 9;
      if (drag.brick) { const b = drag.brick; drag = null; if (still) chosen = chosen === b.id ? null : b.id; if (b.x < 0 || b.y < 0 || b.x > VW() || b.y > VH()) { bd.bricks = bd.bricks.filter((q) => q !== b); bd.wires = bd.wires.filter((w) => !w.some((p) => p.startsWith(b.id + ':'))); } return all(true); }
      if (still) { if (drag.pulled) { drag = null; return all(true); } drag.idle = true; return art(); }
      const from = drag.pin, p = near(x, y, from); drag = null; if (p) join(from, p.id); all(true);
    }; bdEl.addEventListener('pointerup', up); bdEl.addEventListener('pointercancel', () => { drag = null; all(true); });
    addEventListener('resize', () => { if (host.open) pick(level); });
  }
  const first = PUZZLES.findIndex((p) => !parts()[p.type]); pickWhenOpen(first < 0 ? 0 : first);
}
function pickWhenOpen(i) { host.show(); pick(i); }
