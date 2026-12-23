import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js'; import { floorplan } from '../src/floor.js'; import { readDrawing } from '../src/drawing.js'; import { BOX } from '../src/leaf.js';
import { ChipMap } from './map.js'; import { Ink, NM } from './ink.js'; import { BLOCKS, nameCell } from './names.js'; import { say } from './disasm.js'; import { openWorkshop } from './workshop.js'; import { fillKnow } from './know.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], clamp = (x, a, b) => Math.max(a, Math.min(b, x)), calm = matchMedia('(prefers-reduced-motion: reduce)');
const film = $('#film'), body = document.body, q = new URLSearchParams(location.search);
const fail = (t) => { $('#line').textContent = t; $$('#hello button, #bulb').forEach((e) => { e.hidden = true; }); };
let map, ink, f, D, plan, design = buildCPU();
const saved = () => { try { return JSON.parse(localStorage.getItem('chip-parts') || '{}'); } catch { return {}; } };
let parts = saved();

// ---------- the chip ----------
const PROGRAMS = { maze: ['Maze', 30], snake: ['Snake', 12], bricks: ['Bricks', 60], life: ['Life', 12], donut: ['Donut', 30], mandelbrot: ['Fractal', 60] };
const load = async (url, how) => { const r = await fetch(new URL(url, import.meta.url)); if (!r.ok) throw new Error(url); return how(r); };
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); let ready = false, waiting = false, snapBuf = null, slowNow = false, hz = 0, lastFrame = 0, playing = 'maze', broken = 0;
const send = (t, x = {}, tr) => worker.postMessage({ t, ...x }, tr);

const cam = { x: 0, y: 0, s: 1 }; let dpr = 1, W = 0, H = 0, flight = null, glide = null, dirty = true;
const wide = () => innerWidth > 820;
function room() { // the part of the window that the panel leaves free
  if (!body.classList.contains('live')) return { x: 0, y: 0, w: W, h: H };
  const r = $('#dock').getBoundingClientRect(); return wide() ? { x: 150, y: 62, w: W - 150 - $('#dock').offsetWidth - 40, h: H - 62 - 66 } : { x: 6, y: 96, w: W - 12, h: H - 96 - $('#dock').offsetHeight - 70 };
}
function fit(x0, y0, x1, y1, pad = 1.06, most = 60) { const v = room(), s = Math.min(v.w / ((x1 - x0) * pad), v.h / ((y1 - y0) * pad), most); return { s, x: (x0 + x1) / 2 - (v.x + v.w / 2 - W / 2) / s, y: (y0 + y1) / 2 - (v.y + v.h / 2 - H / 2) / s }; }
const whole = () => fit(0, 0, plan.W, plan.H, 1.04);
// Smooth zooming and panning after van Wijk and Nuij: the picture seems to move at one steady speed.
function fly(to, ms, done) {
  glide = null; const from = { ...cam }; if (calm.matches || ms === 0) { Object.assign(cam, to); dirty = true; done?.(); return; }
  const r = 1.3, w0 = W / from.s, w1 = W / to.s, dx = to.x - from.x, dy = to.y - from.y, d2 = dx * dx + dy * dy, d1 = Math.sqrt(d2); let path, S;
  if (d1 < 1e-4 * w0) { S = Math.abs(Math.log(w1 / w0)) / r || 0.01; const k = w1 < w0 ? -1 : 1; path = (u) => [from.x + u * dx, from.y + u * dy, w0 * Math.exp(k * r * u * S)]; }
  else { const b0 = (w1 * w1 - w0 * w0 + r ** 4 * d2) / (2 * w0 * r * r * d1), b1 = (w1 * w1 - w0 * w0 - r ** 4 * d2) / (2 * w1 * r * r * d1), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1); S = (r1 - r0) / r; path = (u) => { const s = u * S, c = Math.cosh(r0), p = (w0 / (r * r * d1)) * (c * Math.tanh(r * s + r0) - Math.sinh(r0)); return [from.x + p * dx, from.y + p * dy, (w0 * c) / Math.cosh(r * s + r0)]; }; }
  const t0 = performance.now(), time = ms || clamp(S * 520, 700, 2600);
  flight = (now) => { const t = clamp((now - t0) / time, 0, 1), e = t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2, [x, y, w] = path(e); cam.x = x; cam.y = y; cam.s = W / w; dirty = true; if (t >= 1) { flight = null; Object.assign(cam, to); done?.(); } };
}
function size() { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; for (const c of [film, $('#ink')]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } dirty = true; }

