// Black lettering and the insides of a gate, drawn over the film.
import { BLOCKS, PADS } from './names.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const NM = 255, LATTICE = 0.543 / NM, R2 = Math.SQRT1_2;      // one grid step is 255 nanometres if the gate strips are 50 wide, as in chips from 2003
export class Ink {
  constructor(canvas, map) { this.c = canvas; this.g = canvas.getContext('2d'); this.map = map; this.hits = []; this.burnt = []; }
  draw(f, floor, dpr, opt) {
    const { g, c, map } = this, { cam } = map, W = c.width / dpr, H = c.height / dpr, s = cam.s / dpr, X = (x) => (x - cam.x) * s + W / 2, Y = (y) => (y - cam.y) * s + H / 2, night = map.night;
    const ink = night ? '#f6e6e4' : '#19161a', paper = night ? '#190b10' : '#fbfcfc', ruby = night ? '#f0304c' : '#c4122f', pale = night ? '#4a1822' : '#f1cfcc';
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); this.hits = [];
    // The edge of the chip, its crop marks and its title block.
    g.strokeStyle = ink; g.lineWidth = 1.5; const x0 = X(8), y0 = Y(8), x1 = X(floor.W - 8), y1 = Y(floor.H - 8); if (s < 12) { g.strokeRect(x0, y0, x1 - x0, y1 - y0); for (const [x, y, a, b] of [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]]) { g.beginPath(); g.moveTo(x + a * 5, y); g.lineTo(x + a * 17, y); g.moveTo(x, y + b * 5); g.lineTo(x, y + b * 17); g.stroke(); } }
    // Pads: where the chip meets the world.
    if (s > 0.22) for (const p of floor.pads) { const x = X(p.x), y = Y(p.y), r = 9 * s; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue; g.fillStyle = map.level[f.map[p.net]] > 0.5 ? ruby : pale; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.lineWidth = clamp(s, 0.4, 1.5); g.strokeRect(x - r, y - r, 2 * r, 2 * r); if (p.side === 'top' || p.side === 'bottom') { const d = p.side === 'top' ? 1 : -1; g.fillRect(x - s * 0.8, y + d * r, 1.6 * s, d * 8 * s); } else g.fillRect(x - r - 8 * s, y - s * 0.8, 8 * s, 1.6 * s); }
    this.insides(f, s, X, Y, W, H, { ink, paper, ruby, pale }); this.atoms(s, X, Y, W, H, { ink, paper, ruby, pale });
    for (const b of this.burnt) { const q = map.gateBox.subarray(b * 4, b * 4 + 4), x = X((q[0] + q[2]) / 2), y = Y((q[1] + q[3]) / 2), r = Math.max(9, (q[2] - q[0]) * s * 0.62); if (x < -r || y < -r || x > W + r || y > H + r) continue; g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = ink; g.lineWidth = Math.max(2, r * 0.09); g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.2832, k = i & 1 ? r * (0.55 + 0.1 * ((b * 7 + i * 13) % 5) / 5) : r * (1 + 0.35 * ((b * 3 + i * 11) % 7) / 7); g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); g.globalAlpha = 0.88; g.fill(); g.restore(); }
    // Block names.
    const show = opt.labels * (1 - sm(3, 5, s)); if (show > 0.02) {
      g.globalAlpha = show; g.textBaseline = 'middle'; g.textAlign = 'center';
      const free = (x, h, y, w) => this.hits.every((q) => x + h < q[0] || x - h > q[2] || y + w < q[1] || y - w > q[3]); for (const b of floor.blocks) {
        const bw = (b.x1 - b.x0) * s, bx = X((b.x0 + b.x1) / 2), top = Y(b.y0), bot = Y(b.y1), name = BLOCKS[b.name][0]; if (bx < -bw || bx > W + bw || bot < 0 || top > H) continue;
        const size = clamp(bw * 0.13, 12.5, 30); g.font = `${size}px RoutedWide,Routed,sans-serif`; let tw = g.measureText(name).width + size * 0.9; const tall = tw > bw * 0.98, y = clamp(tall ? top + (bot - top) * ([0.18, 0.5, 0.82].find((k) => free(bx, size * 1.3, top + (bot - top) * k, tw / 2 + 3)) ?? 0.5) : top + size * 1.6, Math.max(top, 0) + 20, Math.max(20, Math.min(bot, H) - 20)), th = size * 1.42;
        const hot = opt.hover === b.name; g.save(); g.translate(clamp(bx, X(b.x0) + th / 2, Math.max(X(b.x1) - th / 2, 0)), y); if (tall) g.rotate(-Math.PI / 2); g.fillStyle = hot ? ink : paper; g.fillRect(-tw / 2, -th / 2, tw, th); g.lineWidth = 1.2; g.strokeStyle = ink; g.strokeRect(-tw / 2, -th / 2, tw, th); g.fillStyle = hot ? paper : ink; g.fillText(name, 0, size * 0.06); g.restore();
        this.hits.push(tall ? [bx - th / 2, y - tw / 2, bx + th / 2, y + tw / 2, b] : [bx - tw / 2, y - th / 2, bx + tw / 2, y + th / 2, b]);
        if (hot || opt.focus === b.name) { g.lineWidth = 2.5; g.strokeRect(X(b.x0), top, bw, bot - top); }
      }
      if (s > 0.24) { g.font = `${clamp(30 * s, 9, 20)}px Routed,sans-serif`; g.fillStyle = ink; for (const [n, first, last] of padGroups(floor)) if (PADS[n]) { if (first.side === 'right') { g.save(); g.translate(X(first.x) + 24 * s, Y((first.y + last.y) / 2)); g.rotate(Math.PI / 2); g.fillText(PADS[n], 0, -8 * s - 10); g.restore(); } else g.fillText(PADS[n], X((first.x + last.x) / 2), Y(first.y) + (first.side === 'top' ? -1 : 1) * (12 * s + 13)); } }
      g.globalAlpha = 1;
    }
  }
  // The deepest level: silicon seen along its rows of atoms, the way an electron microscope sees it. To scale.
  atoms(s, X, Y, W, H, { ink, paper, ruby, pale }) {
    const t = sm(2500, 9000, s); if (!t) return; const { g, map: { cam } } = this, a = LATTICE, px = a * s, r = px * 0.095, x0 = Math.floor((cam.x - W / 2 / s) / (a * R2)) - 1, y0 = Math.floor((cam.y - H / 2 / s) / a) - 1, x1 = x0 + W / (px * R2) + 3, y1 = y0 + H / px + 3;
    g.globalAlpha = t; g.fillStyle = paper; g.globalAlpha = t * 0.78; g.fillRect(0, 0, W, H); g.globalAlpha = t; g.lineWidth = Math.max(1, px * 0.03); g.strokeStyle = ink; g.beginPath();
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const x = X(i * a * R2), y = Y(j * a), h = (px * R2) / 2, q = px / 4; g.moveTo(x, y); g.lineTo(x, y + q); g.lineTo(x + h, y + 2 * q); g.lineTo(x + h, y + 3 * q); g.lineTo(x, y + 4 * q); g.moveTo(x, y + q); g.lineTo(x - h, y + 2 * q); g.moveTo(x + h, y + 3 * q); g.lineTo(x + 2 * h, y + 4 * q); }
    g.stroke(); const put = (x, y, odd) => { g.fillStyle = odd ? ruby : pale; g.beginPath(); g.arc(x, y, odd ? r * 1.35 : r, 0, 7); g.fill(); g.stroke(); };
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const x = X(i * a * R2), y = Y(j * a), h = (px * R2) / 2, q = px / 4, odd = (((i * 73856093) ^ (j * 19349663)) >>> 0) % 125 === 0; put(x, y, odd); put(x, y + q); put(x + h, y + 2 * q); put(x + h, y + 3 * q); }
    g.globalAlpha = 1;
  }
  // Four transistors make a gate. Each is a bridge that opens or closes: two on top close on 0, two below close on 1.
  insides(f, s, X, Y, W, H, col) {
    const { g, map } = this, gb = map.gateBox; if (s < 14) return; const { level } = map, n = f.nGates;
    for (let i = 0; i < n; i++) {
      const x0 = gb[i * 4], y0 = gb[i * 4 + 1], x1 = gb[i * 4 + 2], w = (x1 - x0) * s; if (w < 90) continue; const px = X(x0), py = Y(y0); if (px > W || py > H || px + w < 0 || py + w * 0.8 < 0) continue;
      const k = w / 12, a = level[f.A[i]] > 0.5 ? 1 : 0, b = level[f.B[i]] > 0.5 ? 1 : 0, o = level[f.nIn + i] > 0.5 ? 1 : 0, ky = (gb[i * 4 + 3] - y0) * s / 8; g.save(); g.translate(px, py); g.scale(k, ky); g.globalAlpha = sm(90, 170, w); this.nand(a, b, o, col, k); g.restore();
    }
  }
  nand(a, b, o, { ink, paper, ruby, pale }, k) {
    const { g } = this, C = (v) => (v ? ruby : pale), lw = Math.max(0.035, 1 / k), box = (x, y, w, h, c, line = true) => { g.fillStyle = c; g.fillRect(x, y, w, h); if (line) { g.lineWidth = lw; g.strokeStyle = ink; g.strokeRect(x, y, w, h); } };
    const wire = (pts, v) => { g.lineCap = 'butt'; g.lineJoin = 'miter'; for (const [w, c] of [[0.42 + lw * 2, ink], [0.42, C(v)]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); } };
    const dot = (x, y) => { g.fillStyle = ink; g.beginPath(); g.arc(x, y, 0.17, 0, 7); g.fill(); };
    // Rails: always on at the top, always off at the bottom.
    box(1.3, 0.35, 9, 0.5, ruby); box(1.3, 7.15, 9, 0.5, pale);
    // Diffusion strips. A closed bridge carries colour across; an open one leaves a gap.
    const strip = (y, parts, gaps) => { parts.forEach(([x, w, v]) => box(x, y, w, 1.25, C(v))); gaps.forEach(([x, on, v]) => { if (on) { box(x - 0.02, y + 0.12, 1.04, 1.01, C(v), false); g.strokeStyle = ink; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y + 0.12); g.lineTo(x + 1, y + 0.12); g.moveTo(x, y + 1.13); g.lineTo(x + 1, y + 1.13); g.stroke(); } else { g.fillStyle = paper; g.fillRect(x, y - 0.02, 1, 1.29); } }); };
    const mid = a ? 0 : b ? o : 0;
    strip(1.45, [[2, 1.7, 1], [4.7, 2.2, o], [7.9, 1.7, 1]], [[3.7, !a, 1], [6.9, !b, 1]]); strip(5.3, [[2, 1.7, 0], [4.7, 2.2, mid], [7.9, 1.7, o]], [[3.7, a, 0], [6.9, b, mid]]);
    wire([[2.7, 0.8], [2.7, 2.1]], 1); wire([[8.9, 0.8], [8.9, 2.1]], 1); wire([[2.7, 5.95], [2.7, 7.2]], 0);
    // The two control strips cross both rows: a bridge up top always moves opposite to the one below.
    box(3.98, 1.1, 0.44, 5.8, C(a)); box(7.18, 1.1, 0.44, 5.8, C(b));
    wire([[0, 2], [1.05, 2], [1.05, 3.3], [4.2, 3.3]], a); wire([[0, 6], [1.05, 6], [1.05, 4.6], [7.4, 4.6]], b); wire([[5.8, 2.1], [5.8, 3.95], [9.7, 3.95], [9.7, 4], [12, 4]], o); wire([[8.75, 5.95], [8.75, 3.95]], o);
    dot(4.2, 3.3); dot(7.4, 4.6); dot(5.8, 2.1); dot(8.75, 5.95); dot(8.75, 3.95); dot(2.7, 2.1); dot(8.9, 2.1); dot(2.7, 5.95);
    if (k > 26) { g.fillStyle = '#fff'; g.font = '.55px RoutedWide,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', 5.8, 0.63); g.fillStyle = ink; g.fillText('−', 5.8, 7.43); }
  }
}
let groups = null; function padGroups(floor) { if (groups) return groups; const m = new Map(); floor.pads.forEach((p) => { if (!m.has(p.name)) m.set(p.name, [p.name, p, p]); m.get(p.name)[2] = p; }); return (groups = [...m.values()]); }
