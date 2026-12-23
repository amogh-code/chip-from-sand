// Reads the chip drawing made by tools/layout.mjs.
export function readDrawing(u16) {
  let p = 0; const W = u16[p++], H = u16[p++], n = u16[p++], at = [];
  for (let i = 0; i < n; i++) at.push([u16[p++], u16[p++]]);
  const nets = [], m = u16[p++];
  for (let k = 0; k < m; k++) {
    const id = u16[p++], nh = u16[p++], nv = u16[p++], nx = u16[p++], take = (c, w) => { const o = []; for (let i = 0; i < c; i++, p += w) o.push(Array.from(u16.subarray(p, p + w))); return o; };
    nets.push({ id, h: take(nh, 3), v: take(nv, 3), via: take(nx, 2) });
  }
  if (p !== u16.length) throw new Error('chip drawing is damaged');
  return { W, H, at, nets };
}
