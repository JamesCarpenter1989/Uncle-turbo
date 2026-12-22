// textures.js — every texture in the game is painted with canvas-2D at load
// time (no image downloads). Three atlases keep material/draw-call count low:
//
//   facade atlas (4096x2048): 15 shophouse facades (512x1024 each) + 1 "misc"
//                             slot holding a white swatch, pavement, plain wall.
//   sign atlas   (2048x2048): projecting neon signs + small decals (number
//                             plates, TAXI-METER, bus board, gate plaque).
//   glow atlas   (512x128):   soft additive sprites used for fake reflections.
//
// Lighting is painted INTO the facades (dark at the top, lit by shop light
// lower down), which is why the city can use an unlit material.
import * as THREE from 'three';
import { rng, pick } from './kit.js';

// One font stack for mixed Thai / Chinese / Latin sign text. Kanit and
// Noto Sans TC come from Google Fonts (see index.html); the rest are fallbacks.
const FONT = (px, w = 900) =>
  `${w} ${px}px Kanit, "Noto Sans TC", "Noto Sans Thai", "Noto Sans CJK TC", "Noto Sans CJK SC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

/** Text used on canvases, so main.js can ask the browser to load those glyphs first. */
export const FONT_PROBE_CJK = '大金行燕窩中藥海鲜興茶麵和記酒家藥旅社唐人街';
export const FONT_PROBE_THAI = 'ทองรังนกขายยาร้านบะหมี่เยาวราชกรุงเทพมหานครลุงเทอร์โบซีฟู้ดห้างภัตตาคารปิดชาจีนโรงแรม';

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(canvas, o = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = o.aniso ?? 1;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.needsUpdate = true;
  return t;
}
/** Canvas pixel rect -> uv rect [u0,v0,u1,v1] (canvas y is down, uv v is up). */
function uvRect(W, H, x, y, w, h, inset = 1) {
  return [(x + inset) / W, 1 - (y + h - inset) / H, (x + w - inset) / W, 1 - (y + inset) / H];
}
/** Shrink the font until `str` fits in maxW. Leaves ctx.font set. */
function fit(c, str, maxW, px, w = 900) {
  c.font = FONT(px, w);
  const m = c.measureText(str).width;
  if (m > maxW) { px = Math.max(8, Math.floor((px * maxW) / m)); c.font = FONT(px, w); }
  return px;
}
function neonText(c, str, x, y, col, blur = 18, core = 0.5) {
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = col; c.shadowBlur = blur; c.fillStyle = col;
  c.fillText(str, x, y); c.fillText(str, x, y);
  c.shadowBlur = 0; c.globalAlpha = core; c.fillStyle = '#fff';
  c.fillText(str, x, y);
  c.restore();
}
function neonRect(c, x, y, w, h, col, lw = 7, blur = 18) {
  c.save();
  c.shadowColor = col; c.shadowBlur = blur; c.strokeStyle = col; c.lineWidth = lw;
  c.strokeRect(x, y, w, h); c.strokeRect(x, y, w, h);
  c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1.5, lw * 0.3);
  c.strokeRect(x, y, w, h);
  c.restore();
}

// ---------------------------------------------------------------------------
// Shophouse facades
// ---------------------------------------------------------------------------
/** Shop variants. Index = facade slot in the atlas. `light` = colour spilled on the street. */
export const SHOPS = [
  { kind: 'gold', cn: '大金行', th: 'ทอง', band: '#b4121b', ink: '#ffd866', lit: 1 },
  { kind: 'nest', cn: '燕窩', th: 'รังนก', band: '#8a0f14', ink: '#ffe9a8', lit: 1 },
  { kind: 'pharm', cn: '中藥', th: 'ขายยา', band: '#0f4d2e', ink: '#ffe7a0', lit: 1 },
  { kind: 'seafood', cn: '海鲜', th: 'ซีฟู้ด', band: '#0c3f7a', ink: '#ffffff', lit: 1 },
  { kind: 'gold', cn: '金興', th: 'ร้านทอง 99.99', band: '#d1a92a', ink: '#9a0c13', lit: 1 },
  { kind: 'tea', cn: '茶', th: 'TEA ชาจีน', band: '#1d5a3b', ink: '#f6e7b0', lit: 1 },
  { kind: 'noodle', cn: '麵', th: 'บะหมี่ NOODLE', band: '#f1ede2', ink: '#c1121a', lit: 1 },
  { kind: 'closed', cn: '和記', th: 'ห้างทอง', band: '#4a1719', ink: '#a88c48', lit: 0 },
  { kind: 'gold', cn: '金行', th: 'ห้างทองเยาวราช', band: '#a40e17', ink: '#ffe27a', lit: 1 },
  { kind: 'noodle', cn: '酒家', th: 'ภัตตาคาร', band: '#f5e9c8', ink: '#b0121a', lit: 1 },
  { kind: 'closed', cn: '藥行', th: 'ร้านยา', band: '#22382a', ink: '#8fa07f', lit: 0 },
  { kind: 'pharm', cn: '藥行', th: 'ยาจีน', band: '#6b3a12', ink: '#ffd98a', lit: 1 },
  { kind: 'nest', cn: '燕窩', th: 'BIRD NEST', band: '#b4121b', ink: '#fff3c4', lit: 1 },
  { kind: 'seafood', cn: '海鲜', th: 'SEAFOOD', band: '#0a5a6a', ink: '#ffffff', lit: 1 },
  { kind: 'closed', cn: '金興', th: 'ปิด', band: '#3a3320', ink: '#8a7a40', lit: 0 },
];
export const KIND_LIGHT = {
  gold: 0xff5a36, nest: 0xff6a44, pharm: 0xffb060, seafood: 0x9fe0ff,
  tea: 0xffd890, noodle: 0xd0ffe0, closed: null,
};
const KIND_CSS = { gold: '255,90,54', nest: '255,106,68', pharm: '255,176,96', seafood: '159,224,255', tea: '255,216,144', noodle: '208,255,224' };
const WALLS = ['#b9ad95', '#a9b39c', '#9aa6ad', '#c2a878', '#b79a94', '#a8a39a', '#8f9c8c', '#c4b7a0', '#9c9186'];
const FW = 512, FH = 1024;

function drawShutter(c, x, y, w, h, tone = 120) {
  for (let yy = 0; yy < h; yy += 6) {
    const v = tone + ((yy / 6) % 2 ? -22 : 8);
    c.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    c.fillRect(x, y + yy, w, 6);
  }
  c.fillStyle = 'rgba(0,0,0,0.35)';
  for (let xx = x + w / 4; xx < x + w - 4; xx += w / 4) c.fillRect(xx, y, 2, h);
}

function drawShopInterior(c, shop, R) {
  // Opening: x 34..478, y 782..1008 (ground floor ≈ 3.4 m tall).
  const x = 34, y = 782, w = 444, h = 226;
  const k = shop.kind;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  if (k === 'closed') {
    drawShutter(c, x, y, w, h, 62);
    // old posters + a dim painted number
    for (let i = 0; i < 4; i++) {
      c.fillStyle = pick(R, ['#6c5f4a', '#5a4a52', '#4d5a55', '#6a3a3a']);
      c.fillRect(x + 20 + R() * (w - 90), y + 40 + R() * 110, 30 + R() * 30, 40 + R() * 30);
    }
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(x, y, w, h);
    c.restore();
    return;
  }
  if (k === 'gold' || k === 'nest') {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#ff3a2a'); g.addColorStop(0.5, '#d4121c'); g.addColorStop(1, '#7c0009');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    // ceiling tube lights
    c.fillStyle = '#fff6d8'; c.fillRect(x + 30, y + 6, w - 60, 7);
    // back-wall display: rows of gold chains / white nest boxes
    for (let r = 0; r < 4; r++) for (let i = 0; i < 20; i++) {
      c.fillStyle = k === 'gold' ? pick(R, ['#ffd24a', '#ffe98a', '#ffc21f', '#fff3b0']) : pick(R, ['#fff6e0', '#ffe9a8', '#ffffff']);
      const bw = k === 'gold' ? 12 : 16;
      c.fillRect(x + 26 + i * 20, y + 26 + r * 30, bw, k === 'gold' ? 20 + R() * 5 : 18);
    }
    // glass counter
    c.fillStyle = '#5c0008'; c.fillRect(x + 16, y + 158, w - 32, 68);
    c.fillStyle = '#fff1c2'; c.fillRect(x + 16, y + 150, w - 32, 12);
    c.fillStyle = '#ffd24a'; for (let i = 0; i < 16; i++) c.fillRect(x + 30 + i * 25, y + 170, 16, 8);
    c.strokeStyle = '#ffcf40'; c.lineWidth = 4; c.strokeRect(x + 3, y + 3, w - 6, h - 6);
  } else if (k === 'noodle' || k === 'seafood') {
    const g = c.createLinearGradient(0, y, 0, y + h);
    if (k === 'noodle') { g.addColorStop(0, '#f2fff2'); g.addColorStop(1, '#a9d9b8'); }
    else { g.addColorStop(0, '#eefaff'); g.addColorStop(1, '#8fc8e6'); }
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(x + 20, y + 5, w - 40, 8);
    // menu board
    c.fillStyle = '#fffbe8'; c.fillRect(x + 240, y + 30, 180, 70);
    c.fillStyle = '#c1121a'; for (let i = 0; i < 5; i++) c.fillRect(x + 250, y + 38 + i * 12, 90 + R() * 70, 5);
    if (k === 'noodle') {
      // hanging roast ducks
      c.fillStyle = '#8a8f96'; c.fillRect(x + 20, y + 30, 200, 4);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = pick(R, ['#a8501c', '#c26a22', '#8c3d14']);
        c.beginPath(); c.ellipse(x + 40 + i * 32, y + 62, 11, 26, 0, 0, 7); c.fill();
      }
    } else {
      // fish tanks
      for (let i = 0; i < 2; i++) {
        c.fillStyle = '#39c6e8'; c.fillRect(x + 20 + i * 108, y + 30, 96, 60);
        c.fillStyle = '#d7fbff'; c.fillRect(x + 20 + i * 108, y + 30, 96, 6);
        c.fillStyle = '#ff7a3a'; for (let j = 0; j < 5; j++) c.fillRect(x + 28 + i * 108 + R() * 76, y + 44 + R() * 36, 12, 5);
      }
    }
    // steel counter + pot
    c.fillStyle = '#9aa3aa'; c.fillRect(x + 14, y + 150, 250, 76);
    c.fillStyle = '#d5dbe0'; c.fillRect(x + 14, y + 146, 250, 8);
    c.fillStyle = '#6d757c'; c.fillRect(x + 40, y + 116, 60, 32);
    // tables / stools silhouettes
    c.fillStyle = '#3d4a4a'; c.fillRect(x + 300, y + 160, 110, 8); c.fillRect(x + 312, y + 168, 6, 58); c.fillRect(x + 392, y + 168, 6, 58);
    c.fillStyle = '#c1121a'; c.fillRect(x + 290, y + 190, 26, 36); c.fillRect(x + 400, y + 190, 26, 36);
    c.fillStyle = 'rgba(0,30,24,0.16)'; c.fillRect(x, y, w, h); // keep the white tube-light shops from blowing out
  } else { // pharm, tea: warm wood
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#ffc870'); g.addColorStop(1, '#8a4c18');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#fff0c8'; c.fillRect(x + 40, y + 5, w - 80, 7);
    // apothecary drawers / tea tins
    for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) {
      c.fillStyle = k === 'pharm' ? pick(R, ['#7a3f14', '#6a340f', '#8a4a1a']) : pick(R, ['#1d5a3b', '#b4121b', '#d1a92a', '#7a3f14']);
      c.fillRect(x + 22 + i * 34, y + 24 + r * 24, 30, 20);
      c.fillStyle = '#e8c070'; c.fillRect(x + 34 + i * 34, y + 32 + r * 24, 6, 4);
    }
    c.fillStyle = '#4a2408'; c.fillRect(x + 14, y + 156, w - 28, 70);
    c.fillStyle = '#e0a050'; c.fillRect(x + 14, y + 150, w - 28, 8);
    // jars on the counter
    for (let i = 0; i < 7; i++) { c.fillStyle = pick(R, ['#ffdf9a', '#f0b860', '#fff0c8']); c.fillRect(x + 40 + i * 54, y + 124, 22, 26); }
  }
  // a shopkeeper silhouette
  if (R() < 0.75) {
    const px = x + 80 + R() * 280;
    c.fillStyle = 'rgba(20,10,14,0.85)';
    c.beginPath(); c.arc(px, y + 112, 11, 0, 7); c.fill();
    c.fillRect(px - 15, y + 124, 30, 40);
  }
  // roller shutter pulled part-way down
  const sh = 22 + R() * 70;
  drawShutter(c, x, y, w, sh, 96);
  c.fillStyle = '#2a2d33'; c.fillRect(x, y + sh, w, 6);
  c.restore();
}

function drawFacade(c, ox, oy, shop, R) {
  c.save(); c.translate(ox, oy); c.beginPath(); c.rect(0, 0, FW, FH); c.clip();
  const W = FW, H = FH;

  // ---- pass 1: everything that is NOT a light source ----------------------
  c.fillStyle = pick(R, WALLS); c.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) { // mottled plaster
    c.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.07})`;
    c.fillRect(R() * W, R() * 780, 6 + R() * 50, 2 + R() * 16);
  }
  // pilasters + party-wall gap
  c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(0, 0, 28, 780); c.fillRect(W - 28, 0, 28, 780);
  c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(28, 0, 4, 780); c.fillRect(W - 32, 0, 4, 780);
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(0, 0, 3, H); c.fillRect(W - 3, 0, 3, H);

  // parapet
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, 52, W, 8);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 44, W, 8);
  if (R() < 0.5) { // balustrade
    c.fillStyle = 'rgba(0,0,0,0.5)';
    for (let xx = 40; xx < W - 40; xx += 22) c.fillRect(xx, 8, 10, 34);
  } else { // year plaque
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(196, 6, 120, 34);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.font = FONT(22); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(2470 + Math.floor(R() * 40)), 256, 24);
  }

  const nWin = R() < 0.55 ? 3 : 2;
  const louvre = pick(R, ['#3f5a48', '#5a4632', '#3d4f63', '#6a5a44']);
  const style = pick(R, ['bars', 'louvre', 'bars', 'arch']);
  const windows = [];
  for (let f = 0; f < 3; f++) {
    const y0 = 60 + f * 210;
    // cornice between floors
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(0, y0 + 198, W, 8);
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, y0 + 206, W, 5);
    const ww = nWin === 3 ? 104 : 150, gap = (W - 64 - nWin * ww) / (nWin + 1);
    for (let i = 0; i < nWin; i++) {
      const wx = 32 + gap + i * (ww + gap), wy = y0 + 34, wh = 128;
      const s = R();
      const state = s < 0.42 ? 'dark' : s < 0.78 ? 'warm' : s < 0.92 ? 'tv' : 'green';
      windows.push({ wx, wy, ww, wh, state });
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); // frame
      if (style === 'arch') { c.beginPath(); c.ellipse(wx + ww / 2, wy - 4, ww / 2 + 6, 22, 0, Math.PI, 0); c.fill(); }
      c.fillStyle = '#080a12'; c.fillRect(wx, wy, ww, wh);
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(wx - 10, wy + wh + 6, ww + 20, 6); // sill
      // grime streaks under the sill
      for (let g = 0; g < 4; g++) {
        const gx = wx + R() * ww, gl = 20 + R() * 46;
        const gr = c.createLinearGradient(0, wy + wh + 12, 0, wy + wh + 12 + gl);
        gr.addColorStop(0, 'rgba(10,8,6,0.4)'); gr.addColorStop(1, 'rgba(10,8,6,0)');
        c.fillStyle = gr; c.fillRect(gx, wy + wh + 12, 3 + R() * 6, gl);
      }
      if (style === 'louvre') { // open louvred shutters either side
        c.fillStyle = louvre;
        c.fillRect(wx - 22, wy, 18, wh); c.fillRect(wx + ww + 4, wy, 18, wh);
        c.fillStyle = 'rgba(0,0,0,0.3)';
        for (let yy = wy + 4; yy < wy + wh; yy += 8) { c.fillRect(wx - 22, yy, 18, 2); c.fillRect(wx + ww + 4, yy, 18, 2); }
      }
    }
    // air-con condenser with a drip stain
    if (R() < 0.7) {
      const ax = 40 + R() * (W - 160), ay = y0 + 150;
      c.fillStyle = '#b9bdb8'; c.fillRect(ax, ay, 74, 44);
      c.fillStyle = '#5c625f'; c.beginPath(); c.arc(ax + 24, ay + 22, 16, 0, 7); c.fill();
      c.fillStyle = '#8b908c'; for (let l = 0; l < 5; l++) c.fillRect(ax + 46, ay + 8 + l * 7, 22, 3);
      const gr = c.createLinearGradient(0, ay + 44, 0, ay + 130);
      gr.addColorStop(0, 'rgba(8,10,8,0.5)'); gr.addColorStop(1, 'rgba(8,10,8,0)');
      c.fillStyle = gr; c.fillRect(ax + 10, ay + 44, 12, 86);
    }
    // balcony rail + laundry
    if (R() < 0.45) {
      const by = y0 + 132;
      c.fillStyle = 'rgba(15,15,18,0.9)'; c.fillRect(34, by, W - 68, 5); c.fillRect(34, by + 58, W - 68, 6);
      for (let xx = 38; xx < W - 36; xx += 13) c.fillRect(xx, by, 3, 60);
      if (R() < 0.75) {
        const n = 3 + Math.floor(R() * 5); let lx = 50 + R() * 60;
        for (let i = 0; i < n; i++) {
          const lw = 26 + R() * 26, lh = 30 + R() * 30;
          c.fillStyle = pick(R, ['#d8d2c4', '#c64a4a', '#4a78c6', '#e0b84a', '#7ab890', '#f0f0f0', '#d07aa8']);
          c.fillRect(lx, by - 6, lw, lh); lx += lw + 6 + R() * 14;
          if (lx > W - 90) break;
        }
      }
    }
  }
  // drain pipe + stray cables on the wall
  const dp = R() < 0.5 ? 36 : W - 46;
  c.fillStyle = 'rgba(30,32,36,0.9)'; c.fillRect(dp, 50, 8, 730);
  c.strokeStyle = 'rgba(8,8,10,0.9)'; c.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const cy = 640 + R() * 40;
    c.beginPath(); c.moveTo(0, cy); c.quadraticCurveTo(W / 2, cy + 14 + R() * 20, W, cy + R() * 10 - 5); c.stroke();
  }
  // ground-floor piers + step
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 770, W, 254);
  c.fillStyle = '#3c3a3c'; c.fillRect(0, 1008, W, 16);

  // ---- night falls: multiply the whole facade darker, darkest at the top ---
  c.globalCompositeOperation = 'multiply';
  const night = c.createLinearGradient(0, 0, 0, H);
  night.addColorStop(0, 'rgb(20,18,46)'); night.addColorStop(0.45, 'rgb(40,32,70)');
  night.addColorStop(0.7, 'rgb(84,62,96)'); night.addColorStop(1, 'rgb(112,92,108)');
  c.fillStyle = night; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';

  // ---- pass 2: light sources ----------------------------------------------
  for (const w of windows) {
    if (w.state === 'dark') continue;
    const g = c.createLinearGradient(0, w.wy, 0, w.wy + w.wh);
    if (w.state === 'warm') { g.addColorStop(0, '#ffd98a'); g.addColorStop(1, '#e8892e'); }
    else if (w.state === 'tv') { g.addColorStop(0, '#3a8cff'); g.addColorStop(0.6, '#8fd0ff'); g.addColorStop(1, '#2a58c8'); }
    else { g.addColorStop(0, '#d8ffd0'); g.addColorStop(1, '#7ac890'); }
    c.fillStyle = g; c.fillRect(w.wx, w.wy, w.ww, w.wh);
    if (w.state === 'warm' && R() < 0.6) { // half-drawn curtain
      c.fillStyle = 'rgba(120,40,20,0.55)'; c.fillRect(w.wx + (R() < 0.5 ? 0 : w.ww * 0.55), w.wy, w.ww * 0.45, w.wh);
    }
    // soft halo on the wall
    const hg = c.createRadialGradient(w.wx + w.ww / 2, w.wy + w.wh / 2, 20, w.wx + w.ww / 2, w.wy + w.wh / 2, 130);
    const hc = w.state === 'warm' ? '255,170,80' : w.state === 'tv' ? '80,150,255' : '150,255,170';
    hg.addColorStop(0, `rgba(${hc},0.16)`); hg.addColorStop(1, `rgba(${hc},0)`);
    c.fillStyle = hg; c.fillRect(w.wx - 80, w.wy - 80, w.ww + 160, w.wh + 160);
  }
  // window bars over every window (iron grilles are everywhere in Yaowarat)
  for (const w of windows) {
    c.fillStyle = 'rgba(6,6,10,0.92)';
    for (let xx = w.wx + 8; xx < w.wx + w.ww; xx += 13) c.fillRect(xx, w.wy, 3, w.wh);
    c.fillRect(w.wx, w.wy + w.wh * 0.33, w.ww, 3); c.fillRect(w.wx, w.wy + w.wh * 0.66, w.ww, 3);
    c.fillRect(w.wx + w.ww / 2 - 2, w.wy, 4, w.wh);
  }

  // signboard band (y 690..770)
  const lit = shop.lit;
  c.fillStyle = shop.band; c.fillRect(10, 692, W - 20, 78);
  if (!lit) { c.fillStyle = 'rgba(0,0,10,0.55)'; c.fillRect(10, 692, W - 20, 78); }
  c.strokeStyle = lit ? '#ffd24a' : '#6a5a30'; c.lineWidth = 3; c.strokeRect(15, 697, W - 30, 68);
  c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = shop.ink;
  const cnW = Math.min(230, shop.cn.length * 70);
  fit(c, shop.cn, cnW, 60); c.fillText(shop.cn, 30 + cnW / 2, 733);
  fit(c, shop.th, W - 80 - cnW, 44); c.fillText(shop.th, 50 + cnW + (W - 80 - cnW) / 2, 733);

  // shop interior
  drawShopInterior(c, shop, R);

  // light spilling from the shop + signboard up the wall, and a stray neon cast
  if (lit) {
    c.globalCompositeOperation = 'lighter';
    const sp = c.createLinearGradient(0, 470, 0, 700);
    sp.addColorStop(0, `rgba(${KIND_CSS[shop.kind]},0)`); sp.addColorStop(1, `rgba(${KIND_CSS[shop.kind]},0.22)`);
    c.fillStyle = sp; c.fillRect(0, 470, W, 230);
    c.globalCompositeOperation = 'source-over';
  }
  c.globalCompositeOperation = 'lighter';
  const nc = pick(R, ['255,46,154', '47,243,255', '255,90,54', '255,200,80']);
  const ng = c.createRadialGradient(R() * W, 380 + R() * 200, 10, W / 2, 500, 330);
  ng.addColorStop(0, `rgba(${nc},0.20)`); ng.addColorStop(1, `rgba(${nc},0)`);
  c.fillStyle = ng; c.fillRect(0, 150, W, 560);
  c.globalCompositeOperation = 'source-over';
  c.restore();
}