// ---------- first screen: one gate ----------
let hero = 0; const press = { a: 0, b: 0 };
function heroView() { const g = map.gateBox.subarray(hero * 4, hero * 4 + 4), w = wide() ? Math.min(W * 0.4, H * 0.56, 660) : W * 0.5, s = w / (g[2] - g[0]); return { s, x: (g[0] + g[2]) / 2, y: (g[1] + g[3]) / 2 - (H * (H < 700 ? 0.07 : 0.045)) / s }; }
function setHero() {
  const o = 1 - (press.a & press.b); map.force = new Map([[f.A[hero], press.a], [f.B[hero], press.b], [f.nIn + hero, o]]);
  $('#ka').setAttribute('aria-pressed', !!press.a); $('#kb').setAttribute('aria-pressed', !!press.b); $('#bulb').classList.toggle('on', !!o);
  if (!o && !body.classList.contains('ready')) { body.classList.add('ready'); $('#line').textContent = 'You just used a computer’s only part.'; } dirty = true;
}
function placeHero() { const g = map.gateBox.subarray(hero * 4, hero * 4 + 4), X = (x) => (x - cam.x) * cam.s + W / 2, Y = (y) => (y - cam.y) * cam.s + H / 2, h = g[3] - g[1], put = (e, x, y) => { e.style.left = x + 'px'; e.style.top = y + 'px'; }, gap = wide() ? 54 : 10; put($('#ka'), X(g[0]) - gap, Y(g[1] + h * 0.25) - 12); put($('#kb'), X(g[0]) - gap, Y(g[1] + h * 0.75) + 12); put($('#bulb'), X(g[2]) + gap * 1.2, Y(g[1] + h * 0.5)); }
const SAY = [[2, 'One gate.'], [40, 'A few make a part that adds one digit.'], [1200, 'Rows of parts add whole numbers.'], [15000, 'Blocks remember, choose, multiply.'], [1e9, 'A computer.']]; const LAST = 'A computer. In silicon, it fits on a grain of sand.';
function countInView() { const gb = map.gateBox, z = cam.s, x0 = cam.x - W / 2 / z, x1 = cam.x + W / 2 / z, y0 = cam.y - H / 2 / z, y1 = cam.y + H / 2 / z; let n = 0; for (let i = 0; i < f.nGates; i++) { const x = gb[i * 4], y = gb[i * 4 + 1]; if (x > x0 && x < x1 && y > y0 && y < y1) n++; } return Math.max(1, n); }
let counting = false, counted = 0;
function zoomOut() {
  body.classList.remove('hello'); map.force.clear(); send('on', { v: true }); counting = true; counted = 1; $('#count').classList.add('on');
  // Work out where the camera will rest once the panel has arrived.
  body.classList.add('live'); const to = whole(); body.classList.remove('live');
  fly(to, 8200, () => { counting = false; $('#count b').textContent = f.nGates.toLocaleString('en-US'); $('#count span').textContent = LAST; live(true); setTimeout(() => { $('#count').classList.remove('on'); dirty = true; }, 3600); });
}
function live(soft) { body.classList.remove('hello'); body.classList.add('live'); map.force.clear(); send('on', { v: true }); if (!soft) fly(whole(), 0); tab('play'); }

