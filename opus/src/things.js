// things.js — everything the tuk-tuk can run into, by weight. Loose things tumble as rigid boxes, motorbikes go over and slide, cars take a shunt
// and slide on their tyres, poles, carts and walls stand. All of it lives in the baked street until it is touched, and goes back when nobody is looking.
import * as THREE from 'three';
import * as S from './shaders.js';
import { TUK } from './drive.js';
const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q4 = THREE.Quaternion, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + (b - a) * Math.random();
const A = new V3(), B = new V3(), C = new V3(), D3 = new V3(), one = new V3(1, 1, 1), qq = new Q4(), mm = new M4(), UP = new V3(0, 1, 0), P0 = { x: 0, y: 0, z: 0 };
// a motorbike touches the ground at its tyres, bars, pegs, exhaust, mirrors and tail: that is what it slides on
const BIKE = [[0, 0, -.62], [0, 0, .60], [.30, .98, -.32], [-.30, .98, -.32], [.22, .25, -.06], [-.22, .25, -.06], [.15, .34, .85], [-.12, .60, .9], [.27, 1.22, -.36], [-.27, 1.22, -.36], [.04, .30, -.91], [0, .30, .89]];
export class Things {
  constructor({ scene, world, tex, J, road, shared, sound, fx, U }) {
    Object.assign(this, { scene, world, tex, J, road, shared, sound, fx, U }); this.awake = []; this.solids = []; this.cars = []; this.movers = []; this.shake = new V3(); this.jolt = 0; this.tilt = 0; this.kick = 0; this.log = []; this.t = 0; this.near = [];
    for (const it of world.items) this.adopt(it);
    for (const { kind, m } of world.solids) { const s = road.s(m[9], m[11]), l = road.l(m[9], m[11]); this.solids.push(kind === 'pole' ? { kind, s, l, hl: .17, hw: .17, r: 1 } : { kind, s, l, hl: 1.05, hw: .46 }); }
    this.items = world.items; this.cars = this.items.filter((i) => i.kind === 'car'); this.loose = this.items.filter((i) => i.kind !== 'car'); this.prewarm();
  }
  /** where a thing stands, how big it is, and the corners it can rest on */
  adopt(it) {
    const m = it.mx, T = this.world.types[it.nm]; it.M0 = new M4().set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1); it.sc = Math.hypot(m[0], m[1], m[2]); it.away = false; it.lo = T.lo; it.hi = T.hi;
    it.M0.decompose(it.p0 = new V3(), it.q0 = new Q4(), A); it.s0 = this.road.s(it.p0.x, it.p0.z); it.l0 = this.road.l(it.p0.x, it.p0.z); it.p = it.p0.clone(); it.q = it.q0.clone(); it.v = new V3(); it.w = new V3(); it.s = it.s0; it.l = it.l0; it.on = false;
    const lo = new V3(...T.lo).multiplyScalar(it.sc), hi = new V3(...T.hi).multiplyScalar(it.sc); it.com = new V3().addVectors(lo, hi).multiplyScalar(.5); if (it.kind === 'bike') it.com.set(0, .42, 0); if (it.snd === 'table') it.com.y = .5;
    const h = (it.half = new V3().subVectors(hi, lo).multiplyScalar(.5)); it.r = it.kind === 'bike' ? .40 : Math.max(.13, Math.min(h.x, h.z)); it.top = it.p0.y + hi.y;
    let pts = []; if (it.kind === 'bike') pts = BIKE.map((q) => new V3(...q)); else if (it.round) for (const y of [lo.y, hi.y]) for (let i = 0; i < 8; i++) pts.push(new V3(it.com.x + h.x * Math.cos(i * Math.PI / 4), y, it.com.z + h.z * Math.sin(i * Math.PI / 4))); else for (let i = 0; i < 8; i++) pts.push(new V3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z)); it.pts = pts.map((q) => q.sub(it.com));
    const X = it.kind === 'bike' ? [.62, .75, .30] : [(h.y * h.y + h.z * h.z) / 3, (h.x * h.x + h.z * h.z) / 3, (h.x * h.x + h.y * h.y) / 3]; it.iI = new V3(...X.map((x) => 1 / Math.max(x, .004))); // per kilogram
    if (it.kind === 'car') { const f = new V3(0, 0, -1).applyQuaternion(it.q0); it.h0 = Math.atan2(-f.x, -f.z); Object.assign(it, { h: it.h0 - it.s0 / this.road.R, vs: 0, vl: 0, wh: 0, roll: 0, rv: 0, pitch: 0, pv: 0 }); }
  }
  // ---- drawing: a thing that has been touched becomes a mesh of its own
  dress(it) {
    if (it.mesh) { this.scene.add(it.mesh); return; } const T = this.world.types[it.nm], w = this.world, U = w.U, env = w.probesOf(), grp = (it.mesh = new THREE.Group()); it.env = env; it.uM = { value: new M4() }; it.uX = { value: new M4() }; it.uMoved = { value: 0 };
    const mk = (geo, g, uM, uM0, tint) => { const t = { v: this.tex.world, p: this.tex.props }[g]; let mat;
      if (g === 's') mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.DSIGN_VS, fragmentShader: S.SIGN_FS, uniforms: { ...U, ...env, uM, tA: { value: this.tex.signs.a }, uUvs: { value: this.J.uvs.s } } });
      else if (g === 'g') mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.GLASS_VS, fragmentShader: S.GLASS_FS, defines: { DYN: 1 }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, ...env, uM } });
      else mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.ITEM_VS, fragmentShader: S.STATIC_FS, defines: { DETAIL: 1 }, uniforms: { ...U, ...env, ...this.shared, uM, uM0, uMoved: it.uMoved, uItint: { value: tint }, tA: { value: t.a }, tN: { value: t.n }, uUvs: { value: this.J.uvs[g] } } });
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = g === 'g' ? 5 : 0; grp.add(m); };
    const geo = new THREE.BufferGeometry(); for (const k in T.at) geo.setAttribute(k, T.at[k]); geo.setIndex(T.ix); geo.setAttribute('aI', new THREE.BufferAttribute(it.light, 4, true)); mk(geo, T.g, it.uM, { value: it.M0 }, new THREE.Color(...it.t));
    for (const { g, l } of it.extra) { const [p, nn, u, , x] = l.d, k = l.sc / 65535, pos = new Float32Array(l.n * 3), lay = new Uint8Array(l.n); for (let i = 0; i < l.n; i++) { for (let c = 0; c < 3; c++) pos[i * 3 + c] = (p[i * 4 + c] + 32768) * k + l.lo[c]; lay[i] = p[i * 4 + 3]; } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(pos, 3)); e.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(nn), 4, true)); e.setAttribute('aU', new THREE.BufferAttribute(new Int16Array(u), 4, true)); e.setAttribute('aL', new THREE.BufferAttribute(lay, 1)); e.setIndex(new THREE.BufferAttribute(new Uint32Array(l.i), 1)); mk(e, g, it.uX, null, null); }
    it.M0i = new M4().copy(it.M0).invert(); this.scene.add(grp);
  }
  /** build one of each program before the first crash, so that nothing hitches when it comes */
  prewarm() { const it = this.loose[0], c = this.cars.find((x) => x.extra.length); this.warm = [it, c].filter(Boolean); for (const x of this.warm) { this.dress(x); this.show(x); x.mesh.scale.setScalar(1); } }
  warmed() { for (const x of this.warm) this.scene.remove(x.mesh); this.warm = []; }
  show(it) { if (!it.mesh) return; if (it.kind === 'car') { const r = this.road; r.at(it.s, it.l, it.p0.y + .02 * 0, A); qq.setFromEuler(new THREE.Euler(it.pitch, it.s / r.R + it.h, it.roll, 'YXZ')); it.uM.value.compose(A, qq, B.setScalar(it.sc)); } else { A.copy(it.com).applyQuaternion(it.q); it.uM.value.compose(B.copy(it.p).sub(A), it.q, C.setScalar(it.sc)); } it.uX.value.multiplyMatrices(it.uM.value, it.M0i); }
  wake(it) {
    if (it.on) return; it.on = true; it.rest = 0; it.hidden = 0; it.gone = 0; this.dress(it); this.world.swap(it, true); if (it.kind !== 'car') { it.p.copy(it.com).applyQuaternion(it.q0).add(it.p0); it.q.copy(it.q0); it.v.set(0, 0, 0); it.w.set(0, 0, 0); } this.show(it); this.awake.push(it);
    if (it.kind === 'loose' && it.snd !== 'table') for (const o of this.loose) if (!o.on && o.kind === 'loose' && Math.abs(o.s0 - it.s0) < .5 && Math.abs(o.l0 - it.l0) < .4 && o.p0.y > it.p0.y + .05) { this.wake(o); o.v.set(rnd(-.4, .4), 0, rnd(-.4, .4)); } // whatever was stacked on it
  }
  sleep(it) { it.on = false; this.scene.remove(it.mesh); this.world.swap(it, false); it.uMoved.value = 0; it.s = it.s0; it.l = it.l0; it.p.copy(it.p0); it.q.copy(it.q0); if (it.kind === 'car') { it.h = it.h0 - it.s0 / this.road.R; it.vs = it.vl = it.wh = it.roll = it.pitch = it.rv = it.pv = 0; } }
  note(kind, it, f, D) { this.log.push({ t: this.t, kind, what: it && (it.nm || it.kind), f }); if (this.log.length > 200) this.log.shift(); }
  // ---- the tuk-tuk against everything, once per step
  collide(D, dt, I) {
    this.D = D; this.t += dt; const R = this.road, [fs, fl] = D.fwd(), sp = Math.abs(D.v), cs = TUK.circles.map(([o, r]) => [D.s + fs * (o - 0), D.l + fl * o, r, o]);
    // walls: the shop fronts
    const lim = R.edge - .36; for (const c of cs) { const o = Math.abs(c[1]) + c[2] - lim; if (o > 0) this.stand(D, 0, -Math.sign(c[1]), o, c, dt, 'wall'); }
    for (const b of this.solids) { if (Math.abs(b.s - D.s) > 3.4 || Math.abs(b.l - D.l) > 3) continue; for (const c of cs) { const n = this.gap(c, b.s, b.l, b.hl, b.hw, 0, b.r); if (n) this.stand(D, n[0], n[1], n[2], c, dt, b.kind); } }
    // cars, parked and moving
    for (const b of this.carList()) { if (Math.abs(b.s - D.s) > 5 || Math.abs(b.l - D.l) > 4) continue; for (const c of cs) { const n = this.gap(c, b.s, b.l, b.hl, b.hw, b.h, 0); if (n) this.shunt(D, b, n, c, dt); } }
    // loose things and motorbikes give way at once
    for (const it of this.loose) { if (Math.abs(it.s - D.s) > 2.6 || Math.abs(it.l - D.l) > 2.6) continue; this.shove(D, it, cs, sp, dt); }
    for (const m of this.movers) if (m.it.kind === 'bike' && m.live && Math.abs(m.it.s - D.s) < 3) this.shove(D, m.it, cs, sp, dt);
  }
  /** circle c against a box turned by h (or an upright post): [normal s, normal l, depth, arm] */
  gap(c, s, l, hl, hw, h, round) {
    let x = c[0] - s, y = c[1] - l; if (round) { const d = Math.hypot(x, y), o = c[2] + hl - d; return o > 0 ? [x / (d || 1), y / (d || 1), o] : null; } const k = Math.cos(h), q = -Math.sin(h), u = x * k + y * q, w = -x * q + y * k, pu = clamp(u, -hl, hl), pw = clamp(w, -hw, hw); let du = u - pu, dw = w - pw, d = Math.hypot(du, dw), o;
    if (d > 1e-6) { o = c[2] - d; if (o <= 0) return null; du /= d; dw /= d; } else { const eu = hl - Math.abs(u), ew = hw - Math.abs(w); if (eu < ew) { du = Math.sign(u) || 1; dw = 0; o = c[2] + eu; } else { du = 0; dw = Math.sign(w) || 1; o = c[2] + ew; } } return [du * k - dw * q, du * q + dw * k, o, pu, pw];
  }
  /** something that stands: stop, or scrape along it when the angle is shallow */
  stand(D, ns, nl, pen, c, dt, kind) {
    const v0 = D.v, r = D.rel(), fs = Math.cos(r), fl = -Math.sin(r), face = -(fs * ns + fl * nl) * Math.sign(D.v || 1), J = D.knock(ns, nl, Math.min(pen, .5), [0, 0], 0, .10), hit = J * TUK.im; D.solid = 1;
    // which way round is free: along the face, whichever is nearer to where we point; in the open, towards the middle of the road
    const tan = fs * -nl + fl * ns; const ts = -nl * Math.sign(tan || 1), tl = ns * Math.sign(tan || 1), turn = Math.atan2(-(fs * tl - fl * ts), fs * ts + fl * tl); D.free = Math.abs(tan) > .12 ? Math.sign(turn) || 1 : Math.sign(D.l) || 1;
    if (face > .02 && face < .82 && sp(D) > .4) { D.h += clamp(clamp(turn, -1, 1) * dt * 8, -3.6 * dt, 3.6 * dt); D.v *= 1 - dt * (.25 + face); }
    if (hit > 1.1) { this.bang(D, kind === 'wall' ? 'wall' : kind, clamp(hit / 9, 0, 1), ns, nl, c); this.note(kind, null, hit); if (kind === 'cart') this.sound.play('pans', clamp(hit / 8, .2, 1)); if (hit > 3) this.fx.sparks(this.world3(c[0] - ns * c[2], c[1] - nl * c[2], .5), 6 + hit * 2, [ns * 2, nl * 2]); }
    else if (sp(D) > 1.5) { D.scrape = Math.max(D.scrape, clamp(sp(D) / 9, .15, 1)); if (Math.random() < sp(D) * dt * 5) this.fx.sparks(this.world3(c[0] - ns * c[2], c[1] - nl * c[2], .45), 2, [ns, nl]); }
    function sp(d) { return Math.abs(d.v); }
  }
  world3(s, l, y) { const v = new V3(); return this.road.at(s, l, y + this.road.y(l), v); }
  bang(D, snd, f, ns, nl, c) { D.hit = Math.max(D.hit, f); this.sound.hit(snd, f); this.jolt = Math.max(this.jolt, f); this.road.at(D.s, D.l, 0, A); this.road.at(D.s + ns, D.l + nl, 0, B); this.shake.addScaledVector(B.sub(A), .22 * f + .02); this.tilt += (c ? Math.sign(c[1] - D.l || 1) : 1) * .012 * f; buzz(f); D.pv -= f * .9; D.rv += (nl || .3) * f * .6; }
  carList() { this.near.length = 0; for (const c of this.cars) this.near.push(c); for (const m of this.movers) if (m.it.kind === 'car' && m.live) this.near.push(m.it); return this.near; }
  /** car against tuk-tuk: momentum changes hands, both slide */
  shunt(D, b, n, c, dt) {
    const [ns, nl, pen] = n, im2 = 1 / b.m, arm = (c[0] - D.s) * nl - (c[1] - D.l) * ns, J = D.knock(ns, nl, pen, [b.vs, b.vl], im2, .22, -arm); if (J > 0) {
      const f = J * TUK.im; if (!b.mover && !b.on && f > .5) this.wake(b); if (b.on || b.mover) { b.vs -= ns * J * im2; b.vl -= nl * J * im2; const px = c[0] - ns * c[2] - b.s, py = c[1] - nl * c[2] - b.l, tq = -(px * nl - py * ns) * J; b.wh = clamp(b.wh - tq * im2 / (b.hl * b.hl * .42 + .35), -1.6, 1.6); const k = Math.cos(b.h), q = -Math.sin(b.h); b.pv += (ns * k + nl * q) * f * .05; b.rv += (-ns * q + nl * k) * f * .07; b.shunted = 1; }
      if (f > .8) { this.bang(D, b.tuk ? 'tuk' : 'car', clamp(f / 8, 0, 1), ns, nl, c); this.note('car', b, f); if (b.mover) this.sound.later('horn', .35, 1); if (f > 2.5) this.fx.sparks(this.world3(c[0] - ns * c[2], c[1] - nl * c[2], .5), 5 + f, [ns * 2, nl * 2]); } else D.scrape = Math.max(D.scrape, clamp(Math.abs(D.v) / 9, 0, .7));
      const r = D.rel(), fs = Math.cos(r), fl = -Math.sin(r), tan = fs * -nl + fl * ns, face = -(fs * ns + fl * nl); if (face > .02 && face < .82) { const ts = -nl * Math.sign(tan), tl = ns * Math.sign(tan), turn = Math.atan2(-(fs * tl - fl * ts), fs * ts + fl * tl); D.h += clamp(clamp(turn, -1, 1) * dt * 8, -3.6 * dt, 3.6 * dt); }
    }
    if (b.on || b.mover) { const sh = im2 / (im2 + TUK.im); b.s -= ns * pen * sh; b.l -= nl * pen * sh; } if (Math.abs(D.v) < 1.8) { D.solid = 1; D.free = Math.sign(b.l - D.l) || 1; }
  }
  /** loose things and motorbikes: out of the way, and a little speed for the trouble */
  shove(D, it, cs, sp, dt) {
    const bike = it.kind === 'bike', y = it.on ? it.p.y : it.p0.y + it.com.y; if (it.on && y - it.half.y > D.y + 1.1) return; if (it.on) { it.s = this.road.s(it.p.x, it.p.z); it.l = this.road.l(it.p.x, it.p.z); }
    let best = null; if (bike) { A.set(0, 0, -1).applyQuaternion(it.on ? it.q : it.q0); const a = Math.atan2(-A.x, -A.z) - it.s / this.road.R, flat = it.on && Math.abs(B.set(0, 1, 0).applyQuaternion(it.q).y) < .5; for (const c of cs) { const n = this.gap(c, it.s, it.l, Math.hypot(A.x, A.z) > .5 ? .88 : .4, flat ? .48 : .26, a, 0); if (n && (!best || n[2] > best[0][2])) best = [n, c]; } } else for (const c of cs) { const n = this.gap(c, it.s, it.l, it.r, it.r, 0, 1); if (n && (!best || n[2] > best[0][2])) best = [n, c]; }
    if (!best) return; const [n, c] = best; let ns = -n[0], nl = -n[1]; const [vs, vl] = D.vel(), [fs, fl] = D.fwd(), u = vs * ns + vl * nl; if (!it.on) { if (sp < .35 && u < .3) { D.knock(n[0], n[1], n[2], [0, 0], 0, 0); return; } if (it.moving) it.moving(); this.wake(it); if (it.moving) this.dir(it.s, it.l, 1, 0, it.v).multiplyScalar(it.vel); }
    // straight on the nose: send it to the side it is already on
    const side = (it.s - D.s) * -fl + (it.l - D.l) * fs, sd = Math.abs(side) > .03 ? Math.sign(side) : it.bias || (it.bias = Math.random() < .5 ? -1 : 1), front = ns * fs + nl * fl; if (front > .5) { ns += -fl * sd * .55; nl += fs * sd * .55; const k = Math.hypot(ns, nl); ns /= k; nl /= k; }
    const v3 = this.dir(it.s, it.l, ns, nl, A), vrel = Math.max(0, vs * ns + vl * nl) - it.v.dot(v3), first = !(it.hitT > this.t - .5); // out of our way by as much as we overlap
    it.p.addScaledVector(v3, Math.min(n[2], .25 + sp * dt)); if (vrel <= .05) return; const f = clamp(vrel / 11, 0, 1), up = bike ? .15 + f * .35 : (.9 + f * 2.6) * rnd(.7, 1.2) / (1 + it.m * .02), out = bike ? Math.min(vrel * 1.12, 10.5) : Math.min(vrel * rnd(1.08, 1.32) / (1 + it.m * .004), 12.5);
    it.v.addScaledVector(v3, out); if (first) { it.v.y += up; const ax = C.crossVectors(UP, v3); if (bike) { /* over on its side, away from the blow */ const F = B.set(0, 0, -1).applyQuaternion(it.q); F.y = 0; F.normalize(); const c = F.x * v3.z - F.z * v3.x, sg = Math.abs(c) > .2 ? Math.sign(c) : -sd; it.w.set(F.x, 0, F.z).multiplyScalar(-sg * (2.0 + f * 1.4)); it.w.y = rnd(-.8, .8) * (1 + f) + sd * f * .8; } else it.w.addScaledVector(ax, clamp(out / Math.max(it.half.y, .16), 0, 16) * rnd(.4, .9)).add(B.set(rnd(-4, 4), rnd(-5, 5), rnd(-4, 4)).multiplyScalar(f)); }
    it.rest = 0; it.uMoved.value = Math.max(it.uMoved.value, .02);
    if (first) { it.hitT = this.t; const lose = bike ? clamp(vrel * .085, .1, .95) : Math.min(.10 + it.m * .02, .5) * f; const was = D.v; D.v = Math.sign(was) * Math.max(Math.abs(was) - lose, Math.abs(was) * (bike ? .88 : .95)); if (bike) D.kh = clamp(D.kh - Math.sign(side || 1) * f * .16, -.3, .3); this.note(it.kind, it, lose); D.hit = Math.max(D.hit, bike ? .45 * f : .12 * f); this.jolt = Math.max(this.jolt, bike ? .42 * f + .06 : .10 * f); this.shake.addScaledVector(v3, -(bike ? .06 : .015) * f); D.rv += (bike ? .30 : .06) * f * Math.sign(side || 1); buzz(bike ? .3 + f * .3 : .12 * f + .04); this.sound.hit(it.snd, .25 + .75 * f); if (bike && f > .15) { this.fx.sparks(B.copy(it.p), 8 + f * 16, [ns * vrel * .4, nl * vrel * .4]); if (it.fallen) it.fallen(D); } }
  }
  /** a direction in (s, l) as a world vector */
  dir(s, l, ns, nl, out) { const a = s / this.road.R; return out.set(-ns * Math.sin(a) + nl * Math.cos(a), 0, -(ns * Math.cos(a) + nl * Math.sin(a))); }
  kerb(f) { this.sound.hit('kerb', clamp(.3 + f * .15, 0, 1)); this.jolt = Math.max(this.jolt, .18); buzz(.2); }
  // ---- everything that is loose at the moment
  step(dt, cam) {
    const n = Math.max(1, Math.ceil(dt * 120 - .01)), h = dt / n; for (const it of this.awake) if (it.kind === 'car') this.carStep(it, dt); else if (it.rest < .6) for (let i = 0; i < n; i++) this.body(it, h);
    for (const it of this.awake) { if (it.kind !== 'car') { it.s = this.road.s(it.p.x, it.p.z); it.l = this.road.l(it.p.x, it.p.z); const mv = Math.min(1, it.p.distanceTo(D3.copy(it.com).applyQuaternion(it.q0).add(it.p0)) * 1.2 + (1 - Math.abs(it.q.dot(it.q0))) * 4); it.uMoved.value = Math.max(it.uMoved.value, mv); if (it.rest < .6) this.bump(it); } else it.uMoved.value = clamp((Math.abs(it.s - it.s0) + Math.abs(it.l - it.l0)) * .5, 0, 1); this.show(it); }
    this.jolt *= Math.exp(-dt * 7); this.shake.multiplyScalar(Math.exp(-dt * 11)); this.tilt *= Math.exp(-dt * 8); this.tidy(dt, cam);
  }
  /** one loose thing knocks into the next */
  bump(it) {
    const sp = Math.hypot(it.v.x, it.v.z); if (sp < .9) return; for (const o of this.loose) { if (o === it || Math.abs(o.s - it.s) > 1.6 || Math.abs(o.l - it.l) > 1.6) continue; const op = o.on ? o.p : A.copy(o.com).applyQuaternion(o.q0).add(o.p0), bikes = o.kind === 'bike' && it.kind === 'bike', d = Math.hypot(op.x - it.p.x, op.z - it.p.z), reach = bikes ? .82 : (o.r + it.r) * .9; if (d > reach || Math.abs(op.y - it.p.y) > o.half.y + it.half.y) continue; const nx = (op.x - it.p.x) / (d || 1), nz = (op.z - it.p.z) / (d || 1), vr = (it.v.x - o.v.x) * nx + (it.v.z - o.v.z) * nz; if (vr < .5 || (!o.on && it.m * vr < o.m * .35)) continue; if (!o.on) this.wake(o); const j = 1.25 * vr / (1 / it.m + 1 / o.m); it.v.x -= nx * j / it.m; it.v.z -= nz * j / it.m; o.v.x += nx * j / o.m; o.v.z += nz * j / o.m; o.rest = 0; o.w.add(C.set(nz, 0, -nx).multiplyScalar(vr * (bikes ? .5 : 1.8))); o.uMoved.value = .05; this.sound.hit(o.snd, clamp(vr / 9, .1, .6)); }
  }
  /** a rigid box on the ground: gravity, corners that bounce and rub, walls */
  body(it, h) {
    const R = this.road, bike = it.kind === 'bike'; it.v.y -= 9.8 * h; it.p.addScaledVector(it.v, h); const w = it.w, cap = bike ? 4.6 : 22; if (bike && it.v.y > .7) it.v.y = .7; const wl = w.length(); if (wl > cap) w.multiplyScalar(cap / wl); if (wl > 1e-4) { qq.setFromAxisAngle(A.copy(w).normalize(), Math.min(wl, 22) * h); it.q.premultiply(qq).normalize(); } w.multiplyScalar(1 - .25 * h);
    let deep = 0, hits = 0, imp = 0; const im = 1, e = bike ? .12 : it.snd === 'soft' ? .02 : .30, mu = bike ? .34 : it.snd === 'soft' ? .7 : .42;
    for (const q of it.pts) {
      const r = A.copy(q).applyQuaternion(it.q), x = it.p.x + r.x, y = it.p.y + r.y, z = it.p.z + r.z; if (y > .3) continue; const l = R.l(x, z), g = R.y(l), pen = g - y; if (pen <= 0) continue; if (pen > .09 && Math.abs(l) > R.HR && Math.abs(R.l(it.p.x, it.p.z)) < R.HR) { const n = this.dir(it.s, l, 0, -Math.sign(l), B), vn = it.v.dot(n); if (vn < 0) it.v.addScaledVector(n, -1.3 * vn); it.p.addScaledVector(n, .01); continue; } // the kerb stops it
      deep = Math.max(deep, pen); hits++; const vx = it.v.x + w.y * r.z - w.z * r.y, vy = it.v.y + w.z * r.x - w.x * r.z, vz = it.v.z + w.x * r.y - w.y * r.x;
      const ang = (nx, ny, nz) => { const t = B.set(r.y * nz - r.z * ny, r.z * nx - r.x * nz, r.x * ny - r.y * nx); qq.copy(it.q).conjugate(); t.applyQuaternion(qq); t.multiply(it.iI).applyQuaternion(it.q); return t; };
      if (vy < 0) { const t = ang(0, 1, 0), k = im + (t.z * r.x - t.x * r.z), j = -(1 + (vy < -.7 ? e : 0)) * vy / k; it.v.y += j; w.addScaledVector(t, j); imp = Math.max(imp, -vy); const vt = Math.hypot(vx, vz); if (vt > 1e-3) { const tx = vx / vt, tz = vz / vt, u = ang(tx, 0, tz), kt = im + (u.y * r.z - u.z * r.y) * tx + (u.x * r.y - u.y * r.x) * tz, jt = Math.min(mu * j + mu * 9.8 * h * .5, vt / Math.max(kt, .2)); it.v.x -= tx * jt; it.v.z -= tz * jt; w.addScaledVector(u, -jt); } }
    }
    if (deep > 0) it.p.y += deep * .5; const l = R.l(it.p.x, it.p.z), lim = R.edge - .10 - Math.min(it.r, .4); if (Math.abs(l) > lim) { const n = this.dir(it.s, l, 0, -Math.sign(l), B), vn = it.v.dot(n); if (vn < 0) { it.v.addScaledVector(n, -1.35 * vn); if (vn < -2) this.sound.hit(it.snd, clamp(-vn / 10, .1, .5)); } it.p.addScaledVector(n, Math.abs(l) - lim); }
    if (hits) { const sl = Math.hypot(it.v.x, it.v.z); if (imp > 1.3 && this.t - (it.clunk || 0) > .12) { it.clunk = this.t; this.sound.hit(it.snd, clamp(imp / 9, .05, .5)); } if (bike && sl > 1.2) { this.sound.grind = Math.max(this.sound.grind || 0, clamp(sl / 7, 0, 1)); if (Math.random() < sl * h * 6) this.fx.sparks(C.set(it.p.x + rnd(-.3, .3), R.y(l) + .04, it.p.z + rnd(-.3, .3)), 2, null, it.v); if (Math.random() < h * sl * 5) this.fx.splash(C.set(it.p.x, R.y(l) + .05, it.p.z), it.v, .5); }
      if (sl < .16 && w.length() < .5 && Math.abs(it.v.y) < .35) { it.rest += h; it.v.multiplyScalar(.9); w.multiplyScalar(.86); } else it.rest = 0; }
  }
  /** a shoved car: tyres drag it to a stop, the body rocks */
  carStep(b, dt) { const k = Math.cos(b.h), q = -Math.sin(b.h); let f = b.vs * k + b.vl * q, r = -b.vs * q + b.vl * k; const dr = (v, a) => Math.sign(v) * Math.max(0, Math.abs(v) - a * dt); f = dr(f, b.mover ? .2 : 3.4); r = dr(r, 6.8); b.wh = dr(b.wh, 3.2) * Math.exp(-dt * 1.2); b.vs = f * k - r * q; b.vl = f * q + r * k; b.s += b.vs * dt; b.l += b.vl * dt; b.h += b.wh * dt; const L = this.road.HR - b.hw * Math.abs(k) - b.hl * Math.abs(q) + .1; if (Math.abs(b.l) > L) { if (b.vl * b.l > 0) { if (Math.abs(b.vl) > 1) this.sound.hit('kerb', .4); b.vl *= -.2; } b.l = Math.sign(b.l) * Math.max(L, Math.abs(b.l) - 2 * dt); } this.rock(b, dt); }
  rock(b, dt) { b.rv += (-b.roll * 90 - b.rv * 7) * dt; b.roll = clamp(b.roll + b.rv * dt, -.09, .09); b.pv += (-b.pitch * 90 - b.pv * 7) * dt; b.pitch = clamp(b.pitch + b.pv * dt, -.07, .07); }
  /** put things back once nobody can see it happen */
  tidy(dt, cam) { if (!cam) return; mm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const fr = (this.fr = this.fr || new THREE.Frustum()); fr.setFromProjectionMatrix(mm); const sph = (this.sph = this.sph || new THREE.Sphere()), seen = (p, r) => { sph.center.copy(p); sph.radius = r; const d = cam.position.distanceTo(p); return d < 7 || (d < 75 && fr.intersectsSphere(sph)); };
    for (let i = this.awake.length - 1; i >= 0; i--) { const it = this.awake[i], r = it.kind === 'car' ? 3 : 1.4; if (it.mover) continue; if (it.kind === 'car') this.road.at(it.s, it.l, .6, D3); else D3.copy(it.p); if (seen(D3, r) || seen(it.p0, r) || it.hold) { it.hidden = 0; continue; } it.hidden += dt; if (it.hidden > 1.5) { this.sleep(it); this.awake.splice(i, 1); } } }
}
const buzz = (f) => { const t = performance.now(); if (f < .05 || t < (buzz.t || 0) || !navigator.vibrate || !buzz.ok) return; buzz.t = t + 90; try { navigator.vibrate(f > .55 ? [Math.round(30 + 60 * f), 30, 25] : Math.round(8 + 55 * f)); } catch (e) { /* not here */ } };
export const allowBuzz = () => (buzz.ok = true);
