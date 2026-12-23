// Runs the chip away from the page, so that drawing stays smooth.
import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js';
import { Machine } from '../src/compile.js'; import { SlowSim } from '../src/slow.js'; import { unpack, runOfficial } from '../src/official.js';

const FRAME = 0x10000, MODE = 0x10004 >> 2, TONE = 0x10008 >> 2, KEYS = 0x10010 >> 2, SEED = 0x10014 >> 2, PAL = 0x10400 >> 2, FB = 0x8000;
const design = buildCPU(), P = design.ports;
let lib = { ...CELLS }, f = flatten(design, lib), m = new Machine(f), slow = null, faults = new Map();
let programs = {}, tests = {}, name = '', fps = 60, rate = 1e9, on = false, keys = 0;
let due = 0, inFrame = 0, perFrame = 2000, busy = 0, busyTicks = 0, debt = 0, last = 0, testing = false;
let acc = new Uint8Array(f.nNets), seen = 0;
const SLOW = 40;                                    // below this many ticks a second, every gate delay is shown

function start(n) { name = n || name; m.load(unpack(programs[name].image)); fps = programs[name].fps; m.u32[SEED] = (Math.random() * 4294967295) >>> 0 | 1; m.u32[KEYS] = keys; m.reset(); inFrame = 0; due = 0; if (slow) { slow = new SlowSim(f, m.u8); slow.from(m); } }
function picture() {
  const md = m.u32[MODE], w = md & 255 || 64, h = md >> 8 & 255 || 48, out = new Uint32Array(w * h), pal = m.u32.subarray(PAL, PAL + 256);
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = pal[m.u8[FB + (y << 7) + x]]; out[k++] = 0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >> 16 & 255; }
  postMessage({ t: 'frame', w, h, px: out.buffer }, [out.buffer]);
}
function sample() { if (seen >= 8) return; const { word, bit, words } = m; for (let n = 2; n < acc.length; n++) acc[n] += words[word[n]] >>> bit[n] & 1; seen++; }
function device(io) {
  if (io === FRAME) { picture(); perFrame = perFrame * 0.7 + inFrame * 0.3; inFrame = 0; return true; }
  if (io >> 2 === TONE) { const v = m.u32[TONE]; if (rate > 1e5) postMessage({ t: 'tone', v }); }
  return false;
}
function fast(now) {
  if (now < due) return;
  if (rate < 3e6) { debt = Math.min(debt + rate * (now - last) / 1000, rate * 0.1 + 1); } else debt = 1e9;
  const t0 = performance.now();
  while (debt >= 1 && performance.now() - t0 < 11 && !m.halted) {
    const want = Math.max(1, Math.min(debt, 40000, 20 + Math.random() * perFrame / 3) | 0), a = performance.now(), k = m.run(want), io = m.io; busy += performance.now() - a; busyTicks += k; debt -= Math.max(1, k); inFrame += k; sample();
    if (io && device(io)) { const n = performance.now(); due = Math.max(n - 30, due) + 1000 / fps; if (due > n) break; }
  }
}
function news() {
  const instr = slow.read(slow.p.instr), rd = (b) => slow.read(b.map((n) => f.map[n]));
  postMessage({ t: 'step', instr, pc: slow.read(slow.p.pc), a: rd(P.rs1), b: rd(P.rs2), imm: rd(P.imm), wb: rd(P.wb), sum: rd(P.sum), take: rd([P.take]), n: slow.ticks });
}
let told = false;
function crawl(now) {
  debt = Math.min(debt + rate * 170 * (now - last) / 1000, 4000); const t0 = performance.now();
  while (debt >= 1 && performance.now() - t0 < 9) {
    if (slow.settling) { slow.step(); debt--; continue; }
    if (!slow.phase && !told) { news(); told = true; debt -= Math.min(rate * 150, 60); continue; }       // hold the finished answer for a moment
    if (slow.v[slow.p.sys] && !slow.phase) break;
    const to = !slow.phase; slow.edge(to); told = false; if (!to) { inFrame++; if (slow.io) { device(slow.io); slow.io = 0; } } debt--;
  }
}
const bell = new MessageChannel(); bell.port1.onmessage = loop; let armed = false;
function arm(ms) { if (armed) return; armed = true; if (ms > 0) setTimeout(() => bell.port2.postMessage(0), ms); else bell.port2.postMessage(0); }
function loop() {
  armed = false; const now = performance.now(); if (on && !testing) { if (slow) crawl(now); else fast(now); } last = now;
  if (on && !testing) arm(slow ? 6 : Math.min(8, Math.max(0, due - performance.now())));
}
function pace(v) {
  rate = v; if (v < SLOW && !slow) { slow = new SlowSim(f, m.u8); slow.from(m); told = false; debt = 0; }
  if (v >= SLOW && slow) { if (slow.phase) { slow.settle(); slow.edge(false); if (slow.io) { device(slow.io); slow.io = 0; } } slow.settle(); slow.to(m); slow = null; debt = 0; due = 0; }
}
const hush = (fn) => { const was = rate; pace(1e9); const u = m.u8.slice(0, 0x1fff0), w = m.words.slice(), t = m.ticks; fn(); m.u8.set(u); m.words.set(w); m.ticks = t; m.stale(); pace(was); };
const score = () => { let n = 0; for (const k in tests) if (runOfficial(m, unpack(tests[k])).pass) n++; return n; };

