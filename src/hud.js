// hud.js — STAGE 4: the HUD. All DOM (index.html has the elements and the look); no game rules in here.
//   top left    POS (stage 5) · TIME · BEST            top centre   track name, progress bar with the checkpoints, score + combo
//   top right   PAUSE, minimap                         bottom       speed, the YABA meter and the pills in the pocket
//   popups      bonuses, pickups, crashes (pop())      sheets       finish, pause + settings
//
//   const hud = createHud({ track, traffic, settings, yaba, score });
//   hud.frame(dt, s)            s = { kmh, time, progress, cp, mode, state }   (text only changes when the value does)
//   hud.pop(event)              a score / pickup / crash event from score.js / yaba.js
//   hud.map(ctrl, loc)          redraw the minimap (main.js calls it every 3rd frame)
//   hud.finish(data) / hud.pause(on) / hud.reset(mode) / hud.records(best, bestScore)
// STAGE 5: POS n/6, position popups, the rivals on the minimap, their name tags + speech bubbles over the 3D view,
//   the starting-grid card (hud.grid(order) / hud.gridFade()), the finishing order on the finish sheet.
import { PLAYER, ORDINAL } from './roster.js';
const $ = (id) => document.getElementById(id);
export const fmtTime = (t, dp = 2) => { const m = Math.floor(t / 60), sec = t - m * 60; return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(dp); };
const num = (n) => Math.round(n).toLocaleString('en-US');

// what each bonus is called: [Thai, English, css class]
const NAMES = {
  near: ['เฉียดฉิว!', 'NEAR MISS', 'near'], twoWheel: ['สองล้อ!', 'TWO WHEELS', ''], drift: ['ดริฟท์!', 'DRIFT', ''],
  red: ['ฝ่าไฟแดง', 'RAN A RED!', 'red'], pill: ['ยาบ้า!', 'YABA RUSH', 'pill'], clean: ['ขับเนียน', 'CLEAN SECTION', 'clean'],
  full: ['กระเป๋าเต็ม', 'POCKET FULL', 'pickup'], ram: ['ชนแหลก!', 'RAM', 'ram'],
};

