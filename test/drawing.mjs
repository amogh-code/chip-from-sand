// Is the picture the circuit? Forget every label, follow the drawn metal, and compare what it joins with the netlist.
import fs from 'node:fs'; import zlib from 'node:zlib'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { buildCPU } from '../src/cpu.js'; import { readDrawing } from '../src/drawing.js'; import { floorplan, pinsOf } from '../src/floor.js'; import { BOX, leafLayout } from '../src/leaf.js'; import { CELLS } from '../src/cells.js';

class Join { constructor(n) { this.p = new Int32Array(n); for (let i = 0; i < n; i++) this.p[i] = i; } find(i) { const { p } = this; while (p[i] !== i) i = p[i] = p[p[i]]; return i; } join(a, b) { this.p[this.find(a)] = this.find(b); } }
export const loadDrawing = () => { const b = zlib.gunzipSync(fs.readFileSync(new URL('../data/chip.bin.gz', import.meta.url))); return readDrawing(new Uint16Array(b.buffer, b.byteOffset, b.length / 2)); };

export function checkChip(D = loadDrawing()) {
  const d = buildCPU(), f = floorplan(d), { W, H } = D, inside = new Uint8Array(W * H); assert.deepEqual(D.at, f.at, 'drawing is out of date, run tools/layout.mjs');
  D.at.forEach(([x, y], i) => { const [w, h] = BOX[d.cells[i].type]; for (let v = y; v <= y + h; v++) for (let u = x; u <= x + w; u++) { assert.equal(inside[v * W + u], 0, 'two parts overlap'); inside[v * W + u] = 1; } });
  const J = new Join(W * H * 2), metal = new Uint8Array(W * H * 2); let steps = 0;
  const lay = (k) => { assert.equal(inside[k >> 1], 0, 'a wire crosses a part'); metal[k] = 1; };
  for (const t of D.nets) {
    for (const [a, y, b] of t.h) for (let x = a; x <= b; x++) { const k = (y * W + x) * 2; lay(k); if (x > a) { J.join(k, k - 2); steps++; } }
    for (const [x, a, b] of t.v) for (let y = a; y <= b; y++) { const k = (y * W + x) * 2 + 1; lay(k); if (y > a) { J.join(k, k - 2 * W); steps++; } }
    for (const [x, y] of t.via) { const k = (y * W + x) * 2; metal[k] = metal[k + 1] = 1; J.join(k, k + 1); }
  }
  const pins = pinsOf(d, D.at); for (const p of f.pads) if (p.net > 1) { if (!pins.has(p.net)) pins.set(p.net, []); pins.get(p.net).push(p.pin); }
  const owner = new Map(); let ends = 0, open = 0, short = 0;
  for (const [net, l] of pins) {
    if (l.length < 2) continue; const roots = new Set(l.map(([x, y, q]) => { ends++; return J.find((y * W + x) * 2 + (q || 0)); })); if (roots.size > 1) open++;
    for (const r of roots) { if (owner.has(r) && owner.get(r) !== net) short++; owner.set(r, net); }
  }
  return { nets: owner.size, ends, steps, open, short };
}
// The same inside each small part: every gate input must reach the output it is meant to, and nothing else.
export function checkLeaf(type, lib = CELLS) {
  const L = leafLayout(type, lib), t = lib[type], nI = t.in.length, q = (v) => Math.round(v * 1e4), ids = new Map(), id = (x, y, l) => { const k = `${q(x)},${q(y)},${l}`; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); };
  const J = new Join(400000), H = [], V = [];
  for (const [x0, y0, x1, y1] of L.seg) (q(y0) === q(y1) ? H : V).push([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]);
  const e = 1e-4, touch = (a, b) => a[0] <= b[2] + e && b[0] <= a[2] + e && a[1] <= b[3] + e && b[1] <= a[3] + e, all = [...H.map((s) => [...s, 0]), ...V.map((s) => [...s, 1])];
  all.forEach((a, i) => { for (let j = 0; j < i; j++) if (all[j][4] === a[4] && touch(a, all[j])) J.join(i, j); });
  const on = (x, y, l) => all.findIndex((s) => (l < 0 || s[4] === l) && touch(s, [x, y, x, y]));
  for (const [x, y] of L.via) { const a = on(x, y, 0), b = on(x, y, 1); assert(a >= 0 && b >= 0, `${type}: a via joins nothing`); J.join(a, b); }
  // The short hand-drawn steps at the edge of the box change layer without a via.
  L.corner.forEach(([x, y]) => { const a = on(x, y, 0), b = on(x, y, 1); if (a >= 0 && b >= 0) J.join(a, b); });
  const pin = (x, y) => { const k = on(x, y, 0); assert(k >= 0, `${type}: nothing reaches ${x},${y}`); return J.find(k); }, w = 12 * L.kx, root = [];
  const PY = (side, k) => L.pins[side][k];
  t.in.forEach((_, k) => { root[k] = pin(-1, PY('in', k)); }); L.gates.forEach(([x, y], i) => { root[nI + i] = pin(x + w, y + 4 * L.ky); });
  const usedNets = new Set([...t.g.flat(), ...t.o]); assert.equal(new Set([...usedNets].map((n) => root[n])).size, usedNets.size, `${type}: two wires touch`);
  t.g.forEach(([a, b], i) => { const [x, y] = L.gates[i]; assert.equal(pin(x, y + 2 * L.ky), root[a], `${type}: gate ${i} input a`); assert.equal(pin(x, y + 6 * L.ky), root[b], `${type}: gate ${i} input b`); });
  t.o.forEach((o, k) => assert.equal(pin(L.w + 1, PY('out', k)), root[o], `${type}: output ${k}`));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const t of Object.keys(CELLS)) checkLeaf(t); console.log('inside every part: the drawing matches');
  const r = checkChip(); console.log(r); assert.equal(r.open, 0); assert.equal(r.short, 0);
}
