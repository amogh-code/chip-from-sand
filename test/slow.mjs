// The fast compiled chip and the gate-by-gate chip must agree on every single wire after every tick.
import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js'; import { Machine } from '../src/compile.js'; import { SlowSim } from '../src/slow.js';
import { rng, randomInstr } from './random.mjs';
export function compareAll(f, seeds, ticks) {
  const m = new Machine(f); let checked = 0, deep = [0, 0];
  for (let s = 1; s <= seeds; s++) {
    const r = rng(1000 + s), img = new Uint8Array(0x10000), w = new Uint32Array(img.buffer);
    for (let i = 0; i < 1024; i++) w[i] = r();
    for (let i = 1024; i < w.length; i++) w[i] = randomInstr(r);
    w[0] = 0x0000106f;
    m.load(img); m.reset();
    const q = new SlowSim(f, Uint8Array.from(m.u8)); q.from(m);
    for (let i = 0; i < ticks; i++) {
      m.run(1); const [a, b] = q.tick(); deep = [Math.max(deep[0], a), Math.max(deep[1], b)];
      for (let n = 2; n < f.nNets; n++) if (m.bit_(n) !== q.v[n]) { const g = n - f.nIn, c = f.design.cells[f.cellOf[g]]; throw new Error(`seed ${s} tick ${i} net ${n} ${c?.key}[${c?.lane}] fast ${m.bit_(n)} slow ${q.v[n]}`); }
      checked += f.nNets;
    }
  }
  return { checked, deep };
}
if (process.argv[1].endsWith('slow.mjs')) { const f = flatten(buildCPU(), CELLS); console.log(compareAll(f, 4, 400)); }
