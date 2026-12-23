// Runs the official RISC-V tests on the gates.
export const unpack = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export function runOfficial(m, image, limit = 200000) {
  m.load(image); m.reset();
  while (!m.halted && m.ticks < limit) m.run(5000);
  const r = m.regs();
  return { pass: m.halted && r[10] === 1, ticks: m.ticks, failedCase: r[3] };
}
