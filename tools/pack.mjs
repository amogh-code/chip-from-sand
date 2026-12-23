import fs from 'node:fs'; import path from 'node:path';
const [dir, out] = process.argv.slice(2), r = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).sort()) r[path.basename(f, '.bin')] = fs.readFileSync(path.join(dir, f)).toString('base64');
fs.writeFileSync(out, JSON.stringify(r)); console.log(Object.keys(r).length, 'images,', fs.statSync(out).size, 'bytes');
