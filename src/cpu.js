// The processor: RV32I plus the multiply instructions (Zmmul), one instruction per clock tick.
import { Design, GND, VDD } from './netlist.js';

const N = 32;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export function buildCPU() {
  const d = new Design();
  const clk = d.input('clk'), rst = d.input('rst');
  const ins = d.input('instr', N), rdata = d.input('rdata', N);
  const c = (...a) => d.cell(...a);
  // Buses that are used before the block that drives them is described.
  const rs1 = d.bus(N), rs2 = d.bus(N), imm = d.bus(N), wb = d.bus(N), sum = d.bus(N), res = d.bus(N), mul = d.bus(N);
  const pc4 = d.bus(N), tgt = d.bus(N), ld = d.bus(N), take = d.net();
  pc4[0] = pc4[1] = GND;
  const [f0, f1, f2] = [ins[12], ins[13], ins[14]], i30 = ins[30];

  // Two-phase clock: phi1 and phi2 are never high together.
  const [phi1, phi2] = d.in('clock', () => {
    const xd = d.net(), yd = d.net();
    const clkb = c('NOT', [clk], 'inv');
    const x = c('NAND', [clk, yd], 'x'), y = c('NAND', [clkb, xd], 'y');
    const p1 = c('NOT', [x], 'phi1'), p2 = c('NOT', [y], 'phi2');
    const e1 = c('NOT', [p1], 'd1'), e2 = c('NOT', [p2], 'd2');
    const g1 = c('NOT', [e1], 'd3'), g2 = c('NOT', [e2], 'd4');
    c('NOT', [g1], 'd5', 0, [xd]); c('NOT', [g2], 'd6', 0, [yd]);
    return [p1, p2];
  });

  const k = d.in('control', () => {
    const [o2, o3, o4, o5, o6] = [2, 3, 4, 5, 6].map((i) => ins[i]);
    const [n2, n3, n4, n5, n6] = [o2, o3, o4, o5, o6].map((o, i) => c('NOT', [o], `n${i + 2}`));
    const h00 = c('AND', [n6, n5], 'h00'), h01 = c('AND', [n6, o5], 'h01'), h11 = c('AND', [o6, o5], 'h11');
    const q00 = c('AND', [n3, n2], 'q00'), q01 = c('AND', [n3, o2], 'q01');
    const l000 = c('AND', [n4, q00], 'l000'), l100 = c('AND', [o4, q00], 'l100'), l101 = c('AND', [o4, q01], 'l101');
    const load = c('AND', [h00, l000], 'load'), auipc = c('AND', [h00, l101], 'auipc'), store = c('AND', [h01, l000], 'store');
    const op = c('AND', [h01, l100], 'op'), lui = c('AND', [h01, l101], 'lui'), branch = c('AND', [h11, l000], 'branch');
    const sys = c('AND', [h11, l100], 'sys');
    const n4o2 = c('AND', [n4, o2], 'n4o2'), jump = c('AND', [h11, n4o2], 'jump');
    const jalr = c('AND', [jump, n3], 'jalr'), jal = c('AND', [jump, o3], 'jal');
    const utype = c('AND', [l101, n6], 'utype'), arith = c('AND', [l100, n6], 'arith');
    const w1 = c('OR', [utype, arith], 'w1'), w2 = c('OR', [load, jump], 'w2'), regwrite = c('OR', [w1, w2], 'regwrite');
    const usesRs2 = c('OR', [op, branch], 'usesrs2');
    const nf2 = c('NOT', [f2], 'nf2'), nf1 = c('NOT', [f1], 'nf1');
    const slt = c('AND', [c('AND', [nf2, f1], 'slt1'), arith], 'slt');
    const sub = c('OR', [branch, c('OR', [slt, c('AND', [op, i30], 'sub1')], 'sub2')], 'sub');
    const isMul = c('AND', [op, ins[25]], 'ismul');
    const sa = c('AND', [isMul, c('XOR', [f0, f1], 'sa1')], 'sa'), sb = c('AND', [isMul, c('AND', [f0, nf1], 'sb1')], 'sb');
    const hi = c('OR', [f0, f1], 'hi');
    return { load, auipc, store, op, lui, branch, sys, jump, jalr, jal, utype, regwrite, usesRs2, nf2, sub, isMul, sa, sb, hi, o2 };
  });

  // Immediates: the number packed inside an instruction, unscrambled.
  d.in('immediate', () => {
    const sgn = ins[31];
    const uj = c('OR', [k.utype, k.jal], 'uj'), nu = c('NOT', [k.utype], 'nu'), sbt = c('OR', [k.store, k.branch], 'sb');
    const put = (i, type, inp, key) => c(type, inp, key, i, [imm[i]]);
    c('AND', [sgn, VDD], 'sign', 31, [imm[31]]);
    for (let i = 20; i <= 30; i++) put(i, 'MUX', [k.utype, sgn, ins[i]], 'hi');
    for (let i = 12; i <= 19; i++) put(i, 'MUX', [uj, sgn, ins[i]], 'mid');
    const b11 = c('MUX', [k.branch, sgn, ins[7]], 'b11a'), j11 = c('MUX', [k.jal, b11, ins[20]], 'b11b');
    put(11, 'AND', [j11, nu], 'b11');
    for (let i = 5; i <= 10; i++) put(i, 'AND', [ins[20 + i], nu], 'lo');
    for (let i = 1; i <= 4; i++) put(i, 'AND', [c('MUX', [sbt, ins[20 + i], ins[7 + i]], 'pick', i), nu], 'lo');
    const nsbt = c('OR', [sbt, c('OR', [k.utype, k.jal], 'uj2')], 'nsb1');
    const z = c('AND', [ins[20], c('NOT', [nsbt], 'nsb2')], 'z1'), s0 = c('AND', [ins[7], k.store], 'z2');
    put(0, 'OR', [z, s0], 'b0');
  });

  // 31 registers of 32 latches each, one shared row of master latches, and two reading trees.
  d.in('registers', () => {
    const lat = (net, key, lane = 0) => c('LATCH', [net, phi1], key, lane, null, { master: true });
    const a = range(5, (i) => lat(ins[7 + i], 'addr', i)), we = lat(k.regwrite, 'we')[0];
    const q = a.map((x) => x[0]), qn = a.map((x) => x[1]);
    const en = c('AND', [we, phi2], 'en');
    const H = range(4, (i) => c('AND', [c('AND', [i & 2 ? q[4] : qn[4], i & 1 ? q[3] : qn[3]], 'dech', i), en], 'decH', i));
    const p = range(4, (i) => c('AND', [i & 2 ? q[1] : qn[1], i & 1 ? q[0] : qn[0]], 'decp', i));
    const L = range(8, (i) => c('AND', [p[i & 3], i & 4 ? q[2] : qn[2]], 'decL', i));
    const wl = range(N, (r) => (r ? c('AND', [H[r >> 3], L[r & 7]], 'wordline', r) : GND));
    const wd = range(N, (i) => lat(wb[i], 'write', i)[0]);
    d.ports.regs = range(N, () => []);
    for (let i = 0; i < N; i++) {
      const bit = [GND];
      for (let r = 1; r < N; r++) bit[r] = c('LATCH', [wd[i], wl[r]], `r${r}`, i)[0];
      for (let r = 0; r < N; r++) d.ports.regs[r][i] = bit[r];
      for (const [port, sel, out] of [['a', 15, rs1], ['b', 20, rs2]]) {
        let level = bit;
        for (let l = 0; l < 5; l++) {
          level = range(level.length / 2, (j) => {
            const node = (2 * j + 1) << l;      // in-order position in the tree, 1..31
            return c('MUX', [ins[sel + l], level[2 * j], level[2 * j + 1]], `${port}${node}`, i, l === 4 ? [out[i]] : null);
          });
        }
      }
    }
    Object.assign(d.ports, { wl, wd });
  });

  const flags = d.in('adder', () => {
    const b = range(N, (i) => c('MUX', [k.usesRs2, imm[i], rs2[i]], 'operand', i));
    let carry = k.sub;
    for (let i = 0; i < N; i++) {
      const bx = c('XOR', [b[i], k.sub], 'invert', i);
      carry = c('FA', [rs1[i], bx, carry], 'add', i, [sum[i], d.net()])[1];
    }
    return { b, cout: carry };
  });
  const { b } = flags;
  const logic = d.in('logic', () => {
    const x = range(N, (i) => c('XOR', [rs1[i], b[i]], 'xor', i));
    const o = range(N, (i) => c('OR', [rs1[i], b[i]], 'or', i));
    const a = range(N, (i) => c('AND', [rs1[i], b[i]], 'and', i));
    let ne = x[0];
    for (let i = 1; i < N; i++) ne = c('OR', [ne, x[i]], 'differ', i);
    return { x, o, a, ne };
  });
  const sh = d.in('shifter', () => {
    const fill = c('AND', [i30, rs1[31]], 'fill');
    let r = range(N, (i) => c('MUX', [f2, rs1[31 - i], rs1[i]], 'flip', i));
    for (let l = 0; l < 5; l++) {
      const p = r;
      r = range(N, (i) => c('MUX', [b[l], p[i], i + (1 << l) < N ? p[i + (1 << l)] : fill], `by${1 << l}`, i));
    }
    return range(N, (i) => c('MUX', [f2, r[31 - i], r[i]], 'flop', i));
  });
  const cmp = d.in('compare', () => {
    const ltu = c('NOT', [flags.cout], 'ltu');
    const lts = c('MUX', [c('XOR', [rs1[31], b[31]], 'signs'), ltu, rs1[31]], 'lts');
    const slt = c('MUX', [f0, lts, ltu], 'slt'), blt = c('MUX', [f1, lts, ltu], 'blt');
    const eq = c('NOT', [logic.ne], 'eq');
    const cond = c('XOR', [f0, c('MUX', [f2, eq, blt], 'cond1')], 'cond');
    c('OR', [k.jump, c('AND', [k.branch, cond], 'taken')], 'take', 0, [take]);
    return { slt };
  });
  d.in('select', () => {
    for (let i = 0; i < N; i++) {
      const m0 = c('MUX', [f0, sum[i], sh[i]], 'm0', i), m1 = c('MUX', [f1, m0, i ? GND : cmp.slt], 'm1', i);
      const m2 = c('MUX', [f0, logic.x[i], sh[i]], 'm2', i), m3 = c('MUX', [f0, logic.o[i], logic.a[i]], 'm3', i);
      const m4 = c('MUX', [f1, m2, m3], 'm4', i);
      c('MUX', [f2, m1, m4], 'm5', i, [res[i]]);
    }
  });

  // 32 x 32 multiplier: a square of full adders, one column per bit of the multiplier.
  d.in('multiplier', () => {
    const A = range(N, (j) => c('AND', [rs1[j], k.isMul], 'gatea', j)), B = range(N, (i) => c('AND', [rs2[i], k.isMul], 'gateb', i));
    const sx = c('XOR', [k.sa, k.sb], 'sx'), sab = c('AND', [k.sa, k.sb], 'sab'), so = c('OR', [k.sa, k.sb], 'so');
    const pp = (i, j) => {
      const t = c('AND', [A[j], B[i]], `pp${i}`, j);
      const flip = i === 31 ? (j === 31 ? sx : k.sb) : j === 31 ? k.sa : null;
      return flip === null ? t : c('XOR', [t, flip], i === 31 ? 'signb' : 'signa', i === 31 ? j : i);
    };
    let s = range(N, (j) => pp(0, j)), cy = range(N, (j) => (j === 30 ? sx : GND));
    const low = [s[0]];
    for (let i = 1; i < N; i++) {
      const s2 = [], c2 = [];
      for (let j = 0; j < N; j++) {
        const sin = j < 31 ? s[j + 1] : i === 1 ? sab : GND;
        [s2[j], c2[j]] = c('FA', [pp(i, j), sin, cy[j]], `fa${i}`, j);
      }
      s = s2; cy = c2; low.push(s[0]);
    }
    let carry = GND;
    for (let j = 0; j < N; j++) {
      const [hi, co] = c('FA', [cy[j], j < 31 ? s[j + 1] : so, carry], 'final', j);
      carry = co;
      c('MUX', [k.hi, low[j], hi], 'half', j, [mul[j]]);
    }
  });

  // Memory access: pick bytes out of a word on the way in, line them up on the way out.
  const mem = d.in('memory', () => {
    const a0 = sum[0], a1 = sum[1], nb = c('OR', [f0, f1], 'notbyte');
    const h = range(16, (i) => c('MUX', [a1, rdata[i], rdata[i + 16]], 'half', i));
    for (let i = 0; i < 8; i++) c('MUX', [a0, h[i], h[i + 8]], 'byte', i, [ld[i]]);
    const ext = c('AND', [k.nf2, c('MUX', [nb, ld[7], h[15]], 'sign1')], 'sign');
    for (let i = 8; i < 16; i++) c('MUX', [nb, ext, h[i]], 'ext', i, [ld[i]]);
    for (let i = 16; i < 32; i++) c('MUX', [f1, ext, rdata[i]], 'ext', i, [ld[i]]);
    const w = range(8, (i) => rs2[i]);
    for (let i = 8; i < 16; i++) w[i] = c('MUX', [nb, rs2[i - 8], rs2[i]], 'storelo', i);
    for (let i = 16; i < 32; i++) w[i] = c('MUX', [f1, w[i - 16], rs2[i]], 'storehi', i);
    // For a byte, w[16..23] repeats rs2[0..7] and w[24..31] repeats w[8..15], so every lane holds the right byte.
    const na1 = c('NOT', [a1], 'na1'), na0 = c('NOT', [a0], 'na0');
    const lo = c('OR', [f1, na1], 'lo'), hi = c('OR', [f1, a1], 'hi'), ev = c('OR', [nb, na0], 'ev'), od = c('OR', [nb, a0], 'od');
    const be = range(4, (i) => c('AND', [c('AND', [i < 2 ? lo : hi, i & 1 ? od : ev], 'lane1', i), k.store], 'lane', i));
    return { w, be };
  });

  d.in('writeback', () => {
    for (let i = 0; i < N; i++) {
      const x1 = c('MUX', [k.load, res[i], ld[i]], 'load', i), x2 = c('MUX', [k.isMul, x1, mul[i]], 'mul', i);
      const y1 = c('MUX', [k.auipc, pc4[i], tgt[i]], 'link', i), y2 = c('MUX', [k.lui, y1, imm[i]], 'upper', i);
      c('MUX', [k.o2, x2, y2], 'result', i, [wb[i]]);
    }
  });

  const pc = d.in('counter', () => {
    const p = range(N, (i) => (i < 2 ? GND : d.net())), nrst = c('NOT', [rst], 'nrst');
    let carry = VDD, tc = GND;
    for (let i = 2; i < N; i++) carry = c('HA', [p[i], carry], 'next', i, [pc4[i], d.net()])[1];
    for (let i = 0; i < N; i++) {
      const base = c('MUX', [k.jalr, p[i], rs1[i]], 'base', i);
      tc = c('FA', [base, imm[i], tc], 'jump', i, [tgt[i], d.net()])[1];
    }
    for (let i = 2; i < N; i++) {
      const nx = c('MUX', [take, pc4[i], tgt[i]], 'pick', i), dd = c('AND', [nx, nrst], 'reset', i);
      const m = c('LATCH', [dd, phi1], 'master', i, null, { master: true });
      c('LATCH', [m[0], phi2], 'slave', i, [p[i], d.net()]);
    }
    return p;
  });

  Object.assign(d.ports, { clk, rst, instr: ins, rdata, pc, rs1, rs2, imm, wb, sum, res, mul, pc4, tgt, ld, take, b, sh, wdata: mem.w, be: mem.be, sys: k.sys, phi1, phi2, control: k });
  return d;
}
