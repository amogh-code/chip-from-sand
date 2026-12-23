// npm test: every check that does not need a browser. Each part runs in its own process, side by side.
import { spawn } from 'node:child_process';
const parts = ['official', 'random', 'slow', 'drawing', 'puzzles', 'mutants'], here = new URL('.', import.meta.url).pathname;
const run = (p) => new Promise((ok) => { let out = ''; const c = spawn(process.execPath, [`${here}${p}.mjs`]); c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => { console.log(`${code ? 'FAIL' : 'ok  '} ${p}\n${out.trim().split('\n').map((l) => '     ' + l).join('\n')}`); ok(code); }); });
const r = await Promise.all(parts.map(run)); if (r.some(Boolean)) process.exit(1); console.log('all good');