function buildFacadeAtlas(maxAniso) {
  const AW = 4096, AH = 2048;
  const [cv, c] = mk(AW, AH);
  const R = rng(8888);
  const rects = [];
  for (let i = 0; i < 15; i++) {
    const x = (i % 8) * FW, y = Math.floor(i / 8) * FH;
    drawFacade(c, x, y, SHOPS[i], R);
    rects.push(uvRect(AW, AH, x, y, FW, FH, 1.5));
  }
  // ---- misc slot (#15) -----------------------------------------------------
  const mx = 7 * FW, my = FH;
  c.fillStyle = '#000'; c.fillRect(mx, my, FW, FH);
  // white swatch: flat-coloured parts (poles, kerbs, stalls...) sample this and
  // get their colour from vertex colours, so they share the facade material.
  c.fillStyle = '#fff'; c.fillRect(mx + 8, my + 8, 96, 96);
  // plain side/roof wall
  c.fillStyle = '#2a2638'; c.fillRect(mx + 128, my, 256, 256);
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '130,110,160'},${R() * 0.12})`;
    c.fillRect(mx + 128 + R() * 236, my + R() * 250, 4 + R() * 20, 2 + R() * 30);
  }
  // pavement tiles
  c.fillStyle = '#4a4552'; c.fillRect(mx, my + 256, 256, 256);
  for (let ty = 0; ty < 8; ty++) for (let tx = 0; tx < 8; tx++) {
    const v = 58 + R() * 26;
    c.fillStyle = `rgb(${v},${v - 5},${v + 10})`;
    c.fillRect(mx + tx * 32 + 1, my + 256 + ty * 32 + 1, 30, 30);
  }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(0,0,0,${R() * 0.25})`; c.beginPath(); c.arc(mx + R() * 256, my + 256 + R() * 256, 4 + R() * 22, 0, 7); c.fill(); }

  return {
    texture: toTex(cv, { aniso: Math.min(8, maxAniso) }),
    rects,
    white: uvRect(AW, AH, mx + 40, my + 40, 32, 32, 0),
    wall: uvRect(AW, AH, mx + 128, my, 256, 256, 4),
    pave: uvRect(AW, AH, mx, my + 256, 256, 256, 4),
  };
}