export function createHud({ settings }) {
  // (stage 6: what the HUD shows of a track is set by setTrack(): the HUD itself is made once)
  let track = null, traffic = null, yaba = null, score = null, rivals = null;
  let cps = [], lines = [], fin = { x: 0, z: 0 }, tags = [], desc = null, extraEls = [];
  const el = {};
  for (const id of ['timer', 'best', 'bestFree', 'pos', 'progFill', 'progDot', 'prog', 'score', 'combo', 'comboBar', 'comboFill', 'pops', 'stunt', 'kmh', 'speedFill', 'yabaFill', 'yabaLbl', 'pips', 'btnYaba', 'yabaN',
    'fxBoost', 'fxDown', 'tags', 'gridCard', 'gridRow', 'finOrder', 'finTitle', 'finish', 'finTime', 'finScore', 'finBest', 'finBestScore', 'finBreak', 'pause', 'map', 'hint', 'records', 'trackName', 'lap', 'lapCell', 'lapBanner', 'finLaps']) el[id] = $(id);
  const body = document.body;
  const pips = [...el.pips.children];
  /** A new track (and the traffic, pills, score and rivals that go with it): the progress bar, the minimap, the name tags. */
  const setTrack = (o) => {
    ({ track, traffic, yaba, score, rivals } = o); desc = track.desc;
    for (const e of extraEls) e.remove();
    extraEls = [];
    // ---- progress bar: a tick per checkpoint, each shortcut's stretch marked underneath, a chequered end ----
    cps = track.checkpoints.map((c) => {
      const i = document.createElement('i'); i.style.left = ((c.s - track.sStart) / track.raceLen * 100).toFixed(2) + '%';
      if (c.finish) i.className = 'fin'; else if (c.line) i.className = 'lapline';
      el.prog.insertBefore(i, el.progDot); extraEls.push(i); return i;
    });
    api.cps = cps;
    for (let lap = 0; lap < track.laps; lap++) for (const q of track.shortcuts) {
      const i = document.createElement('i'); i.className = 'soi'; i.title = q.def.label || q.path.name;
      i.style.left = ((q.sIn - track.sStart + lap * track.lapLen) / track.raceLen * 100).toFixed(2) + '%'; i.style.width = ((q.sOut - q.sIn) / track.raceLen * 100).toFixed(2) + '%';
      el.prog.insertBefore(i, el.progDot); extraEls.push(i);
    }
    body.classList.toggle('laps', track.laps > 1);
    // ---- minimap lines ----
    lines = track.paths.map((p) => {
      const step = p.kind === 'ring' ? 2 : 6, pts = [];
      for (let i = 0; i <= p.n; i += step) pts.push(p.px[i], p.pz[i]);
      if ((p.n % step) !== 0) pts.push(p.px[p.n], p.pz[p.n]);
      return { pts, kind: p.kind, w: p.kind === 'main' ? (track.opp ? 9 : 7) : p.kind === 'soi' ? 4 : p.kind === 'ring' ? 5 : 3.5 };
    });
    fin = track.main.at(track.sFinish, {});
    // ---- a name tag over each rival (+ a speech bubble now and then), moved with transforms only ----
    tags = rivals ? rivals.list.map((r) => {
      const d = document.createElement('div'); d.className = 'tag'; d.style.setProperty('--c', r.def.css);
      const b = document.createElement('b'); b.textContent = r.def.name; d.appendChild(b);
      const say = document.createElement('i'); d.appendChild(say);
      el.tags.appendChild(d); extraEls.push(d);
      return { r, d, say, on: false, x: -1, y: -1, k: -1, line: null };
    }) : [];
    shown.lap = '';
  };

  // ---- minimap: heading-up, the route within ~150 m, shortcuts in green, pills pink, traffic as small dots ----
  const mc = el.map.getContext('2d'), MS = el.map.width, MR = 150, MK = MS / 2 / MR;
  const drawMap = (ctrl) => {
    const px = ctrl.x, pz = ctrl.z, h = ctrl.heading, c = Math.cos(h), s = Math.sin(h), R2 = (MR + 30) * (MR + 30);
    mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, MS, MS);
    // world -> map: the tuk-tuk a little below the centre, its nose up
    mc.setTransform(MK * c, -MK * s, MK * s, MK * c, MS / 2 - MK * (px * c + pz * s), MS * 0.62 - MK * (-px * s + pz * c));
    mc.lineCap = mc.lineJoin = 'round';
    for (const pass of [0, 1]) for (const L of lines) {
      const a = L.pts; let open = false;
      mc.beginPath();
      for (let i = 0; i < a.length; i += 2) {
        const dx = a[i] - px, dz = a[i + 1] - pz;
        if (dx * dx + dz * dz > R2) { open = false; continue; }
        if (open) mc.lineTo(a[i], a[i + 1]); else { mc.moveTo(a[i], a[i + 1]); open = true; }
      }
      if (pass === 0) { mc.strokeStyle = 'rgba(8,4,24,.9)'; mc.lineWidth = L.w * 2.6; }
      else { mc.strokeStyle = L.kind === 'main' ? '#ffcf3a' : L.kind === 'soi' ? '#3dff8a' : L.kind === 'ring' ? '#ffb3d6' : '#8a7ab8'; mc.lineWidth = L.w; }
      mc.stroke();
    }
    const dot = (x, z, r, col) => { const dx = x - px, dz = z - pz; if (dx * dx + dz * dz > R2) return; mc.fillStyle = col; mc.beginPath(); mc.arc(x, z, r, 0, 6.283); mc.fill(); };
    dot(fin.x, fin.z, 8, '#ffffff');
    for (const X of traffic.crossings) if (X.red) { const o = track.main.at(X.zs, _o); dot(o.x, o.z, 6.5, '#ff2e50'); }
    const pool = traffic.pool;
    for (let i = 0; i < pool.length; i++) { const v = pool[i]; if (v.active) dot(v.x, v.z, v.kind === 'bike' ? 3 : v.kind === 'bus' ? 5.5 : 4.2, v.crashT > 0 ? '#ff8a00' : '#d9fbff'); }
    for (const p of yaba.pills) if (p.on) dot(p.x, p.z, 5.5, '#ff2e88');
    if (rivals) for (const r of rivals.list) if (r.active) { dot(r.x, r.z, 8.6, '#07051a'); dot(r.x, r.z, 6.4, r.crashT > 0 ? '#ffffff' : r.def.css); } // the rivals, in their colours
    // the tuk-tuk: an arrow, always pointing up
    mc.setTransform(1, 0, 0, 1, MS / 2, MS * 0.62);
    mc.fillStyle = '#19e3ff'; mc.strokeStyle = '#07051a'; mc.lineWidth = 2.5;
    mc.beginPath(); mc.moveTo(0, -15); mc.lineTo(10, 11); mc.lineTo(0, 5); mc.lineTo(-10, 11); mc.closePath(); mc.stroke(); mc.fill();
  };
  const _o = {};

  // ---- popups (v1.0): a queue. Two on the screen at most, stacked at the upper left; a repeat of one that is showing (or
  // waiting) is merged into it ("NEAR MISS ×3", the points added up); each lives about a second. ----
  const POP = { max: 2, life: 1100, again: 850, queue: 4 };
  const live = [], waiting = [];
  const paint = (o) => {
    const d = o.d; d.textContent = '';
    const sp = document.createElement('span'); sp.textContent = o.th; d.appendChild(sp);
    d.appendChild(document.createTextNode(o.en));
    if (o.n > 1) { const u = document.createElement('u'); u.textContent = '×' + o.n; d.appendChild(u); }
    if (o.pts) { const b = document.createElement('b'); b.textContent = '+' + num(o.pts) + (o.mult > 1 ? ' x' + o.mult : ''); d.appendChild(b); }
  };
  const drop = (o) => {
    clearTimeout(o.t); clearTimeout(o.t2); o.d.remove();
    const i = live.indexOf(o); if (i >= 0) live.splice(i, 1);
    while (live.length < POP.max && waiting.length) show(waiting.shift());
  };
  const arm = (o, ms) => { clearTimeout(o.t); o.t = setTimeout(() => { o.d.classList.add('out'); o.t2 = setTimeout(() => drop(o), 230); }, ms); };
  const show = (o) => {
    o.d = document.createElement('div'); o.d.className = 'pop ' + o.cls;
    paint(o); el.pops.appendChild(o.d); live.push(o); arm(o, POP.life);
  };
  const push = (cls, th, en, pts, mult, key = cls + '|' + en) => {
    const same = (q) => q.key === key;
    let o = live.find((q) => same(q) && !q.d.classList.contains('out'));
    if (o) { // on the screen already: count it in, and keep it a little longer
      o.n++; o.pts += pts || 0; o.mult = Math.max(o.mult, mult || 1); o.en = en; paint(o);
      o.d.classList.remove('again'); void o.d.offsetWidth; o.d.classList.add('again'); arm(o, POP.again);
      return o;
    }
    o = waiting.find(same);
    if (o) { o.n++; o.pts += pts || 0; o.mult = Math.max(o.mult, mult || 1); o.en = en; return o; }
    o = { key, cls, th, en, pts: pts || 0, mult: mult || 1, n: 1, d: null, t: 0, t2: 0 };
    if (live.length < POP.max) show(o);
    else { waiting.push(o); if (waiting.length > POP.queue) waiting.shift(); } // (a long backlog is old news: the oldest goes)
    return o;
  };
  const clearPops = () => { for (const o of live) { clearTimeout(o.t); clearTimeout(o.t2); o.d.remove(); } live.length = 0; waiting.length = 0; };

  const chip = (def, n, you) => {
    const d = document.createElement('div'); d.className = 'chip' + (you ? ' you' : ''); d.style.setProperty('--c', def.css);
    const b = document.createElement('b'); b.textContent = n; d.appendChild(b);
    const t = document.createElement('span'); t.textContent = def.name; d.appendChild(t);
    const s = document.createElement('small'); s.textContent = you ? 'YOU · คุณ' : def.th; d.appendChild(s);
    return d;
  };
  let vw = window.innerWidth, vh = window.innerHeight;
  window.addEventListener('resize', () => { vw = window.innerWidth; vh = window.innerHeight; });

  const shown = { pos: '', kmh: -1, t: '', p: -1, score: -1, mult: 0, count: -1, cp: -1, lbl: '', stunt: '', cls: '', ready: null, sp: -1, yb: -1, cb: -1 };
  let scoreShown = 0, stuntHold = 0;
  const api = {
    el, cps, setTrack, POP, get pops() { return { live: live.map((o) => o.d.textContent), waiting: waiting.length }; },
    reset(mode) {
      clearPops();
      scoreShown = 0; shown.score = -1; shown.cp = -1; shown.t = ''; shown.p = -1; shown.pos = ''; el.pos.textContent = '—';
      for (const t of tags) { t.on = false; t.line = null; t.d.classList.remove('on', 'say'); }
      el.gridCard.classList.remove('show'); el.lapBanner.classList.remove('show');
      for (const c of cps) c.classList.remove('done');
      el.stunt.classList.remove('show'); shown.stunt = '';
      el.hint.textContent = settings.steer === 'halves' ? '◀ HOLD LEFT  ·  HOLD RIGHT ▶' : '◀ ▶ STEER · slide up to DRIFT · tap YABA to boost';
      el.hint.classList.remove('gone');
      el.trackName.textContent = mode === 'free' ? 'FREE DRIVE · ' + desc.place + ' · ' + desc.thai : desc.name + ' · ' + desc.place;
    },
    records(best, bestScore, bestFree, bestPos) {
      el.best.textContent = best ? fmtTime(best) : '—';
      el.bestFree.textContent = bestFree ? num(bestFree) : '—';
      el.records.textContent = best ? 'BEST ' + fmtTime(best) + (bestPos ? '  ·  ' + ORDINAL[bestPos - 1] : '') + (bestScore ? '  ·  ' + num(bestScore) + ' PTS' : '') : '';
    },
    /** One event from score.js / yaba.js / main.js. */
    pop(e) {
      if (e.type === 'score') {
        const n = NAMES[e.kind] || ['', e.kind.toUpperCase(), ''];
        let en = n[1];
        if (e.kind === 'near') en = e.headOn ? 'HEAD-ON MISS!' : (e.close ? 'SUPER CLOSE!' : n[1]) + (e.cut ? ' + CUT UP' : '');
        if (e.secs) en += ' ' + e.secs.toFixed(1) + 's';
        push(n[2], n[0], en, e.pts, e.mult, e.secs ? e.kind + '|' + en : e.kind + (e.headOn ? '|h' : ''));
      } else if (e.type === 'pickup') push('pickup', 'เก็บยา!', 'YABA +1', 0, 1);
      else if (e.type === 'full') push('pickup', NAMES.full[0], NAMES.full[1], e.pts, e.mult);
      else if (e.type === 'crash') push('crash', 'โอ๊ย!', e.lost ? 'CRASH · COMBO LOST' : 'CRASH', 0, 1, 'crash');
      else if (e.type === 'rammed') push('red', 'โดนชน!', 'RAMMED!', 0, 1, 'rammed');
      else if (e.type === 'boostEnd') push('down', 'ยาหมด…', e.len > 3.2 ? 'BIG COMEDOWN' : 'COMEDOWN', 0, 1);
      else if (e.type === 'pos') push(e.d > 0 ? 'posup' : 'posdown', (e.d > 0 ? '+' : '−') + Math.abs(e.d) + (e.d > 0 ? ' แซง!' : ' โดนแซง!'), (e.d > 0 ? 'OVERTAKE' : 'OVERTAKEN') + ' · ' + ORDINAL[e.pos - 1], 0, 1);
      else if (e.type === 'text') push(e.cls || '', e.th || '', e.en || '', e.pts || 0, e.mult || 1);
    },
    /** Lap races (stage 6b): over the line. The lap just done and its time; FINAL LAP when the last one starts. */
    lap(n, laps, t, rec, done) {
      const b = el.lapBanner, last = n === laps - 1;
      b.firstChild.textContent = done ? '' : last ? 'รอบสุดท้าย! · FINAL LAP' : 'รอบ ' + (n + 1) + '/' + laps + ' · LAP ' + (n + 1);
      b.lastChild.textContent = 'LAP ' + n + '  ' + fmtTime(t) + (rec ? '  ·  สถิติรอบ! BEST LAP' : '');
      b.classList.toggle('final', last && !done); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    },
    /** The starting grid: order = [{ def, you }] from pole to last. A compact list at the left; main.js takes it away before 3-2-1. */
    grid(order) {
      el.gridRow.textContent = '';
      order.forEach((o, i) => el.gridRow.appendChild(chip(o.def, i + 1, o.you)));
      el.gridCard.classList.add('show');
    },
    gridHide() { el.gridCard.classList.remove('show'); },
    frame(dt, s) {
      if (s.mode === 'race') { const ps = s.pos ? s.pos + '/6' : '—'; if (ps !== shown.pos) { shown.pos = ps; el.pos.textContent = ps; } }
      if (s.mode === 'race' && track.laps > 1) { const lp = Math.max(1, Math.min(track.laps, (s.lap || 0) + 1)) + '/' + track.laps; if (lp !== shown.lap) { shown.lap = lp; el.lap.textContent = lp; } } // lap races (stage 6b on)
      for (let i = 0; i < tags.length; i++) { // name tags follow the rivals (rivals.js worked out where on the screen)
        const t = tags[i], g = t.r.tag;
        let on = g.show && (s.state === 'racing' || s.state === 'countdown' || s.state === 'finished');
        // (a tag that would sit on top of a nearer rival's tag is left out: the pack stays readable)
        if (on && !t.r.say) for (let j = 0; j < tags.length; j++) { const o = tags[j].r.tag; if (j !== i && o.show && o.d < g.d && Math.abs(o.x - g.x) * 0.5 * vw < 70 && Math.abs(o.y - g.y) * 0.5 * vh < 20) { on = false; break; } }
        if (on !== t.on) { t.on = on; t.d.classList.toggle('on', on); }
        if (!on) continue;
        const x = Math.round((g.x * 0.5 + 0.5) * vw), y = Math.round((0.5 - g.y * 0.5) * vh), k = Math.round(g.k * 20) / 20;
        if (x !== t.x || y !== t.y || k !== t.k) { t.x = x; t.y = y; t.k = k; t.d.style.opacity = k < 0.75 ? 0.7 : 1; t.d.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-100%) scale(' + k + ')'; }
        const line = t.r.say;
        if (line !== t.line) { t.line = line; t.d.classList.toggle('say', !!line); if (line) t.say.textContent = line[0] + ' · ' + line[1]; }
      }
      const kmh = Math.round(s.kmh);
      if (kmh !== shown.kmh) { shown.kmh = kmh; el.kmh.textContent = kmh; }
      const sp = Math.round(Math.min(1, s.kmh / 165) * 100);
      if (sp !== shown.sp) { shown.sp = sp; el.speedFill.style.transform = 'scaleX(' + sp / 100 + ')'; }
      if (s.mode === 'race') {
        const t = fmtTime(s.time, 1); // tenths are enough while driving
        if (t !== shown.t) { shown.t = t; el.timer.textContent = t; }
        const pr = Math.round(s.progress * 400);
        if (pr !== shown.p) { shown.p = pr; el.progFill.style.width = pr / 4 + '%'; el.progDot.style.left = pr / 4 + '%'; }
        if (s.cp !== shown.cp) { shown.cp = s.cp; cps.forEach((c, i) => c.classList.toggle('done', i < s.cp)); }
      }
      // score counts up to its value
      if (scoreShown !== score.points) { const d = score.points - scoreShown; scoreShown = Math.abs(d) < 10 ? score.points : scoreShown + d * Math.min(1, dt * 9); }
      const sc = Math.round(scoreShown / 10) * 10;
      if (sc !== shown.score) { shown.score = sc; el.score.textContent = num(sc); }
      if (score.mult !== shown.mult) {
        const up = score.mult > shown.mult; shown.mult = score.mult;
        el.combo.textContent = 'x' + score.mult; el.combo.classList.toggle('on', score.mult > 1); el.comboBar.classList.toggle('on', score.mult > 1);
        if (up && score.mult > 1) { el.combo.classList.remove('bump'); void el.combo.offsetWidth; el.combo.classList.add('bump'); }
      }
      if (score.mult > 1) { const cb = Math.round(score.comboLeft / score.RULES.comboTime * 50); if (cb !== shown.cb) { shown.cb = cb; el.comboFill.style.transform = 'scaleX(' + cb / 50 + ')'; } }
      // the bonus being built (two wheels / drift), or OOPS
      const b = score.building, text = s.oops ? 'โอ๊ย! · OOPS' : b ? (b.kind === 'twoWheel' ? 'สองล้อ · TWO WHEELS ' : 'ดริฟท์ · DRIFT ') + b.secs.toFixed(1) + 's' : '';
      if (text) { stuntHold = 0.4; if (text !== shown.stunt) { shown.stunt = text; el.stunt.textContent = text; el.stunt.classList.add('show'); } }
      else if (shown.stunt && (stuntHold -= dt) <= 0) { shown.stunt = ''; el.stunt.classList.remove('show'); }
      // yaba: pills, meter, state
      if (yaba.count !== shown.count) {
        shown.count = yaba.count; el.yabaN.textContent = '×' + yaba.count;
        pips.forEach((p, i) => p.classList.toggle('on', i < yaba.count)); el.btnYaba.classList.toggle('empty', yaba.count === 0);
      }
      const ready = yaba.count > 0 && yaba.state !== 'boost';
      if (ready !== shown.ready) { shown.ready = ready; el.btnYaba.classList.toggle('ready', ready); }
      const cls = yaba.state === 'boost' ? 'boost' : yaba.state === 'down' ? 'down' : '';
      if (cls !== shown.cls) {
        body.classList.remove('boost', 'down'); if (cls) body.classList.add(cls); shown.cls = cls;
        const lbl = cls === 'boost' ? 'BOOST! · พุ่ง!' : cls === 'down' ? 'COMEDOWN · ยาหมด' : 'YABA · ยาบ้า';
        el.yabaLbl.textContent = lbl;
      }
      const yb = yaba.state === 'off' ? 0 : Math.round(Math.max(0, yaba.left / yaba.total) * 100);
      if (yb !== shown.yb) { shown.yb = yb; el.yabaFill.style.transform = 'scaleX(' + yb / 100 + ')'; }
      if (s.lowfx) { const fb = Math.round(yaba.boost * 20), fd = Math.round(yaba.down * 20); if (fb !== shown.fb) { shown.fb = fb; el.fxBoost.style.opacity = fb / 20; } if (fd !== shown.fd) { shown.fd = fd; el.fxDown.style.opacity = fd / 20; } }
    },
    map: drawMap,
    finish(d) {
      el.finTitle.textContent = d.pos ? ['ชนะเลิศ! · WINNER!', 'ที่ 2 · 2ND PLACE', 'ที่ 3 · 3RD PLACE', 'ที่ 4 · 4TH', 'ที่ 5 · 5TH', 'ที่ 6 · LAST'][d.pos - 1] : 'เส้นชัย! · FINISH';
      el.finOrder.textContent = '';
      for (const o of d.order || []) { // the finishing order: place, colour, name, time (~ = still out on the road: the time they are on for)
        const li = document.createElement('li'), def = o.you ? PLAYER : o.def; li.className = (o.you ? 'you ' : '') + 'p' + o.pos; li.style.setProperty('--c', def.css);
        const n = document.createElement('b'); n.textContent = o.pos; li.appendChild(n);
        const nm = document.createElement('span'); nm.textContent = def.name; const th = document.createElement('small'); th.textContent = def.th; nm.appendChild(th); li.appendChild(nm);
        const t = document.createElement('em'); t.textContent = (o.est ? '~' : '') + fmtTime(o.time); li.appendChild(t);
        el.finOrder.appendChild(li);
      }
      el.finTime.textContent = fmtTime(d.time);
      el.finScore.textContent = num(d.total);
      el.finBest.textContent = d.recTime ? 'สถิติใหม่! · NEW BEST' : 'BEST ' + fmtTime(d.best);
      el.finBest.classList.toggle('rec', d.recTime);
      el.finBestScore.textContent = d.recScore ? 'สถิติใหม่! · NEW BEST' : 'BEST ' + num(d.bestScore);
      el.finBestScore.classList.toggle('rec', d.recScore);
      const c = d.counts, parts = ['STYLE ' + num(d.points), 'TIME ' + num(d.timeBonus)];
      if (d.pos) parts.push(ORDINAL[d.pos - 1] + ' PLACE ' + num(d.posBonus));
      if (d.bestPos) parts.push('BEST FINISH ' + ORDINAL[d.bestPos - 1] + (d.recPos ? ' · NEW!' : ''));
      const tally = [['near', 'NEAR MISS'], ['red', 'REDS RUN'], ['clean', 'CLEAN'], ['drift', 'DRIFTS'], ['twoWheel', 'TWO WHEELS'], ['pill', 'PILLS'], ['ram', 'RAMS']].filter(([k]) => c[k]).map(([k, n]) => n + ' ×' + c[k]);
      el.finBreak.textContent = parts.join('  +  ') + (tally.length ? '   ·   ' + tally.join(' · ') : '') + (d.crashes ? '   ·   CRASHES ×' + d.crashes : '');
      el.finLaps.textContent = d.laps && d.laps.length > 1 ? 'LAPS · รอบ  ' + d.laps.map((t) => fmtTime(t)).join(' · ') + '\nBEST LAP · รอบดีสุด  ' + fmtTime(d.bestLap) + (d.recLap ? ' · สถิติใหม่! NEW' : '') : '';
      el.finish.classList.add('show'); body.classList.add('over');
    },
    hideFinish() { el.finish.classList.remove('show'); body.classList.remove('over'); },
    pause(on) { el.pause.classList.toggle('show', on); body.classList.toggle('paused', on); },
  };

  // ---- settings panel: every control carries data-set = the setting's name ----
  const reflect = () => {
    for (const seg of document.querySelectorAll('.seg[data-set]')) for (const b of seg.children) b.classList.toggle('on', String(seg.dataset.set === 'quality' ? settings.tier : settings[seg.dataset.set]) === b.dataset.v);
    for (const r of document.querySelectorAll('input[data-set]')) r.value = settings[r.dataset.set];
    body.classList.toggle('halves', settings.steer === 'halves');
    document.documentElement.style.setProperty('--bs', settings.size);
    document.documentElement.style.setProperty('--bo', settings.opacity);
  };
  for (const seg of document.querySelectorAll('.seg[data-set]')) for (const b of seg.children) {
    b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); const v = b.dataset.v; settings.set(seg.dataset.set, v === 'true' ? true : v === 'false' ? false : v); if (api.onClick) api.onClick(); });
  }
  for (const r of document.querySelectorAll('input[data-set]')) { r.addEventListener('input', () => settings.set(r.dataset.set, parseFloat(r.value))); r.addEventListener('change', () => r.blur()); }
  settings.on(reflect);
  reflect();
  return api;
}
