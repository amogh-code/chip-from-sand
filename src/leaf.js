// The inside of each small part: where its NAND gates sit and how they are wired. Units: half a chip grid step.
import { Router } from './route.js';
export const BW = 12, BH = 8;                    // a NAND: inputs at y 2 and 6 on the left, output at y 4 on the right
const PX = 21, PY = 13;
export const BOX = {                             // outside size in chip grid steps, and where the pins are
  NAND: [12, 8], NOT: [12, 8], AND: [22, 8], OR: [22, 14], XOR: [32, 14], MUX: [32, 14], HA: [32, 14], FA: [32, 20], LATCH: [22, 14],
};
const PIN = { 8: { 1: [4], 2: [2, 6] }, 14: { 1: [7], 2: [4, 10], 3: [3, 7, 11] }, 20: { 1: [10], 2: [6, 14], 3: [4, 10, 16] } };
export const pinY = (type, side, k, lib) => PIN[BOX[type][1]][lib[type][side].length][k];

export function leafLayout(type, lib) {
  const t = lib[type], [bw, bh] = BOX[type], nI = t.in.length, n = t.g.length;
  // Slots: as many columns and rows as the box shape suggests, more if the visitor used more gates.
  let C = Math.round((bw - 2) / 10), R = Math.round((bh - 2) / 6);
  while (C * R < n) { if ((C + 1) / R < 2.4) C++; else R++; }
  const W = Math.max(bw * 2, C * PX + 9), H = Math.max(bh * 2, R * PY + 6), sx = W / (bw * 2), sy = H / (bh * 2);
  const inY = t.in.map((_, k) => Math.round(pinY(type, 'in', k, lib) * 2 * sy)), outY = t.out.map((_, k) => Math.round(pinY(type, 'out', k, lib) * 2 * sy));
  const ox = Math.round((W - (C * PX - (PX - BW))) / 2), oy = Math.round((H - (R * PY - (PY - BH))) / 2);
  const depth = []; t.g.forEach(([a, b], i) => { const d = (r) => (r < nI ? 0 : r - nI < i ? depth[r - nI] : 1); depth[i] = 1 + Math.max(d(a), d(b)); });
  const slots = Array.from({ length: C * R }, (_, i) => i);
  let s = 12345; const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  const pos = (sl) => [ox + (sl % C) * PX, oy + (sl / C | 0) * PY];
  const cost = (sl) => {
    let c = 0; const P = t.g.map((_, i) => pos(sl[i]));
    t.g.forEach((ab, i) => ab.forEach((r, k) => { const [x, y] = P[i], ty = y + (k ? 6 : 2); const [fx, fy] = r < nI ? [0, inY[r]] : [P[r - nI][0] + BW, P[r - nI][1] + 4]; const dx = x - fx; c += Math.abs(dx) + Math.abs(ty - fy) * 1.3 + (dx < 0 ? 26 : 0); }));
    t.o.forEach((r, k) => { const [x, y] = P[r - nI]; c += (W - x - BW) + Math.abs(outY[k] - y - 4) * 1.3; });
    return c;
  };
  const tried = [];
  for (let run = 0; run < 14; run++) {
    const sl = slots.slice(); for (let i = sl.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [sl[i], sl[j]] = [sl[j], sl[i]]; }
    let c = cost(sl);
    for (let T = 40; T > 0.3; T *= 0.985) for (let k = 0; k < 8; k++) { const i = rnd() * n | 0, j = rnd() * sl.length | 0; [sl[i], sl[j]] = [sl[j], sl[i]]; const e = cost(sl); if (e < c || rnd() < Math.exp((c - e) / T)) c = e; else [sl[i], sl[j]] = [sl[j], sl[i]]; }
    tried.push([c, sl]);
  }
  tried.sort((a, b) => a[0] - b[0]);
  let best = null;
  for (const [, sl] of tried.slice(0, 6)) {
    const r = new Router(W + 1, H + 1), P = t.g.map((_, i) => pos(sl[i]));
    P.forEach(([x, y]) => r.wall(x, y - 1, x + BW, y + BH + 1));
    r.wall(0, 0, 0, H); r.wall(W, 0, W, H); r.wall(0, 0, W, 0); r.wall(0, H, W, H);
    const nets = []; for (let i = 0; i < nI + n; i++) nets.push({ id: i, pins: i < nI ? [[1, inY[i]]] : [[P[i - nI][0] + BW + 1, P[i - nI][1] + 4]] });
    t.g.forEach(([a, b], i) => { nets[a].pins.push([P[i][0] - 1, P[i][1] + 2]); nets[b].pins.push([P[i][0] - 1, P[i][1] + 6]); });
    t.o.forEach((q, k) => nets[q].pins.push([W - 1, outY[k]]));
    let wires; try { wires = r.run(nets.filter((x) => x.pins.length > 1), { rounds: 60, margin: 60, via: 4 }); } catch { continue; }
    if (!wires) continue;
    let len = 0; wires.forEach((w) => { w.h.forEach((q) => { len += q[2] - q[0]; }); w.v.forEach((q) => { len += q[2] - q[1]; }); len += w.via.length * 5; });
    if (!best || len < best.len) best = { len, P, wires };
  }
  if (!best) throw new Error(`could not wire ${type}`);
  // Everything in chip grid steps, relative to the box corner. Wires carry the local net: inputs first, then gates.
  const kx = bw / W, ky = bh / H, seg = [], via = [];
  best.wires.forEach((w) => {
    w.h.forEach(([a, y, b]) => seg.push([a * kx, y * ky, b * kx, y * ky, w.id])); w.v.forEach(([x, a, b]) => seg.push([x * kx, a * ky, x * kx, b * ky, w.id]));
    w.via.forEach(([x, y]) => via.push([x * kx, y * ky, w.id]));
  });
  const corner = [], jog = (x0, y0, x1, y1, x2, n) => { corner.push([x1, y0], [x1, y1]); seg.push([x0, y0, x1, y0, n]); if (Math.abs(y1 - y0) > 1e-6) seg.push([x1, Math.min(y0, y1), x1, Math.max(y0, y1), n]); seg.push([x1, y1, x2, y1, n]); };
  t.in.forEach((_, i) => jog(-1, pinY(type, 'in', i, lib), 0, inY[i] * ky, kx, i));
  t.o.forEach((q, k) => jog(bw - kx, outY[k] * ky, bw, pinY(type, 'out', k, lib), bw + 1, q));
  best.P.forEach(([x, y], i) => { const [a, b] = t.g[i]; seg.push([(x - 1) * kx, (y + 2) * ky, x * kx, (y + 2) * ky, a], [(x - 1) * kx, (y + 6) * ky, x * kx, (y + 6) * ky, b], [(x + BW) * kx, (y + 4) * ky, (x + BW + 1) * kx, (y + 4) * ky, nI + i]); });
  return { w: bw, h: bh, kx, ky, gates: best.P.map(([x, y]) => [x * kx, y * ky]), seg, via, corner, pins: { in: t.in.map((_, k) => pinY(type, 'in', k, lib)), out: t.out.map((_, k) => pinY(type, 'out', k, lib)) } };
}