// ---------------------------------------------------------------------------
// Neon sign atlas (+ decals)
// ---------------------------------------------------------------------------
const PINK = '#ff2e9a', CYAN = '#2ff3ff', GOLD = '#ffcf3a', RED = '#ff3a3a', GREEN = '#3dff8a', WHITE = '#ffffff';
/** Vertical projecting signs: 200x700 px -> 1.1 x 3.85 m. `glow` = street reflection colour. */
const VSIGNS = [
  { t: '金行', bg: '#a80c15', fg: GOLD, edge: GOLD, glow: 0xff4030 },
  { t: '大金行', bg: '#14060c', fg: PINK, edge: PINK, glow: 0xff2e9a },
  { t: '燕窩', bg: '#080a20', fg: CYAN, edge: CYAN, glow: 0x2ff3ff },
  { t: '藥行', bg: '#04180e', fg: GREEN, edge: GREEN, glow: 0x3dff8a },
  { t: '金興', bg: '#f6d445', fg: '#b00d16', edge: WHITE, glow: 0xffcf3a, solid: 1 },
  { t: '和記', bg: '#f3f3f3', fg: '#d0101c', edge: RED, glow: 0xffffff, solid: 1 },
  { t: '茶', sub: 'TEA', bg: '#082416', fg: GOLD, edge: GREEN, glow: 0xffcf3a },
  { t: '酒家', bg: '#9c0b13', fg: WHITE, edge: PINK, glow: 0xff3a3a },
  { t: '大金行', bg: '#c5111b', fg: '#ffe27a', edge: GOLD, glow: 0xff4030 },
  { t: '海鲜', bg: '#04142c', fg: '#5ad1ff', edge: CYAN, glow: 0x2ff3ff },
];
/** Horizontal projecting signs: 512x300 px -> 3.4 x 2.0 m. */
const HSIGNS = [
  { a: '海鲜', b: 'SEAFOOD', bg: '#04142c', fg: CYAN, fg2: WHITE, edge: CYAN, glow: 0x2ff3ff },
  { a: '酒家', b: 'RESTAURANT', bg: '#9c0b13', fg: WHITE, fg2: GOLD, edge: GOLD, glow: 0xff3a3a },
  { a: 'ร้านทอง', b: '99.99', bg: '#b00d16', fg: GOLD, fg2: WHITE, edge: GOLD, glow: 0xff4030 },
  { a: 'เยาวราช', b: 'YAOWARAT', bg: '#12051a', fg: PINK, fg2: CYAN, edge: PINK, glow: 0xff2e9a },
  { a: 'บะหมี่ 麵', b: 'NOODLE', bg: '#03180c', fg: GREEN, fg2: WHITE, edge: GREEN, glow: 0x3dff8a },
  { a: '燕窩', b: 'BIRD NEST', bg: '#1a0a04', fg: GOLD, fg2: GOLD, edge: RED, glow: 0xffcf3a },
  { a: '茶 TEA', b: 'ชาจีน', bg: '#082416', fg: WHITE, fg2: GOLD, edge: GOLD, glow: 0xffcf3a },
  { a: '金興', b: 'GOLD ทอง', bg: '#f6d445', fg: '#b00d16', fg2: '#b00d16', edge: WHITE, glow: 0xffcf3a, solid: 1 },
  { a: '中藥', b: 'ขายยา', bg: '#f3f3f3', fg: '#0f7a3c', fg2: '#d0101c', edge: GREEN, glow: 0xffffff, solid: 1 },
  { a: '大金行', b: 'ห้างทอง', bg: '#c5111b', fg: '#ffe27a', fg2: WHITE, edge: PINK, glow: 0xff4030 },
  { a: 'SEAFOOD', b: 'ซีฟู้ด 海鲜', bg: '#061a33', fg: PINK, fg2: CYAN, edge: PINK, glow: 0xff2e9a },
  { a: '旅社 HOTEL', b: 'โรงแรม', bg: '#0a0620', fg: CYAN, fg2: PINK, edge: CYAN, glow: 0x2ff3ff },
];

