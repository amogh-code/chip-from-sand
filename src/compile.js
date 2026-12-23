// Turns the list of NAND gates into WebAssembly, so that every gate is worked out on every clock tick.
// Gates that repeat across the bits of a word are done together, up to 32 in one instruction pair.
import { GND, VDD } from './netlist.js';

export const RAM = 0x10000, IO = 0x10000, WORDS = 0x20000, MAIL = 0x1fff0, PAGES = 4;

const leb = (v, out) => { v >>>= 0; do { let b = v & 127; v >>>= 7; if (v) b |= 128; out.push(b); } while (v); };
const sleb = (v, out) => { v |= 0; for (;;) { const b = v & 127; v >>= 7; if ((v === 0 && !(b & 64)) || (v === -1 && b & 64)) { out.push(b); return; } out.push(b | 128); } };

class Code {
  constructor(params) { this.b = []; this.params = params; this.nl = params; }
  local() { return this.nl++; }
  op(...x) { this.b.push(...x); return this; }
  c(v) { this.b.push(0x41); sleb(v, this.b); return this; }
  get(l) { this.b.push(0x20); leb(l, this.b); return this; }
  set(l) { this.b.push(0x21); leb(l, this.b); return this; }
  tee(l) { this.b.push(0x22); leb(l, this.b); return this; }
  ld(a) { this.c(0).op(0x28, 2); leb(a, this.b); return this; }       // i32.load at a fixed address
  ldx(o) { this.op(0x28, 2); leb(o, this.b); return this; }           // address on the stack
  st(a) { this.op(0x36, 2); leb(a, this.b); return this; }            // address and value on the stack
  call(f) { this.b.push(0x10); leb(f, this.b); return this; }
  body() { const l = [1]; const n = this.nl - this.params; leb(n, l); l.push(0x7f); const h = n ? l : [0]; const len = []; leb(h.length + this.b.length + 1, len); return [...len, ...h, ...this.b, 0x0b]; }
}
const AND = 0x71, OR = 0x72, XOR = 0x73, SHL = 0x74, SHR = 0x76, SUB = 0x6b, ADD = 0x6a;

// Which word and bit holds each gate, and the order to work them out in.
export function plan(f) {
  const { nIn, nGates, A, B, first, design } = f, cells = design.cells;
  const word = new Int32Array(f.nNets).fill(-1), bit = new Uint8Array(f.nNets);
  const groups = [], byKey = new Map();
  design.inputs.forEach((inp) => {
    const g = { w: groups.length, input: inp.name, gates: [] };
    groups.push(g);
    inp.nets.forEach((n, i) => { word[n] = g.w; bit[n] = i; });
  });
  cells.forEach((c, ci) => {
    for (let g = first[ci], k = 0; g < first[ci + 1]; g++, k++) {
      const key = `${c.key}.${c.type}.${k}`;
      let grp = byKey.get(key);
      if (!grp) { grp = { w: groups.length, gates: [], block: c.block, core: c.block === 'multiplier' && /^(pp|fa|final|sign[ab])/.test(key.slice(11)), master: c.master, clock: c.block === 'clock', used: 0 }; groups.push(grp); byKey.set(key, grp); }
      if (grp.used >>> c.lane & 1) throw new Error(`lane used twice: ${key} ${c.lane}`);
      grp.used |= 1 << c.lane;
      grp.gates.push(g); word[nIn + g] = grp.w; bit[nIn + g] = c.lane;
    }
  });
  return { groups, word, bit };
}

function order(f, p, cutMasters) {
  // Strongly connected groups are carry chains or latches; Tarjan's algorithm finds them in evaluation order.
  const { A, B, nIn, design, cellOf, first } = f, { groups, word } = p;
  const port = design.ports, pcW = new Set(port.pc.map((n) => word[f.map[n]]).filter((w) => w >= 0)), sumW = new Set(port.sum.map((n) => word[f.map[n]]));
  const deps = groups.map((g) => {
    if (g.input === 'instr') return [...pcW];
    if (g.input === 'rdata') return [...sumW];
    const s = new Set();
    for (const x of g.gates) for (const n of [A[x], B[x]]) {
      if (word[n] < 0) continue;
      const c = design.cells[cellOf[x]];
      if (cutMasters && c.master && n === f.map[c.in[0]]) continue;   // a closed master latch ignores its input
      s.add(word[n]);
    }
    return [...s];
  });
  const idx = new Int32Array(groups.length).fill(-1), low = new Int32Array(groups.length), on = new Uint8Array(groups.length), st = [], out = [];
  let t = 0;
  const go = (v) => {
    idx[v] = low[v] = t++; st.push(v); on[v] = 1;
    for (const w of deps[v]) { if (idx[w] < 0) { go(w); low[v] = Math.min(low[v], low[w]); } else if (on[w]) low[v] = Math.min(low[v], idx[w]); }
    if (low[v] === idx[v]) { const scc = []; let w; do { w = st.pop(); on[w] = 0; scc.push(w); } while (w !== v); out.push({ g: scc.sort((a, b) => a - b), loop: scc.length > 1 || deps[v].includes(v) }); }
  };
  // The multiplier core is visited in one go so that it stays together and can be skipped while its inputs are still.
  groups.forEach((g) => { if (!g.core) return; for (const w of deps[g.w]) if (!groups[w].core && idx[w] < 0) go(w); });
  groups.forEach((g) => { if (g.core && idx[g.w] < 0) go(g.w); });
  groups.forEach((g) => { if (idx[g.w] < 0) go(g.w); });
  return { list: out, deps };
}

