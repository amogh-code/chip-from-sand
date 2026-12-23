// Says in plain signs what one instruction does. Values are filled in from the live wires.
const n = (v) => (v | 0).toLocaleString('en-US').replace('-', '−'), off = (v) => (!(v | 0) ? '' : (v | 0) < 0 ? ` − ${n(-(v | 0))}` : ` + ${n(v)}`), sx = (v, b) => (v << (32 - b)) >> (32 - b), hex = (v) => '0x' + (v >>> 0).toString(16);
const OPS = { 0: ['+', '<<', '<', '<', '^', '>>', 'or', 'and'], 32: { 0: '−', 5: '>>' } }, MUL = ['×', '× high', '× high', '× high'], CMP = ['=', '≠', '', '', '<', '≥', '<', '≥'];
export function say({ instr: i, a, b, imm, wb, sum, take }) {
  const op = i & 127, rd = i >>> 7 & 31, f3 = i >>> 12 & 7, r1 = i >>> 15 & 31, r2 = i >>> 20 & 31, f7 = i >>> 25, x = (r) => (r ? `x${r}` : '0');
  switch (op) {
    case 0x33: { const s = f7 === 1 ? MUL[f3] : (f7 === 32 && OPS[32][f3]) || OPS[0][f3]; return [`${x(rd)} = ${x(r1)} ${s} ${x(r2)}`, `${n(a)} ${s} ${n(b)} is ${n(wb)}`]; }
    case 0x13: { const s = (f3 === 5 && f7 === 32 ? '>>' : OPS[0][f3]), k = f3 === 1 || f3 === 5 ? r2 : sx(i >>> 20, 12); if (!r1 && !f3) return [`${x(rd)} = ${n(k)}`, `remember ${n(k)}`]; if (!k && !f3) return [`${x(rd)} = ${x(r1)}`, `copy ${n(a)}`]; const [sg, kk] = !f3 && k < 0 ? ['−', -k] : [s, k]; return [`${x(rd)} = ${x(r1)} ${sg} ${n(kk)}`, `${n(a)} ${sg} ${n(kk)} is ${n(wb)}`]; }
    case 0x03: return [`${x(rd)} = memory[${x(r1)}${off(imm)}]`, `read ${n(wb)} from ${hex(sum)}`];
    case 0x23: return [`memory[${x(r1)}${off(imm)}] = ${x(r2)}`, `write ${n(f3 === 0 ? b & 255 : f3 === 1 ? b & 65535 : b)} to ${hex(sum)}`];
    case 0x63: return [`if ${x(r1)} ${CMP[f3]} ${x(r2)}, jump`, `${n(a)} ${CMP[f3]} ${n(b)}? ${take ? 'yes, jump' : 'no, go on'}`];
    case 0x6f: return ['jump', rd ? 'and remember the way back' : 'to another line']; case 0x67: return ['jump back', `to ${hex(sum & ~1)}`];
    case 0x37: return [`${x(rd)} = ${hex(imm)}`, `remember ${n(imm)}`]; case 0x17: return [`${x(rd)} = here + ${hex(imm)}`, n(wb)];
    default: return ['stop', ''];
  }
}
