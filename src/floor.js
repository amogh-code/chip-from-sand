// The floor plan: where every part of the chip sits. One grid step is one wire track.
import { BOX, pinY } from './leaf.js';
import { CELLS } from './cells.js';

export const W = 4220, H = 2420;
const ROW = 60, TOP = 250, RF = 90, RP = 40, DP = 1500, MX = 2700, MY = 330, MP = 40;
const row = (lane) => TOP + lane * ROW;

// Datapath columns, left to right: [upper parts, lower parts, extra room for crossing wires before the column]
const COLUMNS = [
  [['adder.operand'], ['counter.base'], 6], [['adder.invert'], ['counter.jump'], 4], [['adder.add'], ['counter.next'], 6],
  [['logic.xor'], ['counter.pick'], 6], [['logic.or'], ['counter.reset'], 4], [['logic.and'], ['counter.master'], 4], [['logic.differ'], ['counter.slave'], 4],
  [['shifter.flip'], ['memory.half'], 40], [['shifter.by1'], ['memory.byte', 'memory.ext'], 8], [['shifter.by2'], ['memory.storelo', 'memory.storehi'], 10],
  [['shifter.by4'], ['select.m2'], 10], [['shifter.by8'], ['select.m3'], 14], [['shifter.by16'], ['select.m0'], 22], [['shifter.flop'], ['select.m4'], 40],
  [['select.m1'], ['select.m5'], 6], [['writeback.load'], ['writeback.link'], 6], [['writeback.mul'], ['writeback.upper'], 6], [['writeback.result'], [], 6],
];

export const PADS = [
  ['pc', 'out', 'top', 1290], ['sum', 'out', 'top', 2160], ['wdata', 'out', 'bottom', 1000], ['rdata', 'in', 'bottom', 1870], ['be', 'out', 'bottom', 2740], ['sys', 'out', 'bottom', 2850],
  ['clk', 'in', 'bottom', 2890], ['rst', 'in', 'bottom', 2930], ['instr', 'in', 'right', 1490],
];
const PITCH = 26;
export const MISC = { x: 2710, y: 1800, w: 1130, h: 390 };

export function floorplan(design) {
  const at = new Array(design.cells.length), byKey = new Map();
  design.cells.forEach((c, i) => { if (!byKey.has(c.key)) byKey.set(c.key, []); byKey.get(c.key).push(i); });
  const put = (key, f) => { const l = byKey.get(key); if (!l) throw new Error(`no part ${key}`); for (const i of l) at[i] = f(design.cells[i].lane, design.cells[i]); };
  // Registers: 31 columns of 32 bits. In each column a latch and one step of both reading trees.
  for (let r = 1; r < 32; r++) {
    const x = RF + 30 + r * RP;
    put(`registers.r${r}`, (i) => [x, row(i) + 1]); put(`registers.a${r}`, (i) => [x, row(i) + 21]); put(`registers.b${r}`, (i) => [x, row(i) + 41]);
  }
  put('registers.write', (i) => [RF + 30, row(i) + 1]);
  put('registers.wordline', (r) => [RF + 30 + r * RP, TOP - 24]);
  for (let i = 0; i < 8; i++) put2('registers.decL', i, [RF + 60 + i * 70, TOP - 62]);
  for (let i = 0; i < 4; i++) { put2('registers.decH', i, [RF + 660 + i * 70, TOP - 62]); put2('registers.dech', i, [RF + 660 + i * 70, TOP - 88]); put2('registers.decp', i, [RF + 60 + i * 140, TOP - 88]); }
  for (let i = 0; i < 5; i++) put2('registers.addr', i, [RF + 340 + i * 60, TOP - 124]);
  put('registers.we', () => [RF + 660, TOP - 124]); put('registers.en', () => [RF + 730, TOP - 122]);
  function put2(key, lane, p) { for (const i of byKey.get(key)) if (design.cells[i].lane === lane) at[i] = p; }
  // Datapath
  let x = DP; const cols = {};
  for (const [up, down, gap] of COLUMNS) { x += gap; for (const k of up) { put(k, (i) => [x, row(i) + 4]); cols[k] = x; } for (const k of down) { put(k, (i) => [x, row(i) + 32]); cols[k] = x; } x += 40; }
  const dpEnd = x;
  // Multiplier: bit j of one number across, bit i of the other down.
  const mx = (j) => MX + 110 + j * MP, my = (i) => MY + i * MP;
  for (let i = 0; i < 32; i++) { put(`multiplier.pp${i}`, (j) => [mx(j), my(i)]); if (i) put(`multiplier.fa${i}`, (j) => [mx(j), my(i) + 13]); }
  put('multiplier.gatea', (j) => [mx(j), MY - 36]); put('multiplier.gateb', (i) => [MX + 60, my(i)]);
  put('multiplier.signa', (i) => [mx(32) + 6, my(i)]); put('multiplier.signb', (j) => [mx(j), my(32) + 4]);
  put('multiplier.final', (j) => [mx(j), my(32) + 30]); put('multiplier.half', (i) => [MX, my(i) + 14]);
  // Everything left over is control logic. It gets slots in the corner, and is shuffled until its wires are short.
  const loose = []; at.length = design.cells.length; for (let i = 0; i < at.length; i++) if (!at[i]) loose.push(i);
  const pads = [], edge = { top: 24, bottom: H - 24, right: W - 24 };
  for (const [name, dir, side, start] of PADS) {
    const nets = [].concat(design.ports[name]);
    nets.forEach((net, i) => { const p = start + i * PITCH, tip = 17; pads.push({ name, bit: i, net, dir, side, x: side === 'right' ? edge.right : p, y: side === 'right' ? p : edge[side], pin: side === 'top' ? [p, 24 + tip, 1] : side === 'bottom' ? [p, H - 24 - tip, 1] : [W - 24 - tip, p, 0] }); });
  }
  shuffle(design, at, loose, pads);
  const blocks = [
    ['registers', RF + 20, TOP - 134, RF + 30 + 32 * RP + 2, row(32) + 2], ['adder', cols['adder.operand'] - 3, TOP, cols['adder.add'] + 36, row(32)],
    ['logic', cols['logic.xor'] - 3, TOP, cols['logic.differ'] + 28, row(32)], ['shifter', cols['shifter.flip'] - 36, TOP, cols['shifter.flop'] + 36, row(32)],
    ['select', cols['select.m1'] - 3, TOP, cols['select.m5'] + 36, row(32)], ['writeback', cols['writeback.load'] - 3, TOP, dpEnd, row(32)],
    ['multiplier', MX - 8, MY - 44, mx(33) + 6, my(32) + 56], ['control', MISC.x - 8, MISC.y - 8, MISC.x + MISC.w + 8, MISC.y + MISC.h],
  ].map(([name, x0, y0, x1, y1]) => ({ name, x0, y0, x1, y1 }));
  return { at, pads, blocks, cols, W, H };
}