// ---------- panel ----------
let now = '';
function tab(name) {
  if (name === 'build') { openWorkshop({ parts, lib: () => f.lib, install, count: (t) => design.cells.filter((c) => c.type === t).length, gates: () => f.nGates, leave: show, reset: resetParts }); return; }
  if (name === 'know') { $('#know').show(); $('#know').scrollTop = 0; return; }
  const far = body.classList.contains('live') && !flight && cam.s < whole().s * 1.25;
  now = name; $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name)); $$('.tab').forEach((t) => { t.hidden = t.dataset.for !== name; }); body.classList.toggle('breaking', name === 'break'); dirty = true;
  if (far) fly(whole(), 500);
}
$('#nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); });
$('#home').onclick = () => { if (body.classList.contains('live')) fly(whole()); };
$('#lamp').onclick = () => { const n = !map.night; map.night = n ? 1 : 0; document.documentElement.classList.toggle('night', n); $('#lamp').setAttribute('aria-pressed', n); dirty = true; };
addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelector('dialog[open]')?.close(); if (body.classList.contains('hello') && ready && /^[ab]$/i.test(e.key)) { press[e.key.toLowerCase()] ^= 1; setHero(); } });
$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target.closest('.close')) d.close(); }));

const screen = $('#screen'), sg = screen.getContext('2d');
function showFrame({ w, h, px }) { if (screen.width !== w || screen.height !== h) { screen.width = w; screen.height = h; } sg.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); lastFrame = performance.now(); if (!$('#crash').hidden) $('#crash').hidden = true; }
function play(name) { playing = name; $$('#carts button').forEach((b) => b.classList.toggle('on', b.dataset.p === name)); send('start', { name }); lastFrame = performance.now(); $('#crash').hidden = true; const st = $('#steer'); st.textContent = { maze: 1, snake: 1, bricks: 1 }[name] ? (matchMedia('(pointer:coarse)').matches ? 'It plays itself. Drag here to take over.' : 'It plays itself. Arrow keys to take over.') : ''; st.classList.toggle('off', !st.textContent); clearTimeout(play.t); play.t = setTimeout(() => st.classList.add('off'), 7000); }
$('#again').onclick = () => { if (broken) { mend(); } play(playing); };

let keys = 0; const KEY = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8, ' ': 16, w: 1, s: 2, a: 4, d: 8 }; const setKeys = (v) => { if (v !== keys) { keys = v; send('keys', { v }); if (v) $('#steer').classList.add('off'); } };
const typing = () => document.querySelector('dialog[open]') || document.activeElement?.tagName === 'INPUT';
addEventListener('keydown', (e) => { if (typing() || e.metaKey || e.ctrlKey) return; const k = KEY[e.key]; if (k && body.classList.contains('live') && !(k === 16 && document.activeElement?.tagName === 'BUTTON')) { setKeys(keys | k); e.preventDefault(); } if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.5); if (e.key === '-') zoomAt(W / 2, H / 2, 1 / 1.5); if (e.key === '0') fly(whole()); });
addEventListener('keyup', (e) => { const k = KEY[e.key]; if (k) setKeys(keys & ~k); }); addEventListener('blur', () => setKeys(0));
let stick = null; screen.addEventListener('pointerdown', (e) => { stick = [e.clientX, e.clientY]; screen.setPointerCapture(e.pointerId); setKeys(16); }); screen.addEventListener('pointermove', (e) => { if (!stick) return; const x = e.clientX - stick[0], y = e.clientY - stick[1]; if (Math.hypot(x, y) < 12) return; setKeys((x < -10 ? 4 : x > 10 ? 8 : 0) | (y < -10 ? 1 : y > 10 ? 2 : 0)); }); for (const t of ['pointerup', 'pointercancel']) screen.addEventListener(t, () => { stick = null; setKeys(0); });