export function compile(f, faults = new Map()) {
  const p = plan(f), { groups, word, bit } = p, { A, B, nIn } = f, W = (w) => WORDS + 4 * w;
  const { list, deps } = order(f, p, true);
  const imports = 0;

  const emit = (code, list, withMem) => {
    let splat = new Map();
    const pushBit = (n) => {                                          // one net as 0 or 1
      if (n === GND) return code.c(0);
      if (n === VDD) return code.c(1);
      code.ld(W(word[n]));
      if (groups[word[n]].used !== 1 || groups[word[n]].input) { if (bit[n]) code.c(bit[n]).op(SHR); if (bit[n] !== 31) code.c(1).op(AND); }
      return code;
    };
    const gather = (g, src) => {                                      // operand word for a whole group
      const full = new Map(), count = new Map();
      for (const x of g.gates) { const n = src[x]; count.set(n, (count.get(n) || 0) + 1); }
      const terms = [];
      let ones = 0;
      for (const x of g.gates) {
        const n = src[x], l = bit[nIn + x];
        if (n === GND) continue;
        if (n === VDD) { ones |= 1 << l; continue; }
        const key = count.get(n) > 1 ? `s${n}` : `w${word[n]},${l - bit[n]}`;
        let t = full.get(key);
        if (!t) { t = { n, splat: count.get(n) > 1, sh: l - bit[n], m: 0 }; full.set(key, t); terms.push(t); }
        t.m |= 1 << l;
      }
      let any = false;
      for (const t of terms) {
        if (t.splat) {
          if (!splat.has(t.n)) { const L = code.local(); code.c(0); pushBit(t.n); code.op(SUB).set(L); splat.set(t.n, L); }
          code.get(splat.get(t.n));
        } else {
          code.ld(W(word[t.n]));
          if (t.sh > 0) code.c(t.sh).op(SHL); else if (t.sh < 0) code.c(-t.sh).op(SHR);
        }
        if (terms.length > 1 || ones || (g.used | 0) !== (t.m | 0)) code.c(t.m).op(AND);
        if (any) code.op(OR);
        any = true;
      }
      if (ones) { code.c(ones); if (any) code.op(OR); any = true; }
      if (!any) code.c(0);
    };
    const faultMask = (g) => {
      let and = -1, or = 0;
      for (const x of g.gates) if (faults.has(x)) { if (faults.get(x)) or |= 1 << bit[nIn + x]; else and &= ~(1 << bit[nIn + x]); }
      if (and !== -1) code.c(and).op(AND);
      if (or) code.c(or).op(OR);
    };
    const whole = (g) => { code.c(0); gather(g, A); gather(g, B); code.op(AND).c(g.used).op(XOR).c(g.used).op(AND); faultMask(g); code.st(W(g.w)); };
    const single = (g) => { code.c(0); pushBit(A[g.gates[0]]); if (A[g.gates[0]] !== B[g.gates[0]]) { pushBit(B[g.gates[0]]); code.op(AND); } code.c(1).op(XOR); if (g.used !== 1) code.c(Math.log2(g.used >>> 0)).op(SHL); faultMask(g); code.st(W(g.w)); };
    const evalGroup = (g) => { if (g.gates.length === 1) single(g); else {
      const same = g.gates.every((x) => A[x] === B[x]);
      if (same) { code.c(0); gather(g, A); code.c(g.used).op(XOR); if ((g.used | 0) !== -1) code.c(g.used).op(AND); faultMask(g); code.st(W(g.w)); }
      else { code.c(0); gather(g, A); gather(g, B); code.op(AND).c(g.used).op(XOR); if ((g.used | 0) !== -1) code.c(g.used).op(AND); faultMask(g); code.st(W(g.w)); }
    } };

    let inCore = false;
    const core = list.filter((s) => groups[s.g[0]].core);
    const firstCore = core[0], lastCore = core[core.length - 1];
    let shadow = W(groups.length);
    for (const s of list) {
      const g0 = groups[s.g[0]];
      if (s === firstCore) {
        const ext = new Set();
        core.forEach((c) => c.g.forEach((w) => deps[w].forEach((x) => { if (!groups[x].core) ext.add(x); })));
        code.c(0);
        [...ext].forEach((x, i) => { code.ld(W(x)).ld(shadow + 4 * i).op(XOR, OR); });
        code.op(0x04, 0x40);
        [...ext].forEach((x, i) => { code.c(0).ld(W(x)).st(shadow + 4 * i); });
        inCore = splat; splat = new Map(splat);
      }
      if (inCore && !g0.core) throw new Error('the multiplier core was split');
      if (g0.input) {
        if (withMem && g0.input === 'instr') code.c(0).ld(W(word[f.map[f.design.ports.pc[2]]])).c(RAM - 4).op(AND).ldx(0).st(W(g0.w));
        if (withMem && g0.input === 'rdata') code.c(0).ld(W(word[f.map[f.design.ports.sum[0]]])).c(IO + RAM - 4).op(AND).ldx(0).st(W(g0.w));
      } else if (!s.loop) evalGroup(g0);
      else serial(s);
      if (s === lastCore) { code.op(0x0b); splat = inCore; inCore = false; }
    }

    function serial(s) {
      const inS = new Set(s.g), gates = s.g.flatMap((w) => groups[w].gates), state = new Map(), seq = [];
      let cyclic = false;
      const visit = (x) => {
        if (state.get(x) === 2) return; if (state.get(x) === 1) { cyclic = true; return; }
        state.set(x, 1);
        for (const n of [A[x], B[x]]) if (n >= nIn && inS.has(word[n])) visit(n - nIn);
        state.set(x, 2); seq.push(x);
      };
      gates.forEach(visit);
      if (cyclic) { for (let i = 0; i < (s.g.length > 4 ? 4 : 2); i++) for (const w of s.g) { splat = new Map([...splat].filter(([n]) => !inS.has(word[n]))); evalGroup(groups[w]); } return; }
      // A carry chain: one bit after another.
      const acc = new Map(), val = new Map();
      for (const w of s.g) { const L = code.local(); acc.set(w, L); code.c(0).set(L); }
      const pushLocal = (n) => {
        if (n >= nIn && val.has(n - nIn)) code.get(val.get(n - nIn));
        else if (n >= nIn && inS.has(word[n])) code.get(acc.get(word[n])).c(bit[n]).op(SHR).c(1).op(AND);
        else pushBit(n);
      };
      const pool = s.g.map(() => code.local());
      seq.forEach((x) => {
        const w = word[nIn + x], l = bit[nIn + x];
        pushLocal(A[x]); if (A[x] !== B[x]) { pushLocal(B[x]); code.op(AND); } code.c(1).op(XOR);
        if (faults.has(x)) code.op(0x1a).c(faults.get(x));
        const L = pool[s.g.indexOf(w)];
        for (const [k, v] of val) if (v === L) val.delete(k);
        code.set(L); val.set(x, L);
        code.get(acc.get(w)).get(L); if (l) code.c(l).op(SHL); code.op(OR).set(acc.get(w));
      });
      for (const w of s.g) code.c(0).get(acc.get(w)).st(W(w));
    }
  };

  // Clock high: only the master latches move. Clock low: everything else follows.
  const high = new Code(0), low = new Code(0), run = new Code(1);
  const clkW = W(word[f.map[f.design.ports.clk]]);
  const masters = order(f, p, false).list;
  high.c(0).c(1).st(clkW);
  const cl = list.filter((s) => groups[s.g[0]].clock), ms = list.filter((s) => groups[s.g[0]].master);
  emit(high, [...cl, ...ms], false);
  low.c(0).c(0).st(clkW);
  emit(low, list, true);

  const P = (n) => W(word[f.map[n]]), ports = f.design.ports, i = run.local(), be = run.local(), ad = run.local(), mk = run.local();
  run.op(0x03, 0x40).call(0);
  run.ld(P(ports.be[0])).tee(be).op(0x04, 0x40);
  run.ld(P(ports.sum[0])).c(IO + RAM - 4).op(AND).set(ad);
  run.get(be).c(0x00204081).op(0x6c).c(0x01010101).op(AND).c(255).op(0x6c).set(mk);
  run.get(ad).get(ad).ldx(0).get(mk).c(-1).op(XOR, AND).ld(W(groups.length + 40)).get(mk).op(AND, OR).st(0);
  run.get(ad).c(IO).op(0x4f, 0x04, 0x40).c(0).get(ad).st(MAIL).c(0).c(1).st(MAIL + 4).op(0x0b);
  run.op(0x0b).call(1);
  run.get(i).c(1).op(ADD).tee(i).get(0).op(0x49).ld(MAIL + 4).op(0x45, AND).ld(P(ports.sys)).op(0x45, AND).op(0x0d, 0, 0x0b).get(i);
  // The word to store comes from several parts, so it is gathered into one place at the end of each tick.
  const gatherStore = (code) => {
    const t = new Map();
    ports.wdata.forEach((n, l) => { const g = f.map[n], k = `${word[g]},${l - bit[g]}`; const e = t.get(k) || { w: word[g], sh: l - bit[g], m: 0 }; e.m |= 1 << l; t.set(k, e); });
    code.c(0); let any = false;
    for (const e of t.values()) { code.ld(W(e.w)); if (e.sh > 0) code.c(e.sh).op(SHL); else if (e.sh < 0) code.c(-e.sh).op(SHR); code.c(e.m).op(AND); if (any) code.op(OR); any = true; }
    code.st(W(groups.length + 40));
  };
  gatherStore(low);

  const bytes = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0];
  const sec = (id, b) => { bytes.push(id); leb(b.length, bytes); for (const x of b) bytes.push(x); };
  sec(1, [2, 0x60, 0, 0, 0x60, 1, 0x7f, 1, 0x7f]);
  sec(2, [1, 1, 0x65, 1, 0x6d, 2, 0, PAGES]);
  sec(3, [3, 0, 0, 1]);
  sec(7, [3, 4, ...'high'.split('').map((c) => c.charCodeAt(0)), 0, 0, 3, ...'low'.split('').map((c) => c.charCodeAt(0)), 0, 1, 3, ...'run'.split('').map((c) => c.charCodeAt(0)), 0, 2]);
  const bodies = [high, low, run].map((c) => c.body()), all = [3];
  bodies.forEach((b) => { for (const x of b) all.push(x); });
  sec(10, all);
  return { bytes: new Uint8Array(bytes), plan: p, nWords: groups.length };
}

