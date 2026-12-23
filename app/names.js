// Friendly names for the parts on the chip.
export const BLOCKS = {
  registers: ['Registers', '31 numbers it keeps in mind'], adder: ['Adder', 'adds two numbers'], logic: ['Logic', 'compares bit by bit'], shifter: ['Shifter', 'slides bits left and right'],
  select: ['Chooser', 'picks the answer that was asked for'], writeback: ['Result', 'sends the answer back to memory'], multiplier: ['Multiplier', 'long multiplication, all at once'], control: ['Control', 'reads the instruction'],
};
const KIND = { NAND: 'one gate', NOT: 'the opposite', AND: 'both', OR: 'either', XOR: 'different?', MUX: 'picks one of two', HA: 'adds two bits', FA: 'adds three bits', LATCH: 'remembers one bit' };
const PLACE = { counter: 'Where am I?', immediate: 'Number in the instruction', clock: 'Clock', compare: 'Bigger or smaller?', memory: 'Memory door' };
export function nameCell(c) {
  const [b, k] = c.key.split('.'), bit = `bit ${c.lane}`; let m;
  if ((m = /^r(\d+)$/.exec(k)) && b === 'registers') return [`x${m[1]}, ${bit}`, 'remembers one bit'];
  if ((m = /^[ab](\d+)$/.exec(k)) && b === 'registers') return [`Reading x, ${bit}`, 'picks which number to read'];
  if (b === 'registers') return ['Register ' + (k === 'wordline' ? `x${c.lane}` : 'address'), k === 'wordline' ? 'opens it for writing' : KIND[c.type]];
  if (k === 'add') return [`Adder, ${bit}`, 'adds, then carries down'];
  if (/^fa/.test(k)) return [`Multiplier, row ${k.slice(2)}`, 'one square of long multiplication'];
  if ((m = /^by(\d+)$/.exec(k))) return [`Shifter, ${bit}`, `slides ${m[1]} place${m[1] > 1 ? 's' : ''}`];
  return [`${BLOCKS[b] ? BLOCKS[b][0] : PLACE[b] || b}, ${bit}`, KIND[c.type]];
}
export const PADS = { pc: 'line number', sum: 'address', wdata: 'data out', rdata: 'data in', instr: 'instruction', be: '', sys: '', clk: '', rst: '' };
