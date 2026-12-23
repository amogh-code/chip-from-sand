// The parts a visitor builds, in order. Each finished part becomes a brick for the next, and goes into the real chip.
// Bricks have pins 'a','b',... ; wires are [from, to]. 'in:a' is a switch, 'out:y' a lamp, '0:y' output y of brick 0.
export const PUZZLES = [
  { type: 'NOT', name: 'Opposite', say: 'Lamp on when the switch is off.', bricks: ['NAND'], wires: [['in:a', '0:a'], ['in:a', '0:b'], ['0:y', 'out:y']] },
  { type: 'AND', name: 'Both', say: 'Lamp on only when both are on.', bricks: ['NAND', 'NOT'], wires: [['in:a', '0:a'], ['in:b', '0:b'], ['0:y', '1:a'], ['1:y', 'out:y']] },
  { type: 'OR', name: 'Either', say: 'Lamp on when any switch is on.', bricks: ['NOT', 'NOT', 'NAND'], wires: [['in:a', '0:a'], ['in:b', '1:a'], ['0:y', '2:a'], ['1:y', '2:b'], ['2:y', 'out:y']] },
  { type: 'XOR', name: 'Different', say: 'Lamp on when the switches differ.', bricks: ['NAND', 'NAND', 'NAND', 'NAND'], wires: [['in:a', '0:a'], ['in:b', '0:b'], ['in:a', '1:a'], ['0:y', '1:b'], ['0:y', '2:a'], ['in:b', '2:b'], ['1:y', '3:a'], ['2:y', '3:b'], ['3:y', 'out:y']] },
  { type: 'MUX', name: 'Chooser', say: 's off: copy a. s on: copy b.', bricks: ['NOT', 'NAND', 'NAND', 'NAND'], at: [[0.3, 0.24], [0.54, 0.34], [0.54, 0.68], [0.76, 0.48]], wires: [['in:s', '0:a'], ['in:a', '1:a'], ['0:y', '1:b'], ['in:b', '2:a'], ['in:s', '2:b'], ['1:y', '3:a'], ['2:y', '3:b'], ['3:y', 'out:y']] },
  { type: 'HA', name: 'One plus one', say: 'Count the switches. c is the twos, s is the ones.', bricks: ['XOR', 'AND'], wires: [['in:a', '0:a'], ['in:b', '0:b'], ['in:a', '1:a'], ['in:b', '1:b'], ['0:y', 'out:s'], ['1:y', 'out:c']] },
  { type: 'FA', name: 'Carry the one', say: 'Now count three.', bricks: ['HA', 'HA', 'OR'], at: [[0.3, 0.34], [0.54, 0.38], [0.74, 0.66]], wires: [['in:a', '0:a'], ['in:b', '0:b'], ['0:s', '1:a'], ['in:c', '1:b'], ['1:s', 'out:s'], ['0:c', '2:a'], ['1:c', '2:b'], ['2:y', 'out:co']] },
  { type: 'LATCH', name: 'Remember', say: 'e on: copy d. e off: hold it.', bricks: ['NAND', 'NAND', 'NAND', 'NAND'], only: ['NAND'], at: [[0.3, 0.34], [0.5, 0.66], [0.72, 0.32], [0.72, 0.64]], wires: [['in:d', '0:a'], ['in:e', '0:b'], ['0:y', '1:a'], ['in:e', '1:b'], ['0:y', '2:a'], ['3:y', '2:b'], ['2:y', '3:a'], ['1:y', '3:b'], ['2:y', 'out:q'], ['3:y', 'out:qn']] },
];
// What each part must do. A list of moments; a latch is judged over time, so its moments follow one another.
const T = {
  NOT: (a) => [1 - a], AND: (a, b) => [a & b], OR: (a, b) => [a | b], XOR: (a, b) => [a ^ b], MUX: (s, a, b) => [s ? b : a], HA: (a, b) => [a ^ b, a & b], FA: (a, b, c) => [a ^ b ^ c, a + b + c > 1 ? 1 : 0],
};
export function moments(type, lib) {
  if (type === 'LATCH') return [[1, 1, 1], [1, 0, 1], [0, 0, 1], [0, 1, 0], [0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 0, 1]].map(([d, e, q]) => ({ in: [d, e], out: [q, 1 - q] }));
  const n = lib[type].in.length; return Array.from({ length: 1 << n }, (_, i) => { const v = Array.from({ length: n }, (_, k) => i >> (n - 1 - k) & 1); return { in: v, out: T[type](...v) }; });
}
// Turns bricks and wires into a list of NAND gates, or says what is still open.
export function toCell(type, bricks, wires, lib, all = false) {
  const spec = lib[type], nI = spec.in.length, g = [], src = new Map(), base = []; let n = nI;
  for (const b of bricks) { base.push(n); n += lib[b].g.length; }
  spec.in.forEach((p, k) => src.set(`in:${p}`, k)); bricks.forEach((b, i) => lib[b].out.forEach((p, k) => src.set(`${i}:${p}`, base[i] + lib[b].o[k] - lib[b].in.length)));
  const to = new Map(wires.map(([a, b]) => [b, src.get(a)])), open = [];
  const need = (p) => { const v = to.get(p); if (v === undefined) open.push(p); return v; };
  // Bricks nobody listens to are left out of the chip.
  const used = new Set(), look = (p) => { const w = wires.find((x) => x[1] === p); if (!w) return; const i = w[0].split(':')[0]; if (i === 'in' || used.has(+i)) return; used.add(+i); lib[bricks[+i]].in.forEach((q) => look(`${i}:${q}`)); };
  spec.out.forEach((p) => look(`out:${p}`)); if (all) bricks.forEach((_, i) => used.add(i));
  const map = new Map(); for (let k = 0; k < nI; k++) map.set(k, k); let m = nI;
  bricks.forEach((b, i) => { if (used.has(i)) lib[b].g.forEach((_, k) => map.set(base[i] + k, m++)); });
  bricks.forEach((b, i) => { if (!used.has(i)) return; const t = lib[b], ins = t.in.map((p) => need(`${i}:${p}`)), ref = (r) => (r < t.in.length ? ins[r] : base[i] + r - t.in.length); t.g.forEach(([a, c]) => g.push([map.get(ref(a)), map.get(ref(c))])); });
  const o = spec.out.map((p) => map.get(need(`out:${p}`)));
  return { open, cell: { in: spec.in, out: spec.out, g, o }, at: (p) => map.get(src.get(p)) };
}
// Lets the gates settle one delay at a time. Unsettled values come back as null.
export function settle(cell, ins, v = null) {
  const nI = cell.in.length, n = nI + cell.g.length; let s = v ? v.slice() : new Array(n).fill(0); for (let k = 0; k < nI; k++) s[k] = ins[k];
  for (let i = 0; i < 80; i++) { const t = s.slice(); let moved = false; cell.g.forEach(([a, b], k) => { const y = a === undefined || b === undefined ? 1 : 1 ^ (s[a] & s[b]); if (y !== s[nI + k]) { t[nI + k] = y; moved = true; } }); s = t; if (!moved) return { s, steady: true }; }
  return { s, steady: false };
}
export function judge(type, cell, lib) {
  let s = null; const rows = moments(type, lib).map((m) => { const r = settle(cell, m.in, type === 'LATCH' ? s : null); s = r.s; const got = cell.o.map((k) => (k === undefined || !r.steady ? null : k < 0 ? null : s[k])); return { ...m, got, ok: got.every((g, i) => g === m.out[i]) }; });
  return { rows, ok: rows.every((r) => r.ok) };
}
// Can a brick output drive an output straight from an input? Not here: every output must come from a gate.
export const fromGate = (cell) => cell.o.every((k) => k >= cell.in.length);
