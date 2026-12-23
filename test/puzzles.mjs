// Build every part the way the workshop suggests, put them all in the chip, and check the whole computer again.
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { PUZZLES, toCell, judge, fromGate } from '../src/puzzles.js'; import { CELLS } from '../src/cells.js'; import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { Machine } from '../src/compile.js'; import { SlowSim } from '../src/slow.js'; import { unpack, runOfficial } from '../src/official.js'; import { checkLeaf } from './drawing.mjs';
export function puzzles(log = console.log) {
  const lib = { ...CELLS }, tests = JSON.parse(fs.readFileSync(new URL('../data/tests.json', import.meta.url)));
  for (const p of PUZZLES) {
    const { open, cell } = toCell(p.type, p.bricks, p.wires, lib); assert.deepEqual(open, []); assert(judge(p.type, cell, lib).ok, p.type); assert(fromGate(cell)); assert(judge(p.type, CELLS[p.type], CELLS).ok);
    const cut = toCell(p.type, p.bricks, p.wires.slice(1), lib); assert(cut.open.length > 0, 'a missing wire must be noticed');
    lib[p.type] = cell; checkLeaf(p.type, lib);
    const t0 = performance.now(), f = flatten(buildCPU(), lib), m = new Machine(f), t1 = performance.now(); let pass = 0; for (const k in tests) if (runOfficial(m, unpack(tests[k])).pass) pass++;
    log(`${p.type}: ${cell.g.length} gates, chip ${f.nGates}, ${pass} of ${Object.keys(tests).length} official tests, built in ${t1 - t0 | 0} ms, tested in ${performance.now() - t1 | 0} ms`); assert.equal(pass, Object.keys(tests).length);
  }
  const m = new Machine(flatten(buildCPU(), lib)); m.load(unpack(tests.add)); m.reset(); const s = new SlowSim(m.f, m.u8.slice()); s.from(m);
  for (let i = 0; i < 120; i++) { s.tick(); m.run(1); for (let n = 2; n < s.v.length; n++) if (s.v[n] !== m.bit_(n)) throw new Error(`slow and fast disagree at ${n} tick ${i}`); }
  log('slow and fast agree with the visitor\'s parts');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) puzzles();