const act = {
  data(e) { programs = e.programs; tests = e.tests; },
  start(e) { start(e.name); },
  on(e) { on = e.v; last = performance.now(); arm(0); },
  pace(e) { pace(e.v); arm(0); },
  keys(e) { keys = e.v; m.u32[KEYS] = keys; },
  snap(e) {
    const out = new Uint8Array(e.buf);
    if (out.length === acc.length) { if (slow) { const v = slow.v; for (let n = 0; n < out.length; n++) out[n] = v[n] ? 255 : 0; } else { if (!seen) sample(); const k = 255 / seen; for (let n = 0; n < out.length; n++) out[n] = acc[n] * k; } out[1] = 255; }
    acc.fill(0); seen = 0; postMessage({ t: 'snap', buf: e.buf, slow: !!slow, hz: busy > 0 ? busyTicks / busy * 1000 : 0, halted: m.halted }, [e.buf]);
    if (busy > 400) { busy /= 2; busyTicks /= 2; }
  },
  fault(e) { const was = rate; pace(1e9); if (e.clear) faults.clear(); for (const [g, v] of e.set || []) faults.set(g, v); m.rebuild(faults); pace(was); let n = 0; hush(() => { n = score(); }); postMessage({ t: 'health', n, of: Object.keys(tests).length, broken: faults.size }); arm(0); },
  // New parts from the workshop: check them on a fresh chip first, and only then swap.
  lib(e) {
    const nl = { ...CELLS, ...e.lib }; let nf, nm, n = 0; const all = Object.keys(tests).length;
    try { nf = flatten(design, nl); nm = new Machine(nf); const old = m; m = nm; n = score(); m = old; } catch { n = 0; }
    if (n === all) { const was = rate; pace(1e9); lib = nl; f = nf; m = nm; faults.clear(); acc = new Uint8Array(f.nNets); seen = 0; start(); pace(was); }
    postMessage({ t: 'lib', ok: n === all, n, of: all, gates: nf ? nf.nGates : 0, id: e.id }); arm(0);
  },
  async test() {
    testing = true; const was = rate; pace(1e9); const u = m.u8.slice(0, 0x1fff0), w = m.words.slice(), t = m.ticks; let n = 0, ticks = 0;
    for (const k in tests) {
      m.load(unpack(tests[k])); m.reset(); while (!m.halted && m.ticks < 200000) { m.run(37); sample(); if (seen >= 8) await new Promise((r) => setTimeout(r, 12)); }
      const r = m.regs(), pass = m.halted && r[10] === 1; if (pass) n++; ticks += m.ticks; postMessage({ t: 'test', name: k, pass, ticks: m.ticks }); await new Promise((r2) => setTimeout(r2, 45));
    }
    m.u8.set(u); m.words.set(w); m.ticks = t; m.stale(); pace(was); testing = false; postMessage({ t: 'tested', n, of: Object.keys(tests).length, ticks }); last = performance.now(); arm(0);
  },
};
onmessage = (e) => act[e.data.t](e.data);
postMessage({ t: 'ready' });
