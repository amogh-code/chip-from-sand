// Draws the whole chip as red film on a light table. Every wire and gate is one instance, coloured by its live value.
import { BOX, leafLayout } from '../src/leaf.js';

const WIRE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec2 q; layout(location=1) in vec4 seg; layout(location=2) in uint info;
uniform vec3 cam; uniform vec2 size; uniform float halfW, minPx, gain, floorA; uniform sampler2D live;
out float val; out float hot; out float al; flat out float layer;
void main(){
  int net=int(info&0xfffffu); layer=float(info>>20u);
  vec4 s=texelFetch(live,ivec2(net&255,net>>8),0); val=s.r; hot=s.g;
  float w=halfW*2.*cam.z, d=max(w,minPx); al=gain*max(floorA,min(1.,w/d));
  vec2 a=seg.xy, b=seg.zw, e=vec2(d*.5/cam.z); vec2 p=mix(a-e,b+e,q);
  vec2 n=(p-cam.xy)*cam.z*2./size; gl_Position=vec4(n.x,-n.y,0,1);
}`;
const WIRE_F = `#version 300 es
precision highp float; in float val; in float hot; in float al; flat in float layer; uniform float night; out vec4 o;
void main(){
  vec3 on=mix(vec3(.80,.03,.15),vec3(.70,.02,.25),layer), off=mix(vec3(.93,.74,.72),vec3(.91,.74,.76),layer);
  float v=smoothstep(0.,1.,val), a=al*mix(.62,1.,v);
  vec3 c=mix(off,on,v); c=mix(c,c*.35,hot*.75);
  if(night>.5){ vec3 g=mix(vec3(.16,.035,.05),vec3(1.,.16,.22),v)+hot*vec3(.6,.5,.4); o=vec4(g*a*.75,0.); }
  else o=vec4(c*a,a);
}`;
const PART = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec2 q; layout(location=1) in vec4 box; layout(location=2) in uint info;
uniform vec3 cam; uniform vec2 size; uniform sampler2D live; out vec2 uv; out float val; flat out vec2 dim; flat out float mark;
void main(){
  int net=int(info&0xfffffu); mark=float(info>>20u); val=texelFetch(live,ivec2(net&255,net>>8),0).r;
  vec2 pad=vec2(1.5/cam.z), p=mix(box.xy-pad,box.zw+pad,q); uv=(p-box.xy); dim=box.zw-box.xy;
  vec2 n=(p-cam.xy)*cam.z*2./size; gl_Position=vec4(n.x,-n.y,0,1);
}`;
// A NAND in the drafting way: a D and a small circle.
const GATE_F = `#version 300 es
precision highp float; in vec2 uv; in float val; flat in vec2 dim; flat in float mark; uniform vec3 cam; uniform float gain, night, clear; out vec4 o;
void main(){
  float k=dim.y/8.; vec2 p=uv/k; float X=dim.x/k-3.; 
  vec2 c=vec2(X-4.,4.); vec2 d=abs(p-vec2(c.x*.5,4.))-vec2(c.x*.5,4.); float box=length(max(d,0.))+min(max(d.x,d.y),0.);
  float arc=length(p-c)-4.; float body=p.x>c.x?arc:max(box,-1e3); body=min(p.x>c.x?1e3:box,arc);
  float ball=length(p-vec2(X+1.2,4.))-1.2; float s=min(body,ball)*k*cam.z, ink=1.-smoothstep(.0,1.,abs(s)-clamp(.13*k*cam.z,.45,2.4)), fill=1.-smoothstep(-.5,.5,s);
  vec3 on=vec3(.80,.03,.15), off=vec3(.99,.93,.92), black=vec3(.10,.09,.11);
  if(night>.5){ vec3 g=mix(vec3(.10,.02,.03),vec3(.9,.10,.16),val)*fill*(1.-clear)+vec3(.95,.75,.72)*ink*.8; o=vec4(g*gain,fill*gain*.6); return; }
  vec3 col=mix(mix(off,on,val),black,ink); float a=max(fill*(1.-clear*.999),ink)*gain; if(mark>.5){ col=mix(col,black,.75*fill); a=max(a,fill*gain); } o=vec4(col*a,a);
}`;
const BOX_F = `#version 300 es
precision highp float; in vec2 uv; in float val; flat in vec2 dim; flat in float mark; uniform vec3 cam; uniform float gain, fillGain, night; out vec4 o;
void main(){
  vec2 d=abs(uv-dim*.5)-dim*.5; float s=max(d.x,d.y)*cam.z, ink=1.-smoothstep(0.,1.,abs(s)-.1), fill=1.-smoothstep(-.5,.5,s);
  vec3 on=vec3(.80,.03,.15), off=vec3(.95,.76,.75); vec3 c=mix(off,on,val); float glow=mark>.5?1.:0.;
  if(night>.5){ o=vec4((mix(vec3(.10,.02,.03),vec3(1.,.15,.2),val)*fill*fillGain+vec3(.7,.4,.4)*ink*gain*.6+glow*fill*vec3(.3,.25,.1)),0.); return; }
  float a=max(fill*fillGain*mix(.55,.95,val),ink*gain*.55); vec3 col=mix(c,vec3(.10,.09,.11),ink*gain*.7*(1.-fillGain*.6)); if(glow>.5){ col=mix(col,vec3(.05,.28,.62),.85*fill); a=max(a,fill); } o=vec4(col*a,a);
}`;

