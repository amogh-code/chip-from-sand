// Do the checks notice mistakes? Cut one wire of the drawing, join two others, break gates, and see that somebody complains.
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { loadDrawing, checkChip } from './drawing.mjs'; import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js'; import { Machine } from '../src/compile.js'; import { unpack, runOfficial } from '../src/official.js';
const cut = loadDrawing(); cut.nets.find((n) => n.via.length === 3).via.pop(); assert(checkChip(cut).open > 0, 'a missing via went unnoticed');
const joined = loadDrawing(), a = joined.nets.find((n) => n.h.some((s) => s[2] - s[0] > 60)), s = a.h.find((q) => q[2] - q[0] > 60); let done = false;
for (const n of joined.nets) { if (n === a || done) continue; for (const [x, y0, y1] of n.v) if (x > s[0] && x < s[2] && y0 <= s[1] && y1 >= s[1]) { n.via.push([x, s[1]]); done = true; break; } }
assert(done); assert(checkChip(joined).short > 0, 'a short went unnoticed');
const f = flatten(buildCPU(), CELLS), m = new Machine(f), tests = JSON.parse(fs.readFileSync(new URL('../data/tests.json', import.meta.url))), names = Object.keys(tests); let caught = 0; const N = 150;
for (let i = 0; i < N; i++) { const g = (i * 7919 + 13) % f.nGates; m.rebuild(new Map([[g, i & 1]])); if (names.some((k) => !runOfficial(m, unpack(tests[k]), 20000).pass)) caught++; }
m.rebuild(new Map()); assert(names.every((k) => runOfficial(m, unpack(tests[k])).pass)); console.log(`drawing mistakes are caught; the official tests notice ${caught} of ${N} single broken gates`); assert(caught > N * 0.4);