export function pinsOf(design, at) {
  const nets = new Map(), add = (n, p, src) => { if (n < 2) return; if (!nets.has(n)) nets.set(n, []); const l = nets.get(n); if (src) l.unshift(p); else l.push(p); };
  design.cells.forEach((c, i) => {
    const [x, y] = at[i], [w] = BOX[c.type];
    c.in.forEach((n, k) => add(n, [x - 1, y + pinY(c.type, 'in', k, CELLS), 0], false)); c.out.forEach((n, k) => add(n, [x + w + 1, y + pinY(c.type, 'out', k, CELLS), 0], true));
  });
  return nets;
}

function shuffle(design, at, loose, pads) {
  const sw = 54, sh = 26, C = Math.floor(MISC.w / sw), R = Math.floor(MISC.h / sh), slots = new Array(C * R).fill(-1);
  if (loose.length > slots.length) throw new Error(`control needs ${loose.length} slots, has ${slots.length}`);
  const pos = (s) => [MISC.x + (s % C) * sw + 8, MISC.y + (s / C | 0) * sh + 4], where = new Map();
  loose.forEach((c, i) => { const s = Math.floor(i * slots.length / loose.length); slots[s] = c; where.set(c, s); });
  const users = new Map(), fixed = new Map();
  design.cells.forEach((c, i) => [...c.in, ...c.out].forEach((n) => { if (n < 2) return; if (where.has(i)) { if (!users.has(n)) users.set(n, new Set()); users.get(n).add(i); } }));
  const grow = (n, x, y) => { if (!users.has(n)) return; const b = fixed.get(n); if (!b) fixed.set(n, [x, y, x, y]); else { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } };
  design.cells.forEach((c, i) => { if (!where.has(i)) [...c.in, ...c.out].forEach((n) => grow(n, ...at[i])); });
  pads.forEach((p) => grow(p.net, p.x, p.y));
  const netsOf = new Map(loose.map((i) => [i, [...new Set([...design.cells[i].in, ...design.cells[i].out])].filter((n) => n > 1)]));
  const len = (n) => { const b = fixed.get(n); let [a, c, d, e] = b || [1e9, 1e9, -1e9, -1e9]; for (const i of users.get(n)) { const [x, y] = pos(where.get(i)); a = Math.min(a, x); d = Math.max(d, x); c = Math.min(c, y); e = Math.max(e, y); } return d - a + e - c; };
  let seed = 7; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let T = 400; T > 2; T *= 0.996) for (let k = 0; k < 160; k++) {
    const c = loose[rnd() * loose.length | 0], s = where.get(c), t = rnd() * slots.length | 0, o = slots[t]; if (o === c) continue;
    const ns = new Set(netsOf.get(c)); if (o >= 0) netsOf.get(o).forEach((n) => ns.add(n));
    let before = 0, after = 0; for (const n of ns) before += len(n);
    const swap = () => { const a = slots[s], b = slots[t]; slots[s] = b; slots[t] = a; if (a >= 0) where.set(a, t); if (b >= 0) where.set(b, s); };
    const undo = () => { slots[s] = c; slots[t] = o; where.set(c, s); if (o >= 0) where.set(o, t); };
    swap(); for (const n of ns) after += len(n);
    if (after > before && rnd() > Math.exp((before - after) / T)) undo();
  }
  for (const c of loose) at[c] = pos(where.get(c));
}