function drawVSign(c, x, y, s) {
  const W = 200, H = 700;
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, W, H); c.clip();
  c.fillStyle = s.bg; c.fillRect(0, 0, W, H);
  if (!s.solid) { // darker edges so the tube border pops
    const g = c.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 420);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  neonRect(c, 14, 14, W - 28, H - 28, s.edge, 8);
  const chars = [...s.t];
  const top = 50, bot = s.sub ? H - 150 : H - 50;
  const cell = (bot - top) / chars.length;
  const px = Math.min(150, cell - 14);
  c.font = FONT(px);
  chars.forEach((ch, i) => {
    const cy = top + cell * (i + 0.5);
    if (s.solid) { c.fillStyle = s.fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, W / 2, cy); }
    else neonText(c, ch, W / 2, cy, s.fg, 22);
  });
  if (s.sub) { fit(c, s.sub, W - 60, 60); neonText(c, s.sub, W / 2, H - 100, WHITE, 14, 0.2); }
  c.restore();
}
function drawHSign(c, x, y, s) {
  const W = 512, H = 300;
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, W, H); c.clip();
  c.fillStyle = s.bg; c.fillRect(0, 0, W, H);
  neonRect(c, 14, 14, W - 28, H - 28, s.edge, 8);
  if (s.solid) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = s.fg; fit(c, s.a, W - 90, 128); c.fillText(s.a, W / 2, 112);
    c.fillStyle = s.fg2; fit(c, s.b, W - 110, 74); c.fillText(s.b, W / 2, 222);
  } else {
    fit(c, s.a, W - 90, 128); neonText(c, s.a, W / 2, 112, s.fg, 22);
    fit(c, s.b, W - 110, 74); neonText(c, s.b, W / 2, 222, s.fg2, 16, 0.35);
  }
  c.restore();
}

