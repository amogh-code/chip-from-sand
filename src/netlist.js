// A design is a list of cells joined by nets. flatten() turns it into plain NAND gates.
export const GND = 0, VDD = 1;

export class Design {
  constructor() {
    this.nNets = 2;
    this.inputs = [];       // { name, nets }
    this.cells = [];        // { type, in, out, block, key, lane }
    this.ports = {};        // named nets, for tests and for the page
    this.block = '';
  }
  net() { return this.nNets++; }
  bus(n) { return Array.from({ length: n }, () => this.net()); }
  input(name, width = 1) {
    if (this.cells.length) throw new Error('inputs come first');
    const nets = this.bus(width);
    this.inputs.push({ name, nets });
    return width === 1 ? nets[0] : nets;
  }
  // key groups the same part across the bits of a word; lane is the bit.
  cell(type, ins, key, lane = 0, outs = null, extra = null) {
    const nOut = { HA: 2, FA: 2, LATCH: 2 }[type] || 1;
    const out = outs || this.bus(nOut);
    if (ins.some((n) => n === undefined)) throw new Error(`open input on ${this.block}.${key}[${lane}]`);
    this.cells.push({ type, in: ins, out, block: this.block, key: `${this.block}.${key}`, lane, ...extra });
    return nOut === 1 ? out[0] : out;
  }
  in(block, fn) { const old = this.block; this.block = block; const r = fn(); this.block = old; return r; }
}

export function flatten(design, lib) {
  const nIn = design.inputs.reduce((s, i) => s + i.nets.length, 2);
  const map = new Int32Array(design.nNets).fill(-1);   // design net -> gate-level net
  for (let i = 0; i < nIn; i++) map[i] = i;
  let n = nIn;
  const first = new Int32Array(design.cells.length + 1);
  design.cells.forEach((c, ci) => {
    const t = lib[c.type];
    first[ci] = n - nIn;
    t.o.forEach((o, k) => {
      if (map[c.out[k]] !== -1) throw new Error(`two drivers on a net at ${c.key}`);
      map[c.out[k]] = n + o - t.in.length;
    });
    n += t.g.length;
  });
  first[design.cells.length] = n - nIn;
  const nGates = n - nIn, A = new Int32Array(nGates), B = new Int32Array(nGates), cellOf = new Int32Array(nGates);
  design.cells.forEach((c, ci) => {
    const t = lib[c.type], base = nIn + first[ci], w = t.in.length;
    const ref = (r) => (r < w ? map[c.in[r]] : base + r - w);
    t.g.forEach(([a, b], k) => {
      const g = first[ci] + k;
      A[g] = ref(a); B[g] = ref(b); cellOf[g] = ci;
      if (A[g] < 0 || B[g] < 0) throw new Error(`undriven net into ${c.key}[${c.lane}]`);
    });
  });
  return { nIn, nGates, nNets: n, A, B, map, first, cellOf, design, lib };
}