const speedOf = (t) => (t >= 995 ? 1e9 : 10 ** (-1.35 + (t / 1000) * 7.6)); let warned = 0;
function setPace(t) { $('#pace').value = t; const v = speedOf(t); send('pace', { v }); $('#ticker').classList.toggle('on', v < 40); if (v >= 40) $('#ticker span').textContent = ''; lastFrame = performance.now(); warned = 0; told = ''; }
$('#pace').addEventListener('input', (e) => setPace(+e.target.value)); $$('[data-pace]').forEach((b) => { b.onclick = () => setPace(+b.dataset.pace); });
const human = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : v >= 1000 ? `${Math.round(v / 1000).toLocaleString('en-US')} thousand` : Math.round(v).toString()); let told = '';
function tell() { const v = speedOf(+$('#pace').value); if (v < 40) return; const r = Math.min(v, hz || v), t = `${human(r)} steps a second`; if (t !== told) { told = t; $('#ticker b').textContent = t; $('#ticker span').textContent = `${f.nGates.toLocaleString('en-US')} gates worked out for each one`; } }

// ---------- break ----------
const faults = new Map();
function hurt(list, at) { for (const [g, v] of list) faults.set(g, v); broken = faults.size; ink.burnt = [...faults.keys()]; send('fault', { set: list }); dirty = true; if (at && navigator.vibrate) navigator.vibrate(30); }
function mend() { faults.clear(); broken = 0; ink.burnt = []; send('fault', { clear: true }); send('start', { name: playing }); dirty = true; }
$('#ray').onclick = () => { const g = Math.random() * f.nGates | 0; hurt([[g, Math.random() < 0.5 ? 0 : 1]]); const b = map.gateBox.subarray(g * 4, g * 4 + 4); fly(fit(b[0] - 60, b[1] - 40, b[2] + 60, b[3] + 40), 900, () => setTimeout(() => { if (now === 'break') fly(whole(), 1600); }, 1100)); };
$('#fix').onclick = mend;
function health(n, of, k) { $('#health i').style.transform = `scaleX(${n / of})`; $('#health span').textContent = k ? `${k} broken. ${n} of ${of} tests still pass.` : `All ${of} tests pass.`; }

// ---------- prove ----------
$('#run').onclick = () => { $('#run').disabled = true; $$('#tiles span').forEach((t) => { t.className = ''; }); $('#verdict').textContent = 'Running on these gates.'; send('test'); };
function tile({ name, pass }) { const t = $(`#tiles [data-t="${name}"]`); $$('#tiles .now').forEach((x) => x.classList.remove('now')); if (t) t.className = (pass ? 'ok' : 'no') + ' now'; }

// ---------- new parts from the workshop ----------
let askId = 0; const asks = new Map();
function install(lib, type) { return new Promise((res) => { const id = ++askId; asks.set(id, (r) => { if (r.ok) { parts = lib; try { localStorage.setItem('chip-parts', JSON.stringify(parts)); } catch { /* private window */ } faults.clear(); broken = 0; ink.burnt = []; rebuild(); send('start', { name: playing }); } res(r); }); send('lib', { lib, id }); }); }
function rebuild() { f = flatten(design, { ...CELLS, ...parts }); map.build(f, D); snapBuf = new ArrayBuffer(f.nNets); waiting = false; dirty = true; }
function resetParts() { return install({}, null); }
function show(type) { if (!type) return; live(true); const list = []; design.cells.forEach((c, i) => { if (c.type === type) list.push(map.cellSlot[i]); }); map.mark('parts', list); fly(whole(), 900); opt.quiet = true; const n = $('#count'); $('#count b').textContent = list.length.toLocaleString('en-US'); $('#count span').textContent = list.length === 1 ? 'copy of your part, running' : 'copies of your part, running'; n.classList.add('on'); setTimeout(() => { n.classList.remove('on'); map.mark('parts', []); opt.quiet = false; dirty = true; }, 4200); }

