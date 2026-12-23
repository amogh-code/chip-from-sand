// Random programs, one instruction at a time, gates against the software model.
import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js'; import { Machine } from '../src/compile.js'; import { ISS } from '../src/iss.js';
export function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; }; }
export function randomInstr(r) {
  const rd = r() % 32, a = r() % 32, b = r() % 32, k = r() % 100, imm = r() & 0xfff, f3 = r() % 8;
  const R = (f7, f) => ((f7 << 25) | (b << 20) | (a << 15) | (f << 12) | (rd << 7) | 0x33) >>> 0;
  if (k < 25) return R(f3 === 0 || f3 === 5 ? (r() & 1) << 5 : 0, f3);
  if (k < 37) return R(1, r() % 4);
  if (k < 62) { const im = f3 === 1 ? imm & 31 : f3 === 5 ? (imm & 31) | ((r() & 1) << 10) : imm; return ((im << 20) | (a << 15) | (f3 << 12) | (rd << 7) | 0x13) >>> 0; }
  if (k < 68) return ((r() & 0xfffff000) | (rd << 7) | (r() & 1 ? 0x37 : 0x17)) >>> 0;
  // Memory: base x0, data area 0x8000 is not reachable with 12 bits, so use 0x400-0x7ff and keep the code above it.
  if (k < 80) { const f = [0, 1, 2, 4, 5][r() % 5], off = (0x400 + (r() & 0x3ff)) & (f === 2 ? ~3 : f & 1 ? ~1 : ~0); return ((off << 20) | (f << 12) | (rd << 7) | 0x03) >>> 0; }
  if (k < 88) { const f = r() % 3, off = (0x400 + (r() & 0x3ff)) & (f === 2 ? ~3 : f & 1 ? ~1 : ~0); return (((off >> 5) << 25) | (b << 20) | (f << 12) | ((off & 31) << 7) | 0x23) >>> 0; }
  const off = 4 * (1 + r() % 6);
  if (k < 97) { const f = [0, 1, 4, 5, 6, 7][r() % 6]; return ((((off >> 5) & 63) << 25) | (b << 20) | (a << 15) | (f << 12) | (((off >> 1) & 15) << 8) | 0x63) >>> 0; }
  return ((((off >> 1) & 0x3ff) << 21) | (rd << 7) | 0x6f) >>> 0;
}
export function randomTest(f, m, seed, count) {
  const r = rng(seed), img = new Uint8Array(0x10000), w = new Uint32Array(img.buffer);
  for (let i = 0; i < 1024; i++) w[i] = r();
  w[0] = 0x0010006f & 0 | 0x7fd0006f;                       // jump to 0x7fc
  for (let i = 0x7fc >> 2; i < w.length - 8; i++) w[i] = randomInstr(r);
  w[0] = 0; const J = 0x1000; w[0] = ((J & 0xff000) | 0x6f) >>> 0;
  m.load(img); m.reset(); const g = new ISS(Uint8Array.from(m.u8.subarray(0, 0x20000)));
  for (let i = 0; i < count; i++) {
    if ((g.pc >>> 0) > 0xff00) break;
    const pc = g.pc, ins = w[pc >> 2]; g.step(); m.run(1);
    const regs = m.regs();
    if (m.pc !== g.pc >>> 0 || regs.some((v, k) => v !== g.x[k] >>> 0)) { const k = regs.findIndex((v, q) => v !== g.x[q] >>> 0); throw new Error(`seed ${seed} step ${i} pc ${pc.toString(16)} instr ${ins.toString(16)}: pc ${m.pc.toString(16)}/${(g.pc >>> 0).toString(16)} x${k} ${regs[k]?.toString(16)}/${(g.x[k] >>> 0)?.toString(16)}`); }
  }
  for (let i = 0; i < 0x10000; i++) if (m.u8[i] !== g.m[i]) throw new Error(`seed ${seed} memory ${i.toString(16)}`);
}
if (process.argv[1].endsWith('random.mjs')) {
  const f = flatten(buildCPU(), CELLS), m = new Machine(f), n = +process.argv[2] || 60;
  for (let s = 1; s <= n; s++) randomTest(f, m, s, 13000);
  console.log('random programs ok:', n);
}
