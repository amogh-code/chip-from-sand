// Every part of the chip, written as 2-input NAND gates and nothing else.
// g: one [a, b] pair per gate. Numbers below the input count are inputs, the rest are earlier gates.
// o: which gate drives each output.
export const CELLS = {
  NAND:  { in: ['a', 'b'], out: ['y'], g: [[0, 1]], o: [2] },
  NOT:   { in: ['a'], out: ['y'], g: [[0, 0]], o: [1] },
  AND:   { in: ['a', 'b'], out: ['y'], g: [[0, 1], [2, 2]], o: [3] },
  OR:    { in: ['a', 'b'], out: ['y'], g: [[0, 0], [1, 1], [2, 3]], o: [4] },
  XOR:   { in: ['a', 'b'], out: ['y'], g: [[0, 1], [0, 2], [1, 2], [3, 4]], o: [5] },
  MUX:   { in: ['s', 'a', 'b'], out: ['y'], g: [[0, 0], [1, 3], [2, 0], [4, 5]], o: [6] },
  HA:    { in: ['a', 'b'], out: ['s', 'c'], g: [[0, 1], [0, 2], [1, 2], [3, 4], [2, 2]], o: [5, 6] },
  FA:    { in: ['a', 'b', 'c'], out: ['s', 'co'], g: [[0, 1], [0, 3], [1, 3], [4, 5], [6, 2], [6, 7], [2, 7], [8, 9], [3, 7]], o: [10, 11] },
  LATCH: { in: ['d', 'e'], out: ['q', 'qn'], g: [[0, 1], [2, 1], [2, 5], [3, 4]], o: [4, 5] },
};