// ---------- moving around ----------
const pad = $('#ink'), touch = new Map(); let moved = 0, pinch = null, vel = [0, 0], lastMove = 0, held = false;
const world = (x, y) => [cam.x + (x - W / 2) / cam.s, cam.y + (y - H / 2) / cam.s];
function zoomAt(x, y, k) { const lo = whole().s * 0.6, s = clamp(cam.s * k, lo, 40000), [wx, wy] = world(x, y); cam.s = s; cam.x = wx - (x - W / 2) / s; cam.y = wy - (y - H / 2) / s; hold(); }
function hold() { cam.x = clamp(cam.x, -200, plan.W + 200 + (wide() ? 400 / cam.s : 0)); cam.y = clamp(cam.y, -200 - 200 / cam.s, plan.H + 200 + 200 / cam.s); dirty = true; }
pad.addEventListener('wheel', (e) => { e.preventDefault(); if (!body.classList.contains('live')) return; flight = glide = null; zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.012 : 0.0022))); }, { passive: false });
pad.addEventListener('pointerdown', (e) => { if (!body.classList.contains('live')) return; flight = glide = null; pad.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) { moved = 0; vel = [0, 0]; } if (touch.size === 2) { const [a, b] = [...touch.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; } pad.classList.add('hold'); });
pad.addEventListener('pointermove', (e) => {
  const p = touch.get(e.pointerId); if (!p) { hover(e.clientX, e.clientY); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 1) { moved += Math.hypot(dx, dy); if (moved < 5) return; cam.x -= dx / cam.s; cam.y -= dy / cam.s; const t = performance.now(), dt = Math.max(1, t - lastMove); vel = [vel[0] * 0.6 + (dx / dt) * 0.4, vel[1] * 0.6 + (dy / dt) * 0.4]; lastMove = t; hold(); $('#tag').hidden = true; }
  else { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); cam.x -= dx / 2 / cam.s; cam.y -= dy / 2 / cam.s; zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / (pinch || d)); pinch = d; }
});
const lift = (e) => { if (!touch.delete(e.pointerId)) return; pinch = null; if (!touch.size) { pad.classList.remove('hold'); if (moved < 6 && e.type === 'pointerup') tap(e.clientX, e.clientY, e.pointerType); else if (performance.now() - lastMove < 60 && !calm.matches) { let v = vel.map((x) => x * 16); glide = () => { v = v.map((x) => x * 0.93); cam.x -= v[0] / cam.s; cam.y -= v[1] / cam.s; hold(); if (Math.hypot(...v) < 0.2) glide = null; }; } } };
pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift); pad.addEventListener('pointerleave', () => { $('#tag').hidden = true; if (opt.hover) { opt.hover = ''; dirty = true; } });
function cellAt(x, y) { const [wx, wy] = world(x, y), m = 3 / cam.s; let best = -1; for (let i = 0; i < D.at.length; i++) { const [cx, cy] = D.at[i]; if (wx < cx - m || wy < cy - m) continue; const [w, h] = BOX[design.cells[i].type]; if (wx <= cx + w + m && wy <= cy + h + m) { best = i; break; } } return best; }
function gateAt(cell, x, y) { const [wx, wy] = world(x, y), g0 = f.first[cell], g1 = f.first[cell + 1]; let best = g1 - 1, d = 1e9; for (let g = g0; g < g1; g++) { const b = map.gateBox.subarray(g * 4, g * 4 + 4), e = Math.hypot((b[0] + b[2]) / 2 - wx, (b[1] + b[3]) / 2 - wy); if (e < d) { d = e; best = g; } } return cam.s * 6 < 14 ? g1 - 1 : best; }
const opt = { labels: 1, hover: '', focus: '' };
const labelAt = (x, y) => ink.hits.find((h) => x >= h[0] && x <= h[2] && y >= h[1] && y <= h[3]);
function tagAt(x, y, a, b) { const t = $('#tag'); t.innerHTML = '<b></b><span></span>'; t.firstChild.textContent = a; t.lastChild.textContent = b; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = clamp(x + 16, 8, W - w - 8) + 'px'; t.style.top = (y + 20 + h > H - 8 ? y - h - 14 : y + 20) + 'px'; }
function hover(x, y) {
  if (!body.classList.contains('live')) return; const l = labelAt(x, y); if (l) { if (opt.hover !== l[4].name) { opt.hover = l[4].name; dirty = true; } tagAt(x, y, ...BLOCKS[l[4].name]); pad.style.cursor = 'pointer'; return; } pad.style.cursor = '';
  if (opt.hover) { opt.hover = ''; dirty = true; } if (cam.s < 0.9 && now !== 'break') { $('#tag').hidden = true; return; } const c = cellAt(x, y); if (c < 0) $('#tag').hidden = true; else { const [a, b] = nameCell(design.cells[c]); tagAt(x, y, a, now === 'break' ? 'Tap to break it' : b); }
}
function tap(x, y, kind) {
  const l = labelAt(x, y); if (l && now !== 'break') { const b = l[4]; $('#tag').hidden = true; fly(fit(b.x0, b.y0, b.x1, b.y1, 1.05)); return; }
  const c = cellAt(x, y); if (c < 0) { $('#tag').hidden = true; return; }
  if (now === 'break') { const g = gateAt(c, x, y); if (faults.has(g)) return; hurt([[g, map.level[f.nIn + g] > 0.5 ? 0 : 1]], true); return; }
  const [cx, cy] = D.at[c], [w, h] = BOX[design.cells[c].type]; if (cam.s < 9) fly(fit(cx, cy, cx + w, cy + h, 1.9)); else if (cam.s < 60) { const g = gateAt(c, x, y), b = map.gateBox.subarray(g * 4, g * 4 + 4); fly(fit(b[0], b[1], b[2], b[3], 1.7, 200)); } if (kind === 'touch') { const [a, b] = nameCell(design.cells[c]); tagAt(W / 2 - 80, 120, a, b); setTimeout(() => { $('#tag').hidden = true; }, 2600); }
}
// The ruler: five depths, from the whole chip down to four transistors.
const DEPTH = [['Chip', 0], ['Block', 1], ['Part', 2], ['Gate', 3], ['Transistor', 4], ['Sand', 5]];
function depths() { const a = whole().s; return [a, a * 3.2, 12, 55, 130, 24000]; }
function ruler() { const r = $('#ruler'); DEPTH.forEach(([n, i]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.style.top = i * 20 + '%'; b.onclick = () => dive(i); r.append(b); }); r.append(document.createElement('i')); }
function dive(i) {
  if (!i) return fly(whole()); const s = depths()[i], v = room(), [wx, wy] = world(v.x + v.w / 2, v.y + v.h / 2); let best = null, d = 1e18;
  if (i === 1) { for (const b of plan.blocks) { const e = Math.hypot((b.x0 + b.x1) / 2 - wx, (b.y0 + b.y1) / 2 - wy); if (e < d) { d = e; best = b; } } return fly(fit(best.x0, best.y0, best.x1, best.y1)); }
  D.at.forEach(([x, y], c) => { const t = design.cells[c].type, e = Math.hypot(x + 12 - wx, y + 7 - wy) - (t === 'FA' ? 260 / Math.max(1, cam.s) : 0); if (e < d) { d = e; best = c; } }); const [cx, cy] = D.at[best], [w, h] = BOX[design.cells[best].type];
  if (i === 5) { let g = Math.max(f.first[best], f.first[best + 1] - 1), e1 = 1e9; for (let k = f.first[best]; k < f.first[best + 1]; k++) { const b = map.gateBox.subarray(k * 4, k * 4 + 4), e = Math.hypot((b[0] + b[2]) / 2 - wx, (b[1] + b[3]) / 2 - wy); if (e < e1) { e1 = e; g = k; } } const b = map.gateBox.subarray(g * 4, g * 4 + 4), k = (b[2] - b[0]) / 12, ts = 24000; fly({ s: ts, x: b[0] + 8.3 * k - (v.x + v.w / 2 - W / 2) / ts, y: b[1] + 5.95 * (b[3] - b[1]) / 8 - (v.y + v.h / 2 - H / 2) / ts }, 4200, () => note('Silicon atoms.', 'Sand is silicon and oxygen. A red atom is phosphorus: one in 500 lets current flow.')); return; }
  if (i === 2) return fly(fit(cx, cy, cx + w, cy + h, 1.5)); const [mx, my] = [cx + w / 2, cy + h / 2]; let g = f.first[best], e0 = 1e9; for (let k = g; k < f.first[best + 1]; k++) { const b = map.gateBox.subarray(k * 4, k * 4 + 4), e = Math.hypot((b[0] + b[2]) / 2 - (cam.s > 9 ? wx : mx), (b[1] + b[3]) / 2 - (cam.s > 9 ? wy : my)); if (e < e0) { e0 = e; g = k; } } const b = map.gateBox.subarray(g * 4, g * 4 + 4); fly(fit(b[0], b[1], b[2], b[3], i === 3 ? 2.6 : 1.2, 220));
}
let noteT = 0; function note(a, b) { const n = $('#note'); n.innerHTML = '<b></b><span></span>'; n.firstChild.textContent = a; n.lastChild.textContent = b; n.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => n.classList.remove('on'), 9000); }
function scale() { const e = $('#scale'), nm = 150 / cam.s * NM; let p = 10 ** Math.floor(Math.log10(nm)); p = nm / p >= 5 ? p * 5 : nm / p >= 2 ? p * 2 : p; e.style.width = p / NM * cam.s + 'px'; e.firstChild.textContent = p >= 1e6 ? `${p / 1e6} mm` : p >= 1000 ? `${p >= 1e5 ? p / 1e6 + ' mm' : p / 1000 + ' µm'}` : p >= 1 ? `${p} nm` : `${+p.toFixed(1)} nm`; }
function needle() { scale(); if (cam.s < 6000) $('#note').classList.remove('on'); const d = depths(), l = Math.log(cam.s); let t = 0; for (let i = 0; i < 5; i++) { const a = Math.log(d[i]), b = Math.log(d[i + 1]); if (l >= a) t = i + clamp((l - a) / (b - a), 0, 1); } $('#ruler i').style.top = t * 20 + '%'; const k = Math.round(t); $$('#ruler button').forEach((b, i) => b.classList.toggle('at', i === k)); }

