// A small wire router. Two layers: 0 runs left-right, 1 runs up-down. Every grid point belongs to one net.
// Nets that want the same point bid for it, round after round, until nobody overlaps.
export class Router {
  constructor(w, h) {
    this.w = w; this.h = h; const n = w * h * 2;
    this.block = new Uint8Array(n); this.occ = new Uint8Array(n); this.hist = new Float32Array(n);
    this.g = new Float32Array(n); this.seen = new Int32Array(n); this.from = new Int8Array(n); this.pass = 0;
    this.pinOf = new Int32Array(n).fill(-1); this.hk = new Float32Array(1 << 16); this.hv = new Int32Array(1 << 16);
    this.inTree = new Int32Array(n);
  }
  at(x, y, l) { return (y * this.w + x) * 2 + l; }
  wall(x0, y0, x1, y1) { for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) { const i = this.at(x, y, 0); this.block[i] = this.block[i + 1] = 1; } }
  push(k, v) {
    if (this.n + 1 >= this.hk.length) { const a = new Float32Array(this.hk.length * 2); a.set(this.hk); this.hk = a; const b = new Int32Array(a.length); b.set(this.hv); this.hv = b; }
    let i = this.n++; const { hk, hv } = this;
    while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
    hk[i] = k; hv[i] = v;
  }
  pop() {
    const { hk, hv } = this, r = hv[0], n = --this.n, k = hk[n], v = hv[n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = k; hv[i] = v; return r;
  }
  // nets: [{ id, pins: [[x, y, layer?], ...] }], the first pin is the source.
  run(nets, { rounds = 40, margin = 24, via = 3, log = null } = {}) {
    const { w, h, block, occ, hist, g, seen, from, inTree } = this;
    const pin = this.pinOf;
    nets.forEach((t) => { t.path = []; t.pins.forEach((p) => { const i = this.at(p[0], p[1], p[2] || 0); if (pin[i] >= 0 && pin[i] !== t.id) throw new Error(`two nets on one pin: ${t.id} ${pin[i]} at ${p}`); pin[i] = t.id; this.block[i] = 0; }); });
    let press = 0.6, todo = nets.slice(), treeId = 0;
    const span = (t) => { let a = 1e9, b = 1e9, c = 0, d = 0; for (const [x, y] of t.pins) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return c - a + d - b; };
    todo.forEach((t) => { t.span = span(t); }); todo.sort((a, b) => a.span - b.span);
    for (let round = 0; round < rounds; round++) {
      for (const t of todo) {
        for (const i of t.path) occ[i]--;
        const tree = [], tid = ++treeId, edges = [];
        let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
        const add = (i) => { if (inTree[i] === tid) return; inTree[i] = tid; tree.push(i); const x = (i >> 1) % w, y = (i >> 1) / w | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; };
        const s = t.pins[0]; add(this.at(s[0], s[1], s[2] || 0));
        const left = t.pins.slice(1).map((p) => ({ p, d: 0 }));
        while (left.length) {
          for (const q of left) { const dx = Math.max(bx0 - q.p[0], 0, q.p[0] - bx1), dy = Math.max(by0 - q.p[1], 0, q.p[1] - by1); q.d = dx + dy; }
          left.sort((a, b) => a.d - b.d);
          const q = left.shift().p, start = this.at(q[0], q[1], q[2] || 0);
          if (inTree[start] === tid) continue;
          const m = margin + round * 12, X0 = Math.max(0, Math.min(bx0, q[0]) - m), X1 = Math.min(w - 1, Math.max(bx1, q[0]) + m), Y0 = Math.max(0, Math.min(by0, q[1]) - m), Y1 = Math.min(h - 1, Math.max(by1, q[1]) + m);
          const ps = ++this.pass; this.n = 0; g[start] = 0; seen[start] = ps; from[start] = -1; this.push(0, start);
          let hit = -1;
          while (this.n) {
            const i = this.pop(); if (seen[i] === -ps) continue; seen[i] = -ps;
            if (inTree[i] === tid) { hit = i; break; }
            const l = i & 1, x = (i >> 1) % w, y = (i >> 1) / w | 0, gi = g[i];
            for (let k = 0; k < 3; k++) {
              let j, nx = x, ny = y, c = 1;
              if (k === 2) { j = i ^ 1; c = via; } else if (l === 0) { nx = k ? x + 1 : x - 1; if (nx < X0 || nx > X1) continue; j = i + (k ? 2 : -2); } else { ny = k ? y + 1 : y - 1; if (ny < Y0 || ny > Y1) continue; j = i + (k ? 2 * w : -2 * w); }
              if (block[j] || seen[j] === -ps) continue;
              if (pin[j] >= 0 && pin[j] !== t.id) continue;
              if (inTree[j] !== tid) c = (c + hist[j]) * (1 + occ[j] * press);
              const ng = gi + c;
              if (seen[j] === ps && g[j] <= ng) continue;
              g[j] = ng; seen[j] = ps; from[j] = k + (l << 2);
              const hx = nx < bx0 ? bx0 - nx : nx > bx1 ? nx - bx1 : 0, hy = ny < by0 ? by0 - ny : ny > by1 ? ny - by1 : 0;
              this.push(ng + hx + hy, j);
            }
          }
          if (hit < 0) throw new Error(`no way through for ${t.id} to ${q}`);
          let i = hit;
          for (;;) { const f = from[i]; if (f < 0) { add(i); break; } const k = f & 3; const p = k === 2 ? i ^ 1 : f >> 2 === 0 ? i + (k ? -2 : 2) : i + (k ? -2 * w : 2 * w); edges.push([p, i]); add(i); i = p; }
        }
        t.path = tree; t.edges = edges;
        for (const i of tree) occ[i]++;
      }
      let over = 0; const bad = new Set();
      for (const t of nets) for (const i of t.path) if (occ[i] > 1) { bad.add(t); over++; hist[i] += 0.6; }
      if (log) log(round, over, bad.size);
      if (!bad.size) return this.collect(nets);
      todo = [...bad]; press *= 1.5;
    }
    return null;
  }
  // Join unit steps into straight wires: { h: [x0, y, x1], v: [x, y0, y1], via: [x, y] } per net.
  collect(nets) {
    const { w } = this;
    return nets.map((t) => {
      const H = new Map(), V = new Map(), vias = new Set();
      for (const [a, b] of t.edges) {
        const x = (a >> 1) % w, y = (a >> 1) / w | 0, X = (b >> 1) % w, Y = (b >> 1) / w | 0;
        if (x === X && y === Y) vias.add(a >> 1); else if (y === Y) { if (!H.has(y)) H.set(y, new Set()); H.get(y).add(Math.min(x, X)); } else { if (!V.has(x)) V.set(x, new Set()); V.get(x).add(Math.min(y, Y)); }
      }
      const join = (m) => { const out = []; for (const [k, s] of m) { const a = [...s].sort((p, q) => p - q); let i = 0; while (i < a.length) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push([k, a[i], a[j] + 1]); i = j + 1; } } return out; };
      return { id: t.id, h: join(H).map(([y, a, b]) => [a, y, b]), v: join(V), via: [...vias].map((i) => [i % w, i / w | 0]) };
    });
  }
}
