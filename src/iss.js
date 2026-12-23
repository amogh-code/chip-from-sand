// A plain software model of the same instruction set, written separately, used to check the gates.
export class ISS {
  constructor(mem) { this.m = mem; this.dv = new DataView(mem.buffer, mem.byteOffset); this.x = new Int32Array(32); this.pc = 0; this.io = 0; }
  step() {
    const { x, dv } = this, pc = this.pc, i = dv.getInt32(pc & 0xfffc, true), op = i & 127, rd = (i >>> 7) & 31, f3 = (i >>> 12) & 7, a = x[(i >>> 15) & 31], b = x[(i >>> 20) & 31];
    let next = (pc + 4) | 0, w = null;
    this.io = 0;
    const immI = i >> 20;
    switch (op) {
      case 0x37: w = i & 0xfffff000; break;
      case 0x17: w = pc + (i & 0xfffff000); break;
      case 0x6f: w = next; next = pc + (((i >> 31) << 20) | (i & 0xff000) | ((i >>> 9) & 0x800) | ((i >>> 20) & 0x7fe)); break;
      case 0x67: w = next; next = (a + immI) & ~3; break;
      case 0x63: {
        const t = [a === b, a !== b, 0, 0, a < b, a >= b, (a >>> 0) < (b >>> 0), (a >>> 0) >= (b >>> 0)][f3];
        if (t) next = pc + (((i >> 31) << 12) | ((i << 4) & 0x800) | ((i >>> 20) & 0x7e0) | ((i >>> 7) & 0x1e));
        break;
      }
      case 0x03: { const p = (a + immI) & 0x1ffff; w = f3 === 0 ? dv.getInt8(p) : f3 === 1 ? dv.getInt16(p & ~1, true) : f3 === 2 ? dv.getInt32(p & ~3, true) : f3 === 4 ? dv.getUint8(p) : dv.getUint16(p & ~1, true); break; }
      case 0x23: { const p = (a + ((i >> 25) << 5 | rd)) & 0x1ffff; if (f3 === 0) dv.setInt8(p, b); else if (f3 === 1) dv.setInt16(p & ~1, b, true); else dv.setInt32(p & ~3, b, true); if (p >= 0x10000) this.io = p; break; }
      case 0x13: case 0x33: {
        const r = op === 0x33, v = r ? b : immI, s = v & 31;
        if (r && (i >>> 25) === 1) {
          const A = f3 === 3 ? BigInt(a >>> 0) : BigInt(a), B = f3 === 1 ? BigInt(b) : BigInt(b >>> 0);
          w = f3 === 0 ? Math.imul(a, b) : Number(BigInt.asIntN(32, (A * B) >> 32n)); break;
        }
        w = [r && i >>> 30 & 1 ? a - v : a + v, a << s, a < v ? 1 : 0, (a >>> 0) < (v >>> 0) ? 1 : 0, a ^ v, i >>> 30 & 1 ? a >> s : a >>> s, a | v, a & v][f3];
        break;
      }
      case 0x73: return false;
      default: break;
    }
    if (w !== null && rd) x[rd] = w;
    this.pc = next | 0;
    return true;
  }
}