// ---------- every frame ----------
let prev = 0, beat = 0;
function loop(t) {
  requestAnimationFrame(loop); if (!map || !f) return; const dt = Math.min(60, t - prev || 16); prev = t; flight?.(t); glide?.();
  if (ready && !waiting && snapBuf && snapBuf.byteLength && !document.hidden && body.classList.contains('hello') === false) { waiting = true; send('snap', { buf: snapBuf }, [snapBuf]); }
  if (slowNow) { map.cool(Math.pow(0.9, dt / 16)); dirty = true; }
  if (counting && ++beat % 3 === 0) { counted = Math.max(counted, countInView()); $('#count b').textContent = counted.toLocaleString('en-US'); $('#count span').textContent = SAY.find((x) => counted < x[0])[1]; }
  if (dirty) { dirty = false; map.dpr = dpr; Object.assign(map.cam, { x: cam.x, y: cam.y, s: cam.s * dpr }); opt.labels = body.classList.contains('live') && !opt.quiet && !$('#count').classList.contains('on') ? 1 : 0; map.draw(); ink.draw(f, plan, dpr, opt); needle(); if (body.classList.contains('hello')) placeHero(); }
  if (body.classList.contains('live') && t - lastFrame > 4000 && speedOf(+$('#pace').value) > 1e6 && broken && $('#crash').hidden && !$('#run').disabled) $('#crash').hidden = false;
}
const hear = {
  ready() {}, frame: showFrame,
  snap(e) { snapBuf = e.buf; waiting = false; if (e.buf.byteLength !== f.nNets) { snapBuf = new ArrayBuffer(f.nNets); return; } slowNow = e.slow; hz = hz ? hz * 0.9 + e.hz * 0.1 : e.hz; map.feed(new Uint8Array(e.buf), e.slow); dirty = true; if (told === '' || ++beat % 30 === 0) tell(); },
  step(e) { const [a, b] = say(e); $('#ticker b').textContent = a; $('#ticker span').textContent = b; },
  health(e) { health(e.n, e.of, e.broken); }, test: tile,
  tested(e) { $('#verdict').textContent = e.n === e.of ? `All ${e.of} pass.` : `${e.n} of ${e.of} pass.`; $('#run').disabled = false; lastFrame = performance.now(); },
  lib(e) { const r = asks.get(e.id); asks.delete(e.id); r?.(e); }, tone(e) { beep(e.v); },
};
worker.onmessage = (e) => hear[e.data.t]?.(e.data); worker.onerror = () => fail('This browser could not start the chip.');
let audio = null, sound = false; function beep(v) { if (!sound || !audio) return; const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = 'square'; o.frequency.value = v; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.1); }
$('#snd').onclick = () => { sound = !sound; audio ||= new AudioContext(); audio.resume(); $('#snd').setAttribute('aria-pressed', sound); };

