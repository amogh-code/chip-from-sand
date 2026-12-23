import { buildCPU } from '../src/cpu.js'; import { flatten } from '../src/netlist.js'; import { CELLS } from '../src/cells.js'; import { Machine } from '../src/compile.js';
let t=performance.now(); const f=flatten(buildCPU(),CELLS); console.log('build',performance.now()-t|0,'ms'); t=performance.now(); const m=new Machine(f); console.log('compile',performance.now()-t|0,'ms',m.size,'bytes',m.nWords,'words');
// count: addi x1,x0,5; addi x2,x2,3; add x3,x1,x2; mul x4,x3,x2; sw x4,64(x0); lw x5,64(x0); jal x0,-20
const prog=[0x00500093,0x00310113,0x002081b3,0x02218233,0x04402023,0x04002283,0xfedff06f];
m.load(new Uint8Array(new Uint32Array(prog).buffer)); m.reset(); for(let i=0;i<9;i++){console.log(m.pc,m.regs().slice(0,6).join(' '));m.run(1);} m.run(200000); t=performance.now(); const n=m.run(2000000); console.log((n/(performance.now()-t)).toFixed(0),'kHz');
