// Places every part and routes every wire of the chip, then writes data/chip.bin.gz.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildCPU } from '../src/cpu.js'; import { floorplan, pinsOf } from '../src/floor.js'; import { BOX } from '../src/leaf.js'; import { Router } from '../src/route.js';
const t0 = Date.now(), d = buildCPU(), f = floorplan(d), r = new Router(f.W, f.H);
// No part may touch another.
const used = new Uint8Array(f.W * f.H);
f.at.forEach(([x, y], i) => { const [w, h] = BOX[d.cells[i].type]; for (let v = y; v <= y + h; v++) for (let u = x; u <= x + w; u++) { const k = v * f.W + u; if (used[k]) throw new Error(`${d.cells[i].key}[${d.cells[i].lane}] overlaps at ${u},${v}`); used[k] = 1; } r.wall(x, y, x + w, y + h); });
r.wall(0, 0, f.W - 1, 40); r.wall(0, f.H - 41, f.W - 1, f.H - 1); r.wall(f.W - 41, 0, f.W - 1, f.H - 1); r.wall(0, 0, 40, f.H - 1);
const pins = pinsOf(d, f.at);
for (const p of f.pads) { if (p.net < 2) continue; if (!pins.has(p.net)) pins.set(p.net, []); const l = pins.get(p.net); if (p.dir === 'in') l.unshift(p.pin); else l.push(p.pin); }
const nets = [...pins].filter(([, p]) => p.length > 1).map(([id, p]) => ({ id, pins: p }));
console.log(nets.length, 'nets placed', Date.now() - t0, 'ms');
const w = r.run(nets, { rounds: 60, margin: 30, via: 3, log: (n, over, bad) => console.log(`round ${n}: ${over} clashes in ${bad} nets, ${(Date.now() - t0) / 1000 | 0} s`) });
if (!w) { console.log('not finished'); process.exit(1); }
const out = [f.W, f.H, d.cells.length]; f.at.forEach(([x, y]) => out.push(x, y));
out.push(w.length); let len = 0, ns = 0, nv = 0;
for (const t of w) { out.push(t.id, t.h.length, t.v.length, t.via.length); t.h.forEach((s) => { out.push(...s); len += s[2] - s[0]; }); t.v.forEach((s) => { out.push(...s); len += s[2] - s[1]; }); t.via.forEach((s) => out.push(...s)); ns += t.h.length + t.v.length; nv += t.via.length; }
if (Math.max(...[f.W, f.H]) > 65535 || out.some((v) => v > 65535 || v < 0)) throw new Error('number too big for the file');
fs.writeFileSync(new URL('../data/chip.bin.gz', import.meta.url), zlib.gzipSync(Buffer.from(Uint16Array.from(out).buffer), { level: 9 }));
console.log(`${ns} wire pieces, ${nv} vias, ${len} steps of wire, ${(Date.now() - t0) / 1000 | 0} s`);