async function begin() {
  size(); try { map = new ChipMap(film); } catch { fail('This needs WebGL 2. Try a newer browser.'); return; }
  ink = new Ink($('#ink'), map); plan = floorplan(design); addEventListener('resize', () => { if (!map.gateBox) { size(); return; } const rest = body.classList.contains('hello') ? null : cam.s / whole().s; size(); Object.assign(cam, rest === null ? heroView() : rest < 1.3 ? whole() : cam); dirty = true; });
  const gz = (r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [bin, prog, tests, thumbs] = await Promise.all([load('../data/chip.bin.gz', gz), load('../data/programs.json', (r) => r.json()), load('../data/tests.json', (r) => r.json()), load('../data/thumbs.json', (r) => r.json())]);
  D = readDrawing(new Uint16Array(bin)); try { rebuild(); } catch { parts = {}; rebuild(); }
  hero = f.first[design.cells.findIndex((c) => c.key === 'adder.add' && c.lane === 15)]; Object.assign(cam, heroView()); setHero(); $('#ka').onclick = () => { press.a ^= 1; setHero(); }; $('#kb').onclick = () => { press.b ^= 1; setHero(); }; $('#out').onclick = zoomOut;
  send('data', { programs: Object.fromEntries(Object.entries(prog).map(([k, image]) => [k, { image, fps: PROGRAMS[k][1] }])), tests }); if (Object.keys(parts).length) install(parts); 
  for (const [k, [name]] of Object.entries(PROGRAMS)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.p = k; b.setAttribute('data-touch', ''); const c = document.createElement('canvas'), th = thumbs[k]; c.width = th.w; c.height = th.h; const im = new ImageData(th.w, th.h), raw = atob(th.px); for (let i = 0; i < raw.length; i++) { const p = th.pal[raw.charCodeAt(i)]; im.data.set([p >> 16, p >> 8 & 255, p & 255, 255], i * 4); } c.getContext('2d').putImageData(im, 0, 0); b.append(c, name); b.onclick = () => { play(k); if (speedOf(+$('#pace').value) < 1e5) setPace(1000); }; $('#carts').append(b); }
  for (const k in tests) { const s = document.createElement('span'); s.dataset.t = k; s.textContent = k; $('#tiles').append(s); } $('#verdict').textContent = `${Object.keys(tests).length} official RISC-V tests.`; health(1, 1, 0); $('#health span').textContent = `All ${Object.keys(tests).length} tests pass.`;
  ruler(); fillKnow($('#more'), f); ready = true; play('maze'); requestAnimationFrame(loop); body.classList.add('loaded');
  if (/^#(play|break|prove|build|know)$/.test(location.hash)) { live(); tab(location.hash.slice(1)); }
}
if (q.has('debug')) window.chip = { get cam() { return cam; }, fly, fit, setPace, live, tab, dive, get f() { return f; }, get map() { return map; }, get plan() { return plan; }, hurt, install, design, play };
begin().catch((e) => { console.error(e); fail('Something did not load. Please try again.'); });