function buildSignAtlas(maxAniso) {
  const S = 2048;
  const [cv, c] = mk(S, S);
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  const signs = [];
  VSIGNS.forEach((s, i) => {
    drawVSign(c, i * 204, 0, s);
    signs.push({ vertical: true, w: 1.1, h: 3.85, glow: s.glow, solid: !!s.solid, uv: uvRect(S, S, i * 204, 0, 200, 700) });
  });
  HSIGNS.forEach((s, i) => {
    const x = (i % 4) * 512, y = 704 + Math.floor(i / 4) * 302;
    drawHSign(c, x, y, s);
    signs.push({ vertical: false, w: 3.4, h: 2.0, glow: s.glow, solid: !!s.solid, uv: uvRect(S, S, x, y, 512, 300) });
  });

  // ---- decals (row at y 1620+) --------------------------------------------
  const D = {};
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // gate plaque: เยาวราช
  {
    const x = 0, y = 1620, w = 640, h = 200;
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#c2121c'); g.addColorStop(1, '#7c0a10');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.strokeStyle = '#ffd24a'; c.lineWidth = 10; c.strokeRect(x + 10, y + 10, w - 20, h - 20);
    c.lineWidth = 3; c.strokeRect(x + 24, y + 24, w - 48, h - 48);
    c.save(); c.shadowColor = '#ffb020'; c.shadowBlur = 14; c.fillStyle = '#ffe07a';
    fit(c, 'เยาวราช', w - 120, 110); c.fillText('เยาวราช', x + w / 2, y + 86);
    fit(c, '唐人街 · CHINATOWN', w - 220, 34); c.fillText('唐人街 · CHINATOWN', x + w / 2, y + 160);
    c.restore();
    D.plaque = uvRect(S, S, x, y, w, h);
  }
  // roof-valance banner for the player's tuk-tuk
  {
    const x = 644, y = 1620, w = 512, h = 72;
    c.fillStyle = '#0a0620'; c.fillRect(x, y, w, h);
    fit(c, 'ลุงเทอร์โบ · NEON TIGER', w - 30, 44); neonText(c, 'ลุงเทอร์โบ · NEON TIGER', x + w / 2, y + h / 2 + 2, PINK, 10, 0.45);
    D.banner = uvRect(S, S, x, y, w, h);
  }
  // rival banner
  {
    const x = 644, y = 1696, w = 512, h = 72;
    c.fillStyle = '#04140a'; c.fillRect(x, y, w, h);
    fit(c, 'เสือเขียว · GREEN MAMBA', w - 30, 44); neonText(c, 'เสือเขียว · GREEN MAMBA', x + w / 2, y + h / 2 + 2, GREEN, 10, 0.4);
    D.rivalBanner = uvRect(S, S, x, y, w, h);
  }
  // number plates (Thai public-hire plates are yellow)
  const plate = (x, y, bg, txt, key) => {
    c.fillStyle = bg; c.fillRect(x, y, 256, 128);
    c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(x + 5, y + 5, 246, 118);
    c.fillStyle = '#111'; fit(c, txt, 220, 70); c.fillText(txt, x + 128, y + 52);
    c.font = FONT(22, 700); c.fillText('กรุงเทพมหานคร', x + 128, y + 102);
    D[key] = uvRect(S, S, x, y, 256, 128);
  };
  plate(1160, 1620, '#f6cf1a', 'กข 888', 'plate');
  plate(1420, 1620, '#f6cf1a', 'ทจ 4521', 'plateTaxi');
  plate(1680, 1620, '#f4f4f0', '1กท 507', 'plateWhite');
  // TAXI-METER roof box
  {
    const x = 1160, y = 1752, w = 320, h = 96;
    c.fillStyle = '#ffe14a'; c.fillRect(x, y, w, h);
    c.fillStyle = '#c1121a'; fit(c, 'TAXI-METER', w - 24, 58); c.fillText('TAXI-METER', x + w / 2, y + h / 2 + 2);
    D.taxi = uvRect(S, S, x, y, w, h);
  }
  // bus destination board (amber LED)
  {
    const x = 0, y = 1826, w = 512, h = 96;
    c.fillStyle = '#0a0806'; c.fillRect(x, y, w, h);
    fit(c, '25  เยาวราช - ท่าช้าง', w - 30, 54); neonText(c, '25  เยาวราช - ท่าช้าง', x + w / 2, y + h / 2 + 2, '#ffa020', 8, 0.25);
    D.bus = uvRect(S, S, x, y, w, h);
  }
  // motorbike-taxi vest number
  {
    const x = 1484, y = 1752, w = 128, h = 128;
    c.fillStyle = '#ff6a00'; c.fillRect(x, y, w, h);
    c.fillStyle = '#fff'; c.fillRect(x + 8, y + 52, w - 16, 10);
    c.fillStyle = '#111'; c.font = FONT(44); c.fillText('27', x + w / 2, y + 30);
    c.font = FONT(22, 700); c.fillText('เยาวราช', x + w / 2, y + 92);
    D.vest = uvRect(S, S, x, y, w, h);
  }
  return { texture: toTex(cv, { aniso: Math.min(4, maxAniso) }), signs, decals: D };
}

