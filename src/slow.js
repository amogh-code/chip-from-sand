// The same gates with time slowed down: every gate takes exactly one step to answer.
import { RAM, IO } from './compile.js';
const RAM_DELAY = 10;

export class SlowSim {
  constructor(f, u8) {
    this.f = f; this.u8 = u8; this.dv = new DataView(u8.buffer);
    const { A, B, nNets, nGates, nIn } = f;
    this.v = new Uint8Array(nNets); this.v[1] = 1;
    this.start = new Int32Array(nNets + 1);
    for (let g = 0; g < nGates; g++) { this.start[A[g] + 1]++; if (B[g] !== A[g]) this.start[B[g] + 1]++; }
    for (let n = 0; n < nNets; n++) this.start[n + 1] += this.start[n];
    this.fan = new Int32Array(this.start[nNets]); const at = this.start.slice();
    for (let g = 0; g < nGates; g++) { this.fan[at[A[g]]++] = g; if (B[g] !== A[g]) this.fan[at[B[g]]++] = g; }
    this.stamp = new Int32Array(nGates).fill(-1); this.epoch = 0; this.nIn = nIn;
    this.force = new Map(); this.faults = new Map();
    this.changed = []; this.delay = 0; this.phase = 0; this.t = 0; this.ticks = 0; this.settling = false;
    const p = f.design.ports, m = (b) => b.map((n) => f.map[n]);
    this.p = { clk: f.map[p.clk], rst: f.map[p.rst], instr: m(p.instr), rdata: m(p.rdata), pc: m(p.pc), sum: m(p.sum), be: m(p.be), wdata: m(p.wdata), sys: f.map[p.sys] };
    this.io = 0; this.lastPc = this.lastSum = -1; this.d1 = this.d2 = -1;
  }
  read(nets) { let x = 0; for (let i = 0; i < nets.length; i++) x |= this.v[nets[i]] << i; return x >>> 0; }
  set(n, v) { if (this.force.has(n)) v = this.force.get(n); if (this.v[n] !== v) { this.v[n] = v; this.changed.push(n); } }
  // Copy a settled state from the fast machine, or back into it.
  from(m) { for (let n = 2; n < this.v.length; n++) this.v[n] = m.bit_(n); this.changed.length = 0; this.phase = 0; this.t = 0; this.faults = m.faults; this.lastPc = this.read(this.p.pc); this.lastSum = this.read(this.p.sum); this.d1 = this.d2 = -1; this.settling = false; }
  to(m) { m.words.fill(0); for (let n = 2; n < this.v.length; n++) if (this.v[n]) m.words[m.word[n]] |= 1 << m.bit[n]; m.stale(); }
  edge(high) {
    if (!high && this.phase) {                         // the memory chip writes as the clock falls
      const be = this.read(this.p.be), ad = this.read(this.p.sum) & (IO + RAM - 4), w = this.read(this.p.wdata);
      for (let i = 0; i < 4; i++) if (be >> i & 1) this.u8[ad + i] = w >>> (8 * i);
      if (be && ad >= IO) this.io = ad;
      this.d1 = RAM_DELAY; this.ticks++;
    }
    this.phase = high ? 1 : 0; this.t = 0; this.set(this.p.clk, high ? 1 : 0); this.settling = true;
  }
  forceNet(n, v) { if (v === null) this.force.delete(n); else { this.force.set(n, v); if (this.v[n] !== v) { this.v[n] = v; this.changed.push(n); } } this.settling = true; }
  release(n) { this.force.delete(n); if (n >= this.nIn) { const g = n - this.nIn; this.set(n, 1 ^ (this.v[this.f.A[g]] & this.v[this.f.B[g]])); } this.settling = true; }
  // One gate delay. Returns the number of nets that moved.
  step() {
    const { v, start, fan, stamp, nIn, f: { A, B } } = this, e = ++this.epoch, todo = this.changed, next = [], val = [];
    for (const n of todo) for (let k = start[n]; k < start[n + 1]; k++) {
      const g = fan[k]; if (stamp[g] === e) continue; stamp[g] = e;
      let y = 1 ^ (v[A[g]] & v[B[g]]);
      if (this.faults.size && this.faults.has(g)) y = this.faults.get(g);
      if (this.force.size && this.force.has(nIn + g)) y = this.force.get(nIn + g);
      if (y !== v[nIn + g]) { next.push(nIn + g); val.push(y); }
    }
    for (let i = 0; i < next.length; i++) v[next[i]] = val[i];
    this.changed = next; this.t++;
    const pc = this.read(this.p.pc), sum = this.read(this.p.sum);
    if (pc !== this.lastPc) { this.lastPc = pc; this.d1 = RAM_DELAY; }
    if (sum !== this.lastSum) { this.lastSum = sum; this.d2 = RAM_DELAY; }
    if (this.d1 >= 0 && this.d1-- === 0) { const w = this.dv.getUint32(pc & (RAM - 4), true); this.p.instr.forEach((n, i) => this.set(n, w >>> i & 1)); this.d2 = Math.max(this.d2, 0); }
    if (this.d2 >= 0 && this.d2-- === 0) { const w = this.dv.getUint32(sum & (IO + RAM - 4), true); this.p.rdata.forEach((n, i) => this.set(n, w >>> i & 1)); }
    this.settling = this.changed.length > 0 || this.d1 >= 0 || this.d2 >= 0;
    return next.length;
  }
  settle(max = 5000) { let n = 0; while (this.settling && n < max) { this.step(); n++; } return n; }
  tick() { this.edge(true); const a = this.settle(); this.edge(false); return [a, this.settle()]; }
}