// The machine: chip plus 64 KB of memory plus a few device addresses.
export class Machine {
  constructor(f, faults) {
    this.f = f; this.memory = new WebAssembly.Memory({ initial: PAGES });
    this.u8 = new Uint8Array(this.memory.buffer); this.u32 = new Uint32Array(this.memory.buffer);
    this.rebuild(faults);
    this.ticks = 0;
  }
  rebuild(faults = new Map()) {
    const c = compile(this.f, faults);
    Object.assign(this, { word: c.plan.word, bit: c.plan.bit, groups: c.plan.groups, nWords: c.nWords, size: c.bytes.length, faults });
    this.x = new WebAssembly.Instance(new WebAssembly.Module(c.bytes), { e: { m: this.memory } }).exports;
    this.words = this.u32.subarray(WORDS >> 2, (WORDS >> 2) + c.nWords);
    this.stale();
  }
  // Forget what the multiplier last saw, so that it is worked out afresh.
  stale() { const e = (WORDS >> 2) + this.nWords; this.u32.fill(0xdeadbeef, e, e + 40); }
  bit_(net) { return net === GND ? 0 : net === VDD ? 1 : (this.words[this.word[net]] >>> this.bit[net]) & 1; }
  get(net) { return this.bit_(this.f.map[net]); }
  read(bus) { let v = 0; bus.forEach((n, i) => { v |= this.get(n) << i; }); return v >>> 0; }
  setInput(net, v) { const n = this.f.map[net], w = this.word[n], b = this.bit[n]; this.words[w] = (this.words[w] & ~(1 << b)) | (v << b); }
  load(image) { this.u8.fill(0, 0, IO + RAM - 64); this.u8.set(image); }
  reset(clearRegs = true) {
    this.stale();
    if (clearRegs) {
      this.words.fill(0);
      const { design, first, nIn, lib } = this.f;
      design.cells.forEach((c, i) => { if (c.type === 'LATCH') { const n = nIn + first[i] + lib.LATCH.o[1] - 2; this.words[this.word[n]] |= 1 << this.bit[n]; } });
    }
    this.setInput(this.f.design.ports.rst, 1); this.x.low(); this.x.high(); this.x.low();
    this.setInput(this.f.design.ports.rst, 0); this.x.low(); this.ticks = 0; this.u32[(MAIL >> 2) + 1] = 0;
  }
  // Runs up to n ticks. Stops early when the program talks to a device or halts.
  run(n) { this.u32[(MAIL >> 2) + 1] = 0; const k = this.x.run(n); this.ticks += k; return k; }
  get io() { return this.u32[(MAIL >> 2) + 1] ? this.u32[MAIL >> 2] : 0; }
  get halted() { return this.get(this.f.design.ports.sys) === 1; }
  get pc() { return this.read(this.f.design.ports.pc); }
  regs() { return this.f.design.ports.regs.map((r) => this.read(r)); }
}