// ---------------------------------------------------------------------------
// Small utility textures
// ---------------------------------------------------------------------------
/** Additive sprites: dot | streak (broken reflection) | puddle | beam. Each fades to black at its edges. */
function buildGlow() {
  const [cv, c] = mk(512, 128);
  const R = rng(31);
  c.fillStyle = '#000'; c.fillRect(0, 0, 512, 128);
  const radial = (cx, stops) => {
    const g = c.createRadialGradient(cx, 64, 0, cx, 64, 62);
    stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`));
    c.fillStyle = g; c.fillRect(cx - 64, 0, 128, 128);
  };
  radial(64, [[0, 1], [0.25, 0.55], [0.6, 0.14], [1, 0]]);
  // streak: tall soft ellipse broken by dark ripples = light on a wet road
  c.save(); c.translate(192, 64); c.scale(0.42, 1);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(-150, -64, 300, 128); c.restore();
  for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(0,0,0,${0.15 + R() * 0.5})`; c.fillRect(128, R() * 128, 128, 1 + R() * 2.5); }
  // puddle: irregular blob
  c.save(); c.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = 36 + 16 * Math.sin(a * 3 + 1) + 8 * Math.sin(a * 5);
    c[i ? 'lineTo' : 'moveTo'](320 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.9);
  }
  c.closePath(); c.filter = 'blur(7px)'; c.fillStyle = '#fff'; c.fill(); c.restore();
  radial(448, [[0, 0.9], [0.5, 0.3], [1, 0]]);
  const r4 = (i) => [(i * 128 + 1) / 512, 0, ((i + 1) * 128 - 1) / 512, 1];
  return { texture: toTex(cv), dot: r4(0), streak: r4(1), puddle: r4(2), beam: r4(3) };
}

