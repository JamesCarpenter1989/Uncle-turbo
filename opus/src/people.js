// people.js — everyone on the pavement, with bones. Movement is kept once for all of them, as how far each bone turns from rest, so any body can play it.
// They talk, eat, cook and stroll; when the tuk-tuk is about to run them over they leap clear, shake a fist at it and go back to what they were doing.
import * as THREE from 'three';
import * as S from './shaders.js';
import { TUK } from './drive.js';
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + (b - a) * Math.random();
const IDLE = { sit: 1, eat: 1 };
export class People {
  constructor({ scene, pack, tex, U, shared, road, world, fx, sound, walkers }) {
    Object.assign(this, { road, world, fx, sound, U, at_: {} }); const { J, get } = pack; this.group = new THREE.Group(); scene.add(this.group); this.t = 0; this.names = J.rig.names; const nb = (this.nb = this.names.length);
    this.clips = {}; for (const k in J.rig.clips) { const c = J.rig.clips[k], q = get(c.b), Q = new Float32Array(q.length); for (let i = 0; i < q.length; i++) Q[i] = q[i] / 32767; this.clips[k] = { ...c, q: Q, h: Float32Array.from(c.h) }; }
    this.head = this.names.indexOf('Head'); this.neck = this.names.indexOf('Neck'); this.par = J.rig.parent; this.kinds = {}; this.list = [];
    for (const c of J.cast) this.add(c.who, c.clip, c.m); for (const w of walkers) { const p = this.add(w.who, w.clip || 'walk', null); Object.assign(p, { walk: w, s: w.s, l: w.l, yaw0: 0, mode: 'walk' }); p.ph = Math.random(); }
    const N = (this.N = this.list.length + 1), W = nb * 3; this.bones = new Float32Array(W * N * 4); this.tex = new THREE.DataTexture(this.bones, W, N, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.env = { uEnvA: { value: null }, uEnvB: { value: null }, uEnvPA: { value: new V3() }, uEnvPB: { value: new V3() }, uEnvMix: { value: 0 } }; this.uB = { value: this.tex };
    for (const who of new Set(this.list.map((p) => p.who))) { const d = J.chars[who], n = this.list.filter((p) => p.who === who).length; this.kinds[who] = { lod: ['b', 'lo'].map((k) => this.mesh(pack, k === 'b' ? d : d.far, d, tex, U, shared, n)) }; }
    this.chars = {}; for (const who in J.chars) this.chars[who] = { J: Float32Array.from(J.chars[who].J), hz: J.chars[who].hz }; this.R = new Float32Array(nb * 9); this.isSp = this.names.map((n) => ({ Spine1: .6, Spine2: 1, Neck: .4, Head: .3, LeftShoulder: 1, RightShoulder: 1 })[n] || 0); this.A = new Float32Array(nb * 4); this.P = new Float32Array(nb * 3); this.frustum = new THREE.Frustum(); this.sph = new THREE.Sphere(); this.pm = new THREE.Matrix4(); for (const p of this.list) this.pose(p, 0);
  }
  add(who, clip, m) { const p = { who, clip, k: this.list.length, t: rnd(0, 6), seed: Math.random(), mode: 'idle', y: 0, lift: 0, yaw: 0, look: 0, a: { c: clip, t: rnd(0, 6) }, b: null, mix: 1, rate: rnd(.9, 1.1), seat: !!IDLE[clip], cool: 0 }; if (m) { p.x = m[9]; p.z = m[11]; p.s = p.s0 = this.road.s(p.x, p.z); p.l = p.l0 = this.road.l(p.x, p.z); p.y = m[10] - this.road.KH; p.y0 = p.y; p.yaw = p.yaw0 = Math.atan2(m[6], m[8]); p.inside = Math.abs(p.l) > this.road.edge; if (p.inside) p.y = m[10]; } this.list.push(p); return p; }
  mesh(pack, d, c, tex, U, shared, n) {
    const { get, J } = pack, [ps, nn, u, t, bi, bw] = d.b.map(get), k = d.sc / 65535, pos = new Float32Array(d.n * 3); for (let i = 0; i < d.n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = (ps[i * 4 + a] + 32768) * k + d.lo[a];
    const g = new THREE.InstancedBufferGeometry(), A = (a, s, z) => new THREE.BufferAttribute(a, s, z); g.setAttribute('position', A(pos, 3)); g.setAttribute('aN', A(new Int8Array(nn), 4, true)); g.setAttribute('aU', A(new Int16Array(u), 4, true)); g.setAttribute('aT', A(new Uint8Array(t), 4, true)); g.setAttribute('aB', A(new Uint8Array(bi), 4)); g.setAttribute('aW', A(new Uint8Array(bw), 4, true)); g.setIndex(A(new Uint16Array(get(d.i)), 1)); const row = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.PEOPLE_VS, fragmentShader: S.DYN_FS, defines: { CUT: 1 }, alphaToCoverage: true, side: THREE.DoubleSide, uniforms: { ...U, ...shared, ...this.env, uBones: this.uB, uLayer: { value: c.layer }, uUvs: { value: J.uvs.h }, uLamp: { value: 1 }, uSelf: { value: 0 }, uGain: { value: 1.2 }, uTint: { value: new THREE.Color(1, 1, 1) }, uKey: { value: new V3() }, uKeyD: { value: new V3(0, 1, 0) }, uShine: { value: 1 }, tA: { value: tex.people.a }, tN: { value: tex.people.n } } })); m.frustumCulled = false; m.renderOrder = 1; this.group.add(m); m.userData.row = row; return m;
  }
  play(p, c, mix = .22, t = 0) { if (p.a.c === c) return; p.b = p.a; p.a = { c, t }; p.mix = 0; p.mr = 1 / mix; }
  sample(out, st, w) { const c = this.clips[st.c], n = c.n, u = st.t / c.dur; let f = c.loop ? (u - Math.floor(u)) * n : clamp(u, 0, 1) * (n - 1); const i = Math.floor(f), j = c.loop ? (i + 1) % n : Math.min(i + 1, n - 1); f -= i; const nb = this.nb * 4, a = i * nb, b = j * nb, q = c.q; for (let e = 0; e < nb; e++) out[e] = (out[e] || 0) + w * (q[a + e] * (1 - f) + q[b + e] * f); for (let e = 0; e < 3; e++) this.hp[e] += w * (c.h[i * 3 + e] * (1 - f) + c.h[j * 3 + e] * f); }
  Jc(who) { return this.chars[who]; }
  /** bones of one person -> three texels a bone, straight into the world */
  pose(p, dt) {
    const nb = this.nb, A = this.A, P = this.P, par = this.par, d = this.Jc(p.who), J = d.J, hz = d.hz; if (p.b && p.mix < 1) { p.mix = Math.min(1, p.mix + dt * p.mr); if (p.mix >= 1) p.b = null; } A.fill(0); this.hp = [0, 0, 0]; const m = p.b ? p.mix * p.mix * (3 - 2 * p.mix) : 1; if (p.b) this.sample(A, p.b, 1 - m); // (every clip keeps its turns on the same side of the sphere, so a plain mix is safe)
    this.sample(A, p.a, m); const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), [wx, wy, wz] = [p.x, p.gy + p.y + p.lift, p.z], o = p.k * nb * 12, B = this.bones, br = Math.sin(this.t * 1.7 + p.seed * 9) * .012;
    for (let b = 0; b < nb; b++) {
      let x = A[b * 4], y = A[b * 4 + 1], z = A[b * 4 + 2], w = A[b * 4 + 3], l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1); x *= l; y *= l; z *= l; w *= l;
      if ((b === this.head || b === this.neck) && p.look) { const h = p.look * (b === this.head ? .5 : .25), s = Math.sin(h), c = Math.cos(h), X = c * x + s * z, Y = c * y + s * w, Z = c * z - s * x, Wq = c * w - s * y; x = X; y = Y; z = Z; w = Wq; }
      if (this.isSp[b]) { const s = br * this.isSp[b], X = x + s * w, Y = y - s * z, Z = z + s * y, Wq = w - s * x; x = X; y = Y; z = Z; w = Wq; }
      const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w), r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w), r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y), q = par[b]; let px, py, pz;
      if (q < 0) { px = J[0] + this.hp[0] * hz; py = J[1] + this.hp[1] * hz; pz = J[2] + this.hp[2] * hz; } else { const R = this.R, i = q * 9, dx = J[b * 3] - J[q * 3], dy = J[b * 3 + 1] - J[q * 3 + 1], dz = J[b * 3 + 2] - J[q * 3 + 2]; px = P[q * 3] + R[i] * dx + R[i + 1] * dy + R[i + 2] * dz; py = P[q * 3 + 1] + R[i + 3] * dx + R[i + 4] * dy + R[i + 5] * dz; pz = P[q * 3 + 2] + R[i + 6] * dx + R[i + 7] * dy + R[i + 8] * dz; }
      P[b * 3] = px; P[b * 3 + 1] = py; P[b * 3 + 2] = pz; const R = this.R, i = b * 9; R[i] = r00; R[i + 1] = r01; R[i + 2] = r02; R[i + 3] = r10; R[i + 4] = r11; R[i + 5] = r12; R[i + 6] = r20; R[i + 7] = r21; R[i + 8] = r22;
      const jx = J[b * 3], jy = J[b * 3 + 1], jz = J[b * 3 + 2], tx = px - (r00 * jx + r01 * jy + r02 * jz), ty = py - (r10 * jx + r11 * jy + r12 * jz), tz = pz - (r20 * jx + r21 * jy + r22 * jz), e = o + b * 12;
      B[e] = cy * r00 + sy * r20; B[e + 1] = cy * r01 + sy * r21; B[e + 2] = cy * r02 + sy * r22; B[e + 3] = cy * tx + sy * tz + wx; B[e + 4] = r10; B[e + 5] = r11; B[e + 6] = r12; B[e + 7] = ty + wy; B[e + 8] = -sy * r00 + cy * r20; B[e + 9] = -sy * r01 + cy * r21; B[e + 10] = -sy * r02 + cy * r22; B[e + 11] = -sy * tx + cy * tz + wz;
    }
  }
  // ---- what they do
  /** would the tuk-tuk hit somebody standing at (s, l) within the next `ahead` seconds? returns the time, or 0 */
  threat(D, s, l, ahead, pad = .30) { const [vs, vl] = D.vel(), sp = Math.hypot(vs, vl), ds = s - D.s, dl = l - D.l; if (sp < .8) return 0; const f = (ds * vs + dl * vl) / sp, g = Math.abs(-ds * vl + dl * vs) / sp, half = .68 + pad + Math.abs(D.beta) * .8; if (g > half || f < -1.2) return 0; const t = (f - 1.75) / sp; return t < ahead ? Math.max(t, .01) : 0; }
  clearAt(s, l, me) { const R = this.road; if (Math.abs(l) > R.edge - .20) return false; for (const b of this.solids) if (Math.abs(s - b.s) < b.hl + .26 && Math.abs(l - b.l) < b.hw + .26) return false; for (const p of this.list) if (p !== me && Math.abs(p.s - s) < .42 && Math.abs(p.l - l) < .42) return false; return true; }
  flee(p, D, t) {
    const R = this.road, [vs, vl] = D.vel(), sp = Math.hypot(vs, vl) || 1, us = vs / sp, ul = vl / sp; let best = null, bs = -1e9; const cand = []; for (const d of [1.15, 1.55, 2.1]) for (let a = 0; a < 12; a++) { const q = a * Math.PI / 6; cand.push([p.s + Math.cos(q) * d, p.l + Math.sin(q) * d]); } const w = R.edge - .21; cand.push([p.s, w * Math.sign(p.l)], [p.s + us * .8, w * Math.sign(p.l)], [p.s + us * 1.6, w * Math.sign(p.l)]);
    for (const [s, l] of cand) { if (!this.clearAt(s, l, p)) continue; const ds = s - D.s, dl = l - D.l, g = Math.abs(-ds * ul + dl * us), f = ds * us + dl * ul, dist = Math.hypot(s - p.s, l - p.l), road = Math.abs(l) < R.HR ? .9 : 0; const sc = Math.min(g, 1.75) * 3.2 - dist * .55 - road - (f < 1 ? .6 : 0) - (g < 1.02 ? 4 : 0) + Math.random() * .3; if (sc > bs) { bs = sc; best = [s, l]; } }
    if (!best) best = [p.s + us * 1.2, clamp(p.l + (Math.sign(-(p.s - D.s) * ul + (p.l - D.l) * us) || 1) * 1.2, -w, w)];
    p.mode = 'leap'; p.wasSeated = p.seat && !p.up; p.up = true; p.from = [p.s, p.l, p.y]; p.to = best; p.lt = 0; p.dur = clamp(t * .8, .26, .55); p.pre = clamp(t * .25, .02, .10); p.arc = rnd(.38, .62); p.look = 0; this.play(p, 'leap', .07, .10); p.a.t = .10; this.sound.yelp(p, clamp(1.4 - Math.abs(p.s - D.s) / 14, .3, 1)); p.leaps = (p.leaps || 0) + 1;
    const ds = p.to[0] - p.s, dl = p.to[1] - p.l; p.face = this.worldYaw(p.s, ds * .5 - us * .6, dl * .5 - ul * .6);
  }
  worldYaw(s, ds, dl) { const a = s / this.road.R, x = -ds * Math.sin(a) + dl * Math.cos(a), z = -(ds * Math.cos(a) + dl * Math.sin(a)); return Math.atan2(x, z); }
  step(dt, D, cam) {
    this.t += dt; const R = this.road; this.cam = cam; for (const p of this.list) this.think(p, dt, D);
    // whatever else happens, nobody is ever inside the tuk-tuk
    const [fs, fl] = D.fwd(), w = R.edge - .19, C = TUK.circles.map(([o, r]) => [D.s + fs * o, D.l + fl * o, r + .20]), deep = (s, l) => { let m = 0; for (const c of C) m = Math.max(m, c[2] - Math.hypot(s - c[0], l - c[1])); return m; }; this.touch = 0;
    for (const p of this.list) {
      if (p.inside || p.ghost || Math.abs(p.s - D.s) > 3 || Math.abs(p.l - D.l) > 3) continue; const d0 = deep(p.s, p.l); if (d0 <= 0) continue; this.touch = Math.max(this.touch, d0); let s = p.s, l = p.l;
      for (let i = 0; i < 4 && deep(s, l) > .001; i++) for (const c of C) { const x = s - c[0], y = l - c[1], d = Math.hypot(x, y) || .01, o = c[2] - d; if (o > 0) { s += x / d * o; l = clamp(l + y / d * o, -w, w); } }
      if (deep(s, l) > .02) { let bd = 9; for (let r = .15; r < 3.2 && bd > 8; r += .15) for (let k = 0; k < 20; k++) { const q = k * Math.PI / 10, a = p.s + Math.cos(q) * r, b = p.l + Math.sin(q) * r; if (Math.abs(b) <= w && deep(a, b) <= 0) { const e = Math.abs(a - s) + Math.abs(b - l); if (e < bd) { bd = e; s = a; l = b; } } } } // shut in against a wall: the nearest free spot, in front, behind or on the other side
      const ds = s - p.s, dl = l - p.l; p.s = s; p.l = l; if (p.mode === 'leap') { p.from[0] += ds; p.from[1] += dl; p.to[0] += ds; p.to[1] = clamp(p.to[1] + dl, -w, w); } else if (p.cool <= 0) this.flee(p, D, .1);
    }
    for (const p of this.list) { R.at(p.s, p.l, 0, this.at_); p.x = this.at_.x; p.z = this.at_.z; p.gy = p.inside ? 0 : R.y(p.l); }
  }
  think(p, dt, D) {
    p.cool -= dt; p.a.t += dt * (p.rate || 1) * (p.speed || 1); if (p.b) p.b.t += dt; if (p.mode === 'ride') return; const R = this.road; const sees = Math.abs(p.s - D.s) < 16 && !p.inside && p.mode !== 'leap' && !p.ghost;
    if (sees && p.cool <= 0) { const t = this.threat(D, p.s, p.l, p.mode === 'walk' ? .85 : .72); if (t) { this.flee(p, D, t); return; } }
    if (p.mode === 'leap') { p.lt += dt; const u = clamp((p.lt - p.pre) / p.dur, 0, 1), e = u * (2 - u) * .35 + u * .65; p.s = p.from[0] + (p.to[0] - p.from[0]) * e; p.l = p.from[1] + (p.to[1] - p.from[1]) * e; p.y = p.from[2] * (1 - u); p.lift = 4 * u * (1 - u) * p.arc; p.yaw += wrap(p.face - p.yaw) * Math.min(1, dt * 9); if (p.lt > 1.0) { p.mode = 'fist'; p.lift = 0; p.y = 0; p.rt = rnd(2, 3.6); p.cool = .25; p.angry = Math.random(); this.play(p, p.angry < .55 ? 'fist' : p.angry < .8 ? 'laugh' : 'look', .3); } return; }
    if (p.mode === 'fist') { p.rt -= dt; const d = this.worldYaw(p.s, D.s - p.s, D.l - p.l); p.yaw += clamp(wrap(d - p.yaw), -4 * dt, 4 * dt); if (p.rt < 0) { p.mode = p.walk ? 'back' : 'home'; this.play(p, 'stand', .35); } return; }
    if (p.mode === 'home' || p.mode === 'back') { const ts = p.mode === 'home' ? p.s0 : p.s, tl = p.mode === 'home' ? p.l0 : p.walk.l, ds = ts - p.s, dl = tl - p.l, d = Math.hypot(ds, dl); if (p.mode === 'home' && this.blocked(p)) { p.speed = 1; this.play(p, 'look', .4); if (!this.seen(p) && Math.abs(p.s - D.s) > 25) this.settle(p); return; }
      if (d < .06) { this.settle(p); return; } if (p.a.c !== 'walk') this.play(p, 'walk', .3); const v = Math.min(1.1, d * 3 + .15) * Math.min(1, (p.a.t || 0) * 2 + .2); let ms = ds / d, ml = dl / d; for (const b of this.solids) { const x = p.s - b.s, y = p.l - b.l; if (Math.abs(x) < b.hl + .5 && Math.abs(y) < b.hw + .4) { ms += Math.sign(x) * .8; ml += Math.sign(y) * .8; } } const k = Math.hypot(ms, ml) || 1; p.s += ms / k * v * dt; p.l += ml / k * v * dt; p.speed = v / 1.05; const yw = this.worldYaw(p.s, ms, ml); p.yaw += clamp(wrap(yw - p.yaw), -5 * dt, 5 * dt); return; }
    if (p.mode === 'walk') { const w = p.walk; w.d = p.s > 122 ? -1 : p.s < -30 ? 1 : w.d; p.s += w.v * w.d * dt; p.l += (w.l - p.l) * Math.min(1, dt * .8); const c = this.clips[p.a.c]; p.speed = 1; p.rate = c.stride ? w.v * c.dur / (c.stride * this.Jc(p.who).hz * 1.18) : 1; const yw = this.worldYaw(p.s, w.d, 0); p.yaw += clamp(wrap(yw - p.yaw), -3 * dt, 3 * dt); return; }
    p.speed = 1; p.yaw += clamp(wrap(p.yaw0 - p.yaw), -3 * dt, 3 * dt); // the head follows a tuk-tuk that comes close
    const near = Math.hypot(p.s - D.s, p.l - D.l), a = wrap(this.worldYaw(p.s, D.s - p.s, D.l - p.l) - p.yaw), want = near < 11 && Math.abs(a) < 1.9 && Math.abs(D.v) > 1.5 && p.seed > .25 ? clamp(a, -1.15, 1.15) : 0; p.look += (want - p.look) * Math.min(1, dt * 4);
  }
  /** is my stool still where I left it? */
  blocked(p) { if (!p.seat) return false; if (!p.stool) p.stool = this.things.loose.filter((i) => /stool|table/.test(i.nm) && Math.hypot(i.s0 - p.s0, i.l0 - p.l0) < .9); return p.stool.some((i) => i.on); }
  settle(p) { p.lift = 0; p.up = false; p.speed = 1; p.rate = rnd(.9, 1.1); if (p.walk) { p.mode = 'walk'; this.play(p, p.clip, .3); return; } p.mode = 'idle'; p.s = p.s0; p.l = p.l0; p.y = p.y0; p.yaw = this.seen(p) ? p.yaw : p.yaw0; this.play(p, p.clip, .45, rnd(0, 5)); }
  seen(p) { return p.vis || (this.cam && Math.hypot(this.cam.position.x - p.x, this.cam.position.z - p.z) < 6); }
  /** which of them to draw from here, and how finely; poses are worked out only for those */
  draw(cam, mirror, near, dt) {
    if (!mirror) { this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm); } for (const k in this.kinds) for (const m of this.kinds[k].lod) m.geometry.instanceCount = 0; let moved = false;
    for (const p of this.list) { this.sph.center.set(p.x, .95, p.z); this.sph.radius = 1.35; const d = Math.hypot(cam.position.x - p.x, cam.position.z - p.z); if (!mirror) { p.vis = d < 85 && !p.hide && this.frustum.intersectsSphere(this.sph); p.due = (p.due || 0) + dt; if (p.vis && (d < 30 || p.mode === 'leap' || p.due > .07 || !p.drawn)) { this.pose(p, p.due); p.due = 0; moved = p.drawn = true; } }
      if (mirror ? !(p.vis && d < 45) : !p.vis) continue; const m = this.kinds[p.who].lod[!mirror && d < 7 * near ? 0 : 1], g = m.geometry; m.userData.row.array[g.instanceCount++] = p.k; }
    for (const k in this.kinds) for (const m of this.kinds[k].lod) { m.visible = m.geometry.instanceCount > 0; if (m.visible) m.userData.row.needsUpdate = true; } if (moved) this.tex.needsUpdate = true;
  }
  shade() { for (const p of this.list) { if (!p.vis || p.ghost || p.inside) continue; const g = p.gy, h = p.lift + p.y * (p.seat && !p.up ? 0 : 1); this.fx.shadow(p.x, g, p.z, .21 + h * .15, .19 + h * .15, p.yaw, .85 / (1 + h * 2.2)); } }
}