export class ChipMap {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
    this.canvas = canvas; this.night = 0; this.cam = { x: 0, y: 0, s: 1 };
    const prog = (v, fr) => { const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, fr]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
    this.wire = prog(WIRE, WIRE_F); this.gate = prog(PART, GATE_F); this.box = prog(PART, BOX_F);
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.sets = {};
  }
  upload(name, seg, info, groups) {
    const { gl } = this, old = this.sets[name]; if (old) { gl.deleteBuffer(old.a); gl.deleteBuffer(old.b); }
    const a = gl.createBuffer(), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, seg, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, info, gl.DYNAMIC_DRAW);
    this.sets[name] = { a, b, n: info.length, info, groups };
  }
  // f: the flat netlist. D: the drawing. Called again whenever the visitor puts a new part in.
  build(f, D) {
    this.f = f; this.D = D; const { design, lib, map, first, nIn } = f, L = this.leaf = {}; for (const t in lib) L[t] = leafLayout(t, lib);
    this.rows = Math.ceil(f.nNets / 256); this.data = new Uint8Array(this.rows * 256 * 2); this.level = new Float32Array(f.nNets); this.heat = new Float32Array(f.nNets); this.level[1] = 1; this.force = new Map();
    const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 256, this.rows, 0, gl.RG, gl.UNSIGNED_BYTE, this.data);
    let n = 0; D.nets.forEach((t) => { n += t.h.length + t.v.length; }); let s = new Float32Array(n * 4), u = new Uint32Array(n), i = 0;
    for (const t of D.nets) { const g = map[t.id]; for (const [a, y, b] of t.h) { s.set([a, y, b, y], i * 4); u[i++] = g; } for (const [x, a, b] of t.v) { s.set([x, a, x, b], i * 4); u[i++] = g | 1 << 20; } }
    this.upload('global', s, u);
    // Small parts are grouped into tiles, so that only the ones in view are drawn.
    const TX = this.TX = 18, TY = this.TY = 10, tiles = Array.from({ length: TX * TY }, () => []);
    D.at.forEach(([x, y], c) => tiles[Math.min(TY - 1, y * TY / D.H | 0) * TX + Math.min(TX - 1, x * TX / D.W | 0)].push(c));
    let ns = 0; design.cells.forEach((c) => { ns += L[c.type].seg.length; }); s = new Float32Array(ns * 4); u = new Uint32Array(ns); i = 0;
    const gs = new Float32Array(f.nGates * 4), gu = new Uint32Array(f.nGates), bs = new Float32Array(design.cells.length * 4), bu = new Uint32Array(design.cells.length); this.gateBox = new Float32Array(f.nGates * 4); this.slotOf = new Int32Array(f.nGates); this.cellSlot = new Int32Array(design.cells.length);
    let g = 0, b = 0; const gl0 = [], gg = [], gb = [];
    for (const list of tiles) {
      const a0 = i, g0 = g, b0 = b;
      for (const c of list) {
        const cell = design.cells[c], l = L[cell.type], [x, y] = D.at[c], nI = cell.in.length, net = (r) => (r < nI ? map[cell.in[r]] : nIn + first[c] + r - nI);
        for (const e of l.seg) { s[i * 4] = x + Math.min(e[0], e[2]); s[i * 4 + 1] = y + Math.min(e[1], e[3]); s[i * 4 + 2] = x + Math.max(e[0], e[2]); s[i * 4 + 3] = y + Math.max(e[1], e[3]); u[i++] = net(e[4]) | (e[0] === e[2] ? 1 << 20 : 0); }
        l.gates.forEach(([gx, gy], k) => { const q = [x + gx, y + gy, x + gx + 12 * l.kx, y + gy + 8 * l.ky], id = first[c] + k; gs.set(q, g * 4); this.gateBox.set(q, id * 4); this.slotOf[id] = g; gu[g++] = nIn + id; });
        bs.set([x, y, x + l.w, y + l.h], b * 4); this.cellSlot[c] = b; bu[b++] = map[cell.out[0]];
      }
      gl0.push([a0, i - a0]); gg.push([g0, g - g0]); gb.push([b0, b - b0]);
    }
    this.upload('leaf', s, u, gl0); this.upload('gates', gs, gu, gg); this.upload('parts', bs, bu, gb);
  }
  mark(name, slots) { const { gl } = this, s = this.sets[name], want = new Set(slots); let ch = false; for (let i = 0; i < s.n; i++) { const v = (s.info[i] & 0xfffff) | (want.has(i) ? 1 << 20 : 0); if (v !== s.info[i]) { s.info[i] = v; ch = true; } } if (ch) { gl.bindBuffer(gl.ARRAY_BUFFER, s.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.info); } }
  // Takes the newest values. Slow motion marks what just moved; fast motion blends, like an eye would.
  feed(u8, slow) { const { level, heat } = this, n = Math.min(level.length, u8.length); for (let i = 2; i < n; i++) { const v = u8[i] / 255; if (slow) { if (Math.abs(level[i] - v) > 0.5) heat[i] = 1; level[i] = v; } else { level[i] += (v - level[i]) * 0.45; heat[i] = 0; } } }
  cool(k) { const { heat } = this; for (let i = 0; i < heat.length; i++) if (heat[i] > 0.004) heat[i] *= k; else heat[i] = 0; }
  draw() {
    const { gl, canvas, cam, data, level, heat } = this, W = canvas.width, H = canvas.height, z = cam.s; this.force.forEach((v, n) => { level[n] = v; });
    for (let i = 0; i < level.length; i++) { data[i * 2] = level[i] * 255; data[i * 2 + 1] = heat[i] * 255; }
    gl.viewport(0, 0, W, H); const p = this.night ? [0.045, 0.02, 0.03] : [0.945, 0.957, 0.955]; gl.clearColor(...p, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, this.rows, gl.RG, gl.UNSIGNED_BYTE, data);
    gl.enable(gl.BLEND); const dpr = this.dpr || 1, css = z / dpr, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const film = () => (this.night ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA)), over = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const inside = sm(1.3, 3, css), vx0 = cam.x - W / 2 / z, vx1 = cam.x + W / 2 / z, vy0 = cam.y - H / 2 / z, vy1 = cam.y + H / 2 / z, { TX, TY, D } = this, shown = [];
    for (let t = 0; t < TX * TY; t++) { const x = (t % TX) * D.W / TX, y = (t / TX | 0) * D.H / TY; if (x < vx1 && x + D.W / TX + 40 > vx0 && y < vy1 && y + D.H / TY + 30 > vy0) shown.push(t); }
    const use = (q, set) => { gl.useProgram(q.p); gl.uniform3f(q.u.cam, cam.x, cam.y, z); gl.uniform2f(q.u.size, W, H); gl.uniform1i(q.u.live, 0); gl.uniform1f(q.u.night, this.night); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 0); this.cur = this.sets[set]; };
    const range = (o, n) => { if (!n) return; const s = this.cur; gl.bindBuffer(gl.ARRAY_BUFFER, s.a); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, o * 16); gl.vertexAttribDivisor(1, 1); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_INT, 4, o * 4); gl.vertexAttribDivisor(2, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
    const tiles = () => { let a = -1, n = 0; for (const t of shown) { const [o, k] = this.cur.groups[t]; if (!k) continue; if (a + n === o && a >= 0) n += k; else { if (n) range(a, n); a = o; n = k; } } if (n) range(a, n); };
    if (css > 900) return;
    over(); use(this.box, 'parts'); gl.uniform1f(this.box.u.gain, sm(0.5, 1.2, css)); gl.uniform1f(this.box.u.fillGain, 1 - sm(1.6, 4, css)); tiles();
    film(); use(this.wire, 'global'); gl.uniform1f(this.wire.u.halfW, 0.2); gl.uniform1f(this.wire.u.minPx, 1); gl.uniform1f(this.wire.u.gain, 1); gl.uniform1f(this.wire.u.floorA, 0.34); range(0, this.cur.n);
    if (inside > 0) {
      use(this.wire, 'leaf'); gl.uniform1f(this.wire.u.halfW, 0.085); gl.uniform1f(this.wire.u.minPx, 1); gl.uniform1f(this.wire.u.gain, inside); gl.uniform1f(this.wire.u.floorA, 0.3); tiles();
      over(); use(this.gate, 'gates'); gl.uniform1f(this.gate.u.gain, inside); gl.uniform1f(this.gate.u.clear, sm(16, 28, css)); tiles();
    }
  }
}
export { BOX };