function buildAsphalt() {
  const S = 512;
  const [cv, c] = mk(S, S);
  const R = rng(77);
  c.fillStyle = '#1b1922'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 16000; i++) { // aggregate specks
    const v = R();
    c.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.25 * R()})` : `rgba(190,180,220,${0.16 * R()})`;
    c.fillRect(R() * S, R() * S, 1 + R() * 1.6, 1 + R() * 1.6);
  }
  for (let i = 0; i < 26; i++) { // wet patches: darker + a faint coloured sheen
    const x = R() * S, y = R() * S, r = 20 + R() * 70;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { // wrap so it tiles
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      const sheen = i % 3 === 0 ? '90,40,120' : i % 3 === 1 ? '0,0,0' : '30,60,90';
      g.addColorStop(0, `rgba(${sheen},0.30)`); g.addColorStop(1, `rgba(${sheen},0)`);
      c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.2; // cracks / patch seams
  for (let i = 0; i < 7; i++) {
    let x = R() * S, y = R() * S; c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j < 7; j++) { x += (R() - 0.5) * 70; y += R() * 50; c.lineTo(x, y); }
    c.stroke();
  }
  const t = toTex(cv, { repeat: true, aniso: 4 });
  return t;
}

/** Repeating lit-window grid for the 3D towers behind the street. */
function buildTower() {
  const S = 256;
  const [cv, c] = mk(S, S);
  const R = rng(5);
  c.fillStyle = '#090818'; c.fillRect(0, 0, S, S);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = R();
    c.fillStyle = v < 0.78 ? '#100e22' : v < 0.9 ? '#ffd28a' : v < 0.96 ? '#bfe3ff' : '#ff9a5a';
    if (v >= 0.78) c.globalAlpha = 0.5 + R() * 0.5;
    c.fillRect(x * 16 + 3, y * 16 + 4, 10, 8);
    c.globalAlpha = 1;
  }
  return toTex(cv, { repeat: true, aniso: 2 });
}

/** Wrap-around backdrop: purple-pink sky, horizon glow, far tower silhouettes. */
function buildSky() {
  const W = 2048, H = 512;
  const [cv, c] = mk(W, H);
  const R = rng(2024);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#07051a'); g.addColorStop(0.4, '#170a36'); g.addColorStop(0.66, '#3a1260');
  g.addColorStop(0.84, '#7c2378'); g.addColorStop(0.94, '#c8468a'); g.addColorStop(1, '#ff8478');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,240,255,${0.15 + R() * 0.5})`; c.fillRect(R() * W, R() * H * 0.5, 1.5, 1.5); }
  for (let i = 0; i < 40; i++) { // low clouds catching the city glow
    const x = R() * W, y = 250 + R() * 190, rx = 80 + R() * 200;
    const cg = c.createRadialGradient(x, y, 0, x, y, rx);
    cg.addColorStop(0, `rgba(255,120,190,${0.05 + R() * 0.08})`); cg.addColorStop(1, 'rgba(255,120,190,0)');
    c.save(); c.translate(0, y); c.scale(1, 0.3); c.translate(0, -y);
    c.fillStyle = cg; c.fillRect(x - rx, y - rx, rx * 2, rx * 2); c.restore();
  }
  // far towers (two depth layers)
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < W;) {
      const w = 14 + R() * 30, h = (layer ? 30 : 50) + R() * (layer ? 90 : 150) * (R() < 0.15 ? 1.6 : 1);
      c.fillStyle = layer ? '#1c0f3a' : '#2b1450';
      c.fillRect(x, H - h, w, h);
      for (let wy = H - h + 4; wy < H - 4; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) {
        if (R() < 0.3) { c.fillStyle = pick(R, ['#ffd28a', '#ffb070', '#bfe3ff', '#ff8ad0']); c.globalAlpha = 0.35 + R() * 0.5; c.fillRect(wx, wy, 2, 2.4); c.globalAlpha = 1; }
      }
      if (h > 120) { c.fillStyle = '#ff3030'; c.fillRect(x + w / 2 - 1.5, H - h - 3, 3, 3); }
      x += w + R() * (layer ? 4 : 26);
    }
  }
  return toTex(cv);
}

/** Tiny equirect "environment" so chrome and car paint have neon to reflect. */
function buildEnv() {
  const [cv, c] = mk(256, 128);
  const R = rng(9);
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#0a0620'); g.addColorStop(0.45, '#3a1560'); g.addColorStop(0.55, '#5a2050'); g.addColorStop(1, '#0c0812');
  c.fillStyle = g; c.fillRect(0, 0, 256, 128);
  const cols = ['#ff2e9a', '#2ff3ff', '#ffcf3a', '#ff4030', '#ffffff', '#3dff8a', '#ffa040'];
  for (let i = 0; i < 46; i++) {
    c.fillStyle = pick(R, cols); c.globalAlpha = 0.6 + R() * 0.4;
    c.fillRect(R() * 256, 34 + R() * 36, 3 + R() * 9, 4 + R() * 14);
  }
  c.globalAlpha = 1;
  const t = toTex(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function buildTextures(renderer) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  return {
    facade: buildFacadeAtlas(maxAniso),
    sign: buildSignAtlas(maxAniso),
    glow: buildGlow(),
    asphalt: buildAsphalt(),
    tower: buildTower(),
    sky: buildSky(),
    env: buildEnv(),
  };
}
