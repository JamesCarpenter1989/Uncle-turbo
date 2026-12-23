// shoptex.js — the SHOP atlas (2048x2816 albedo + half-size normal and roughness maps).
// Everything at pavement level is textured from it:
//   interiors  eight 768x576 pictures of a shop's back wall (gold shop, bird's nest, apothecary, tea,
//              noodle shop, seafood, mini-mart, + a restaurant variant), set 1.5 m behind the facade
//              in a real recess, so they slide against the piers as you drive past.
//   shutters   two 512x512 roller shutters: corrugated slats, rust, graffiti, fly posters.
//   tiles      256x256 materials for the 3D shop furniture, stalls and street clutter: brushed
//              stainless steel, woods, apothecary drawers, red lacquer, trays of gold, display glass,
//              shelves of products, bamboo steamers, sacking, crates, ceramic tiles, awning canvas,
//              menu boards, posters, crushed ice, cooked food, fish tank, roast ducks.
import { rng, pick } from './kit.js';
import { mk, toTex, dataTex, heightToNormal, uvRect, FONT } from './textures.js';

export const SHOP_KINDS = ['gold', 'nest', 'pharm', 'tea', 'noodle', 'seafood', 'mart', 'diner'];
const IW = 768, IH = 576;

function noisePat(c, S, R, lo, hi) {
  const [nv, n] = mk(S, S), img = n.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const v = lo + R() * (hi - lo); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  n.putImageData(img, 0, 0);
  return c.createPattern(nv, 'repeat');
}

export function buildShopAtlas(maxAniso) {
  const AW = 2048, AH = 2816;
  const [cv, c] = mk(AW, AH), [rv, r] = mk(AW / 2, AH / 2);
  const R = rng(6060);
  c.fillStyle = '#000'; c.fillRect(0, 0, AW, AH);
  r.fillStyle = '#909090'; r.fillRect(0, 0, AW / 2, AH / 2);
  const grain = noisePat(c, 128, R, 150, 255), fine = noisePat(c, 64, R, 205, 255);
  const rough = (x, y, w, h, v) => { r.fillStyle = `rgb(${v},${v},${v})`; r.fillRect(x / 2, y / 2, w / 2, h / 2); };
  const mul = (x, y, w, h, pat = grain, a = 0.35) => { c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a; c.fillStyle = pat; c.fillRect(x, y, w, h); c.restore(); };
  const grad = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, col]) => g.addColorStop(t, col)); return g; };
  const glowDot = (x, y, rad, col) => { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  const text = (s, x, y, px, col, w = 700, align = 'center') => { c.font = FONT(px, w); c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
  const brushed = (x, y, w, h, base = 190, a = 0.16) => { // stainless steel: long horizontal hairlines + soft vertical sheen bands
    c.fillStyle = `rgb(${base},${base + 4},${base + 9})`; c.fillRect(x, y, w, h);
    for (let i = 0; i < (w * h) / 40; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${R() * a})`; c.fillRect(x + R() * w, y + R() * h, 30 + R() * 120, 0.7); }
    for (let i = 0; i < w / 60; i++) { const bx = x + R() * w, bw = 20 + R() * 60; c.fillStyle = grad(bx, 0, bx + bw, 0, [[0, 'rgba(255,255,255,0)'], [0.5, `rgba(255,255,255,${0.1 + R() * 0.16})`], [1, 'rgba(255,255,255,0)']]); c.fillRect(Math.max(x, bx), y, Math.min(bw, x + w - bx), h); }
  };
  const wood = (x, y, w, h, c0 = '#7a4a22', plank = 0) => {
    c.fillStyle = c0; c.fillRect(x, y, w, h);
    for (let i = 0; i < (w * h) / 110; i++) { const gy = y + R() * h; c.strokeStyle = `rgba(${R() < 0.6 ? '30,14,4' : '255,200,140'},${0.05 + R() * 0.12})`; c.lineWidth = 0.6 + R(); c.beginPath(); c.moveTo(x, gy); c.bezierCurveTo(x + w * 0.3, gy + (R() - 0.5) * 6, x + w * 0.6, gy + (R() - 0.5) * 6, x + w, gy + (R() - 0.5) * 4); c.stroke(); }
    if (plank) for (let py = y; py < y + h; py += plank) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x, py, w, 1.5); c.fillStyle = 'rgba(255,220,170,0.12)'; c.fillRect(x, py + 1.5, w, 1); }
  };
  const tiles = (x, y, w, h, s, base, groutA = 0.35) => {
    c.fillStyle = base; c.fillRect(x, y, w, h);
    for (let ty = y; ty < y + h; ty += s) for (let tx = x; tx < x + w; tx += s) {
      const k = R();
      if (k < 0.5) { c.fillStyle = `rgba(${k < 0.25 ? '0,0,0' : '255,255,255'},${0.02 + R() * 0.07})`; c.fillRect(tx, ty, s, s); }
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(tx + 1.5, ty + 1.5, s - 3, 1.2);
    }
    c.fillStyle = `rgba(60,56,50,${groutA})`;
    for (let ty = y; ty <= y + h; ty += s) c.fillRect(x, ty - 0.8, w, 1.6);
    for (let tx = x; tx <= x + w; tx += s) c.fillRect(tx - 0.8, y, 1.6, h);
  };
  const tube = (x, y, w, col = '#ffffff', glow = 'rgba(255,255,255,0.35)') => { // fluorescent tube and the light it throws
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = grad(0, y - 4, 0, y + 90, [[0, glow], [1, 'rgba(0,0,0,0)']]); c.fillRect(x - 30, y - 4, w + 60, 94); c.restore();
    c.fillStyle = '#5a5e66'; c.fillRect(x - 6, y - 5, w + 12, 4); c.fillStyle = col; c.fillRect(x, y - 2, w, 6);
  };
  const shade = (W, H, a = 0.5) => { // a room is darker in its corners and under the ceiling
    c.fillStyle = grad(0, 0, 70, 0, [[0, `rgba(10,4,6,${a})`], [1, 'rgba(10,4,6,0)']]); c.fillRect(0, 0, 70, H);
    c.fillStyle = grad(W - 70, 0, W, 0, [[0, 'rgba(10,4,6,0)'], [1, `rgba(10,4,6,${a})`]]); c.fillRect(W - 70, 0, 70, H);
    c.fillStyle = grad(0, H - 46, 0, H, [[0, 'rgba(10,4,6,0)'], [1, `rgba(10,4,6,${a * 0.9})`]]); c.fillRect(0, H - 46, W, 46);
  };
  /** A shopkeeper standing behind a counter: head, hair, shoulders, shaded. */
  const figure = (x, y, s, shirt, female = false) => {
    c.fillStyle = grad(x - 30 * s, 0, x + 30 * s, 0, [[0, shirt[1]], [0.45, shirt[0]], [1, shirt[1]]]);
    c.beginPath(); c.moveTo(x - 34 * s, y + 96 * s); c.quadraticCurveTo(x - 36 * s, y + 34 * s, x - 12 * s, y + 26 * s); c.lineTo(x + 12 * s, y + 26 * s); c.quadraticCurveTo(x + 36 * s, y + 34 * s, x + 34 * s, y + 96 * s); c.closePath(); c.fill();
    c.fillStyle = '#a87650'; c.fillRect(x - 6 * s, y + 14 * s, 12 * s, 16 * s);
    c.fillStyle = grad(x - 14 * s, 0, x + 14 * s, 0, [[0, '#9a6844'], [0.4, '#d09a70'], [1, '#8a5c3c']]); c.beginPath(); c.ellipse(x, y, 13 * s, 17 * s, 0, 0, 7); c.fill();
    c.fillStyle = '#17110f'; c.beginPath(); c.ellipse(x, y - 7 * s, 14 * s, 12 * s, 0, Math.PI, 0); c.fill();
    if (female) { c.fillRect(x - 15 * s, y - 8 * s, 6 * s, 30 * s); c.fillRect(x + 9 * s, y - 8 * s, 6 * s, 30 * s); }
    c.fillStyle = 'rgba(30,14,10,0.8)'; c.fillRect(x - 8 * s, y - 1 * s, 5 * s, 1.6 * s); c.fillRect(x + 3 * s, y - 1 * s, 5 * s, 1.6 * s); c.fillRect(x - 4 * s, y + 9 * s, 8 * s, 1.4 * s);
  };
  const jar = (x, y, w, h, body, lid = '#b8862a') => { // glass / ceramic jar with a highlight
    c.fillStyle = grad(x, 0, x + w, 0, [[0, 'rgba(0,0,0,0.45)'], [0.1, body], [0.3, '#fff8e8'], [0.42, body], [0.9, body], [1, 'rgba(0,0,0,0.5)']]);
    c.beginPath(); c.moveTo(x + w * 0.12, y + h * 0.12); c.quadraticCurveTo(x - w * 0.04, y + h * 0.55, x + w * 0.1, y + h); c.lineTo(x + w * 0.9, y + h); c.quadraticCurveTo(x + w * 1.04, y + h * 0.55, x + w * 0.88, y + h * 0.12); c.closePath(); c.fill();
    c.fillStyle = lid; c.fillRect(x + w * 0.14, y, w * 0.72, h * 0.14); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(x + w * 0.2, y + 1, w * 0.3, 1.5);
  };
  const steam = (x, y, n = 5) => { c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { c.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.07})`; c.lineWidth = 8 + R() * 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + (R() - 0.5) * 30, y); c.bezierCurveTo(x - 30 + R() * 60, y - 40, x - 40 + R() * 80, y - 80, x - 40 + R() * 80, y - 110 - R() * 50); c.stroke(); } c.restore(); };
  const D = { interior: {}, side: {}, shutters: [] };
  const SIDE_CROP = { gold: [300, 468], nest: [300, 468], pharm: [288, 480], tea: [300, 468], noodle: [384, 420], seafood: [272, 530], mart: [262, 520], diner: [300, 530] };

  // =========================================================================
  // INTERIORS — W x H = 768 x 576 = about 3.8 m x 2.9 m of back wall, floor at the bottom
  // =========================================================================
  const W = IW, H = IH;
  const paint = {
    gold: () => {
      c.fillStyle = grad(0, 0, 0, H, [[0, '#d21a22'], [0.55, '#b40f18'], [1, '#6e060c']]); c.fillRect(0, 0, W, H);
      mul(0, 0, W, H, fine, 0.5);
      for (let i = 0; i < 6; i++) { const px = 12 + i * 126; c.strokeStyle = 'rgba(255,200,80,0.75)'; c.lineWidth = 2.5; c.strokeRect(px, 40, 114, 330); c.strokeStyle = 'rgba(90,0,6,0.6)'; c.lineWidth = 1.5; c.strokeRect(px + 3, 43, 108, 324); } // lacquer panels with gilt beading
      // mirrors either end
      for (const mx of [16, W - 106]) { c.fillStyle = grad(mx, 0, mx + 90, 300, [[0, '#dfeaf0'], [0.3, '#8fa6b4'], [0.5, '#f4fbff'], [0.7, '#7d93a2'], [1, '#c8d6de']]); c.fillRect(mx, 60, 90, 290); c.strokeStyle = '#f2c44a'; c.lineWidth = 5; c.strokeRect(mx, 60, 90, 290); for (let i = 0; i < 9; i++) glowDot(mx + R() * 90, 70 + R() * 270, 6 + R() * 10, 'rgba(255,220,120,0.6)'); }
      // boards of gold necklaces on dark red velvet
      for (const bx of [128, 468]) {
        c.fillStyle = grad(0, 70, 0, 340, [[0, '#7a0810'], [1, '#4a0308']]); c.fillRect(bx, 70, 172, 270); mul(bx, 70, 172, 270, grain, 0.5);
        c.strokeStyle = '#f2c44a'; c.lineWidth = 4; c.strokeRect(bx, 70, 172, 270);
        for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
          const nx = bx + 18 + i * 27, ny = 84 + row * 86, drop = 50 + R() * 16, wd = 9 + R() * 3;
          c.strokeStyle = pick(R, ['#ffd24a', '#ffc21f', '#ffe27a']); c.lineWidth = 2.6 + R() * 1.6; c.setLineDash([2.2, 1.4]); c.beginPath(); c.moveTo(nx - wd, ny); c.bezierCurveTo(nx - wd, ny + drop, nx + wd, ny + drop, nx + wd, ny); c.stroke(); c.setLineDash([]);
          c.strokeStyle = 'rgba(255,255,230,0.8)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(nx - wd + 1, ny + 6); c.bezierCurveTo(nx - wd + 1, ny + drop - 8, nx, ny + drop - 6, nx + 1, ny + drop - 6); c.stroke();
          if (i % 2) { c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(nx, ny + drop * 0.78, 4, 0, 7); c.fill(); c.fillStyle = '#fff8d0'; c.fillRect(nx - 1.5, ny + drop * 0.78 - 2.5, 1.6, 1.6); }
          c.fillStyle = '#e8d9a0'; c.fillRect(nx - 1, ny - 4, 2, 4);
        }
      }
      // the 金 roundel, shrine shelf and the day's gold price in red LEDs
      c.fillStyle = grad(318, 90, 450, 230, [[0, '#ffe98a'], [0.5, '#f2b422'], [1, '#a86a08']]); c.beginPath(); c.arc(384, 160, 66, 0, 7); c.fill();
      c.fillStyle = '#8e0a10'; c.beginPath(); c.arc(384, 160, 56, 0, 7); c.fill(); text('金', 384, 164, 78, '#ffd24a', 900);
      c.fillStyle = '#12060a'; c.fillRect(312, 236, 144, 66); c.strokeStyle = '#c0c4cc'; c.lineWidth = 3; c.strokeRect(312, 236, 144, 66);
      text('ทองคำแท่ง', 384, 249, 14, '#ff3a2a'); text('รับซื้อ 41,150', 384, 268, 15, '#ff5a3a'); text('ขายออก 41,250', 384, 287, 15, '#ff5a3a');
      // counter: lacquer base, glass case with trays of rings and bracelets
      c.fillStyle = grad(0, 392, 0, H, [[0, '#a00c14'], [1, '#52040a']]); c.fillRect(0, 392, W, H - 392);
      c.fillStyle = grad(0, 392, 0, 470, [[0, 'rgba(230,250,255,0.85)'], [0.5, 'rgba(160,200,214,0.55)'], [1, 'rgba(210,235,244,0.7)']]); c.fillRect(8, 392, W - 16, 80);
      for (let i = 0; i < 9; i++) { const tx = 20 + i * 82; c.fillStyle = '#5a060c'; c.fillRect(tx, 408, 70, 50); for (let j = 0; j < 4; j++) for (let k = 0; k < 6; k++) { const gx = tx + 8 + k * 11, gy = 416 + j * 11; c.strokeStyle = pick(R, ['#ffd24a', '#ffc21f', '#fff0a0']); c.lineWidth = 2; c.beginPath(); c.arc(gx, gy, 3.3, 0, 7); c.stroke(); if (R() < 0.3) { c.fillStyle = '#fffbe0'; c.fillRect(gx - 1, gy - 4, 1.6, 1.6); } } }
      c.strokeStyle = '#c8ccd4'; c.lineWidth = 3; c.strokeRect(8, 392, W - 16, 80); for (let i = 1; i < 4; i++) c.fillRect(8 + (i * (W - 16)) / 4, 392, 3, 80);
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 5; for (let i = 0; i < 5; i++) { const gx = 40 + i * 160; c.beginPath(); c.moveTo(gx, 470); c.lineTo(gx + 46, 394); c.stroke(); }
      c.strokeStyle = '#f2c44a'; c.lineWidth = 3; c.strokeRect(14, 484, W - 28, 78); for (let i = 0; i < 12; i++) { c.strokeRect(30 + i * 60, 498, 44, 50); }
      figure(384, 322, 1.05, ['#f4f4f0', '#b8b8b4'], true);
      tube(60, 14, 280, '#fff8e0', 'rgba(255,230,170,0.4)'); tube(430, 14, 280, '#fff8e0', 'rgba(255,230,170,0.4)');
      shade(W, H, 0.4);
    },
    nest: () => {
      c.fillStyle = grad(0, 0, 0, H, [[0, '#f8e2b0'], [0.6, '#d8a860'], [1, '#7a4a1c']]); c.fillRect(0, 0, W, H); mul(0, 0, W, H, fine, 0.4);
      c.fillStyle = '#8e0a10'; c.fillRect(0, 26, W, 54); c.strokeStyle = '#f2c44a'; c.lineWidth = 3; c.strokeRect(6, 30, W - 12, 46); text('燕窩 · รังนกแท้ 100%', W / 2, 54, 30, '#ffe27a');
      for (let s = 0; s < 4; s++) { // back-lit glass shelves of jars and gift boxes
        const sy = 96 + s * 74;
        c.fillStyle = grad(0, sy, 0, sy + 70, [[0, '#fff6dc'], [1, '#f0c880']]); c.fillRect(20, sy, W - 40, 68);
        c.fillStyle = 'rgba(200,230,240,0.7)'; c.fillRect(20, sy + 64, W - 40, 5); c.fillStyle = 'rgba(90,60,20,0.5)'; c.fillRect(20, sy + 69, W - 40, 3);
        for (let x = 30; x < W - 70;) {
          if (R() < 0.45) { const bw = 46 + R() * 20; c.fillStyle = grad(x, 0, x + bw, 0, [[0, '#b0101a'], [0.5, '#e0222c'], [1, '#8a0a12']]); c.fillRect(x, sy + 16, bw, 48); c.strokeStyle = '#ffd24a'; c.lineWidth = 1.5; c.strokeRect(x + 4, sy + 20, bw - 8, 40); text('燕窩', x + bw / 2, sy + 40, 15, '#ffd24a', 900); x += bw + 8; }
          else { const jw = 26 + R() * 8; jar(x, sy + 14, jw, 50, pick(R, ['#fff4d8', '#f8e6b8', '#fffaf0']), pick(R, ['#b0101a', '#c89a2a'])); c.fillStyle = '#b0101a'; c.fillRect(x + 4, sy + 36, jw - 8, 12); x += jw + 7; }
        }
      }
      wood(0, 400, W, H - 400, '#6a3814', 44); c.fillStyle = grad(0, 392, 0, 408, [[0, '#f8e8c0'], [1, '#b88a48']]); c.fillRect(0, 392, W, 14);
      for (let i = 0; i < 5; i++) { const bx = 40 + i * 150; c.fillStyle = grad(bx, 0, bx + 90, 0, [[0, '#a00c14'], [0.5, '#d81c26'], [1, '#7a060c']]); c.fillRect(bx, 336, 90, 58); c.strokeStyle = '#ffd24a'; c.lineWidth = 2; c.strokeRect(bx + 5, 341, 80, 48); text('燕窩', bx + 45, 366, 22, '#ffd24a', 900); }
      figure(384, 300, 1.0, ['#f4f4f0', '#b0b0ac'], true);
      tube(80, 12, 250, '#fffbe8', 'rgba(255,240,190,0.4)'); tube(440, 12, 250, '#fffbe8', 'rgba(255,240,190,0.4)'); shade(W, H, 0.35);
    },
    pharm: () => {
      wood(0, 0, W, H, '#6e3c16'); c.fillStyle = grad(0, 0, 0, H, [[0, 'rgba(255,200,120,0.25)'], [1, 'rgba(20,8,0,0.35)']]); c.fillRect(0, 0, W, H);
      // top shelf: ceramic and glass jars of roots, bark, dried fruit
      c.fillStyle = '#3a1c08'; c.fillRect(0, 96, W, 8);
      for (let x = 14; x < W - 40;) { const jw = 34 + R() * 16; jar(x, 34 + R() * 6, jw, 60, pick(R, ['#c8843a', '#e8d8b0', '#7a4a20', '#d8b070', '#4a6a8a', '#b04828']), pick(R, ['#b0101a', '#8a6a2a', '#2a2a2a'])); c.fillStyle = '#f6eed8'; c.fillRect(x + 6, 64, jw - 12, 16); c.fillStyle = '#8a0a10'; c.fillRect(x + 9, 69, jw - 18, 2); c.fillRect(x + 9, 74, jw - 22, 2); x += jw + 6; }
      // the hundred-drawer cabinet: every drawer has a brass ring and paper labels
      const dw = 48, dh = 40;
      for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) {
        const dx = i * dw, dy = 110 + j * dh, tone = pick(R, ['#8a4c1c', '#7c4218', '#96561f', '#844a1a']);
        c.fillStyle = '#2a1204'; c.fillRect(dx, dy, dw, dh);
        c.fillStyle = grad(0, dy + 2, 0, dy + dh - 2, [[0, tone], [1, '#5c300e']]); c.fillRect(dx + 2, dy + 2, dw - 4, dh - 4);
        c.strokeStyle = 'rgba(255,210,150,0.2)'; c.lineWidth = 1; c.strokeRect(dx + 3, dy + 3, dw - 6, dh - 6);
        for (let g = 0; g < 3; g++) { c.strokeStyle = 'rgba(30,12,2,0.25)'; c.beginPath(); c.moveTo(dx + 3, dy + 6 + R() * (dh - 12)); c.lineTo(dx + dw - 3, dy + 6 + R() * (dh - 12)); c.stroke(); }
        for (const lx of [8, 28]) { c.fillStyle = R() < 0.85 ? '#efe2c0' : '#d8c8a0'; c.fillRect(dx + lx, dy + 6, 11, 14); c.fillStyle = '#3a1810'; c.fillRect(dx + lx + 3, dy + 8, 1.5, 10); c.fillRect(dx + lx + 6.5, dy + 8, 1.5, 8); }
        c.strokeStyle = '#d8a83a'; c.lineWidth = 2; c.beginPath(); c.arc(dx + dw / 2, dy + 29, 4.5, 0, 7); c.stroke(); c.fillStyle = '#fff0b0'; c.fillRect(dx + dw / 2 - 3, dy + 25, 2, 1.5);
      }
      // counter: dark wood, glass top, brass scale, abacus, paper packets
      wood(0, 404, W, H - 404, '#4a240a', 0); c.fillStyle = grad(0, 396, 0, 410, [[0, '#f0c070'], [1, '#8a5420']]); c.fillRect(0, 396, W, 12);
      for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(240,180,90,0.35)'; c.lineWidth = 2; c.strokeRect(14 + i * 126, 424, 112, 136); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.strokeRect(18 + i * 126, 428, 104, 128); }
      c.strokeStyle = '#d8a83a'; c.lineWidth = 3; c.beginPath(); c.moveTo(150, 396); c.lineTo(150, 330); c.moveTo(108, 338); c.lineTo(192, 338); c.stroke(); for (const px of [108, 192]) { c.beginPath(); c.moveTo(px, 338); c.lineTo(px - 14, 372); c.lineTo(px + 14, 372); c.closePath(); c.stroke(); c.fillStyle = '#c8962e'; c.beginPath(); c.ellipse(px, 374, 18, 5, 0, 0, 7); c.fill(); }
      for (let i = 0; i < 7; i++) { c.fillStyle = pick(R, ['#f0e4c4', '#e8d4a8', '#f8f0dc']); c.fillRect(440 + i * 38, 376 + (i % 2) * 4, 30, 20); c.fillStyle = '#a0101a'; c.fillRect(446 + i * 38, 382 + (i % 2) * 4, 18, 3); }
      figure(384, 318, 1.05, ['#e8e0c8', '#a8a088']);
      tube(120, 12, 220, '#fff0c8', 'rgba(255,214,140,0.4)'); tube(440, 12, 220, '#fff0c8', 'rgba(255,214,140,0.4)'); shade(W, H, 0.5);
    },
    tea: () => {
      wood(0, 0, W, H, '#5a3414'); c.fillStyle = grad(0, 0, 0, H, [[0, 'rgba(255,220,150,0.3)'], [1, 'rgba(20,8,0,0.3)']]); c.fillRect(0, 0, W, H);
      c.fillStyle = '#1d5a3b'; c.fillRect(0, 24, W, 50); c.strokeStyle = '#f6e7b0'; c.lineWidth = 2.5; c.strokeRect(6, 28, W - 12, 42); text('茶 · ชาจีน ชาอู่หลง ชามะลิ', W / 2, 50, 28, '#f6e7b0');
      for (let s = 0; s < 4; s++) { // shelves of tea caddies
        const sy = 92 + s * 76; c.fillStyle = '#2a1406'; c.fillRect(0, sy + 66, W, 9); c.fillStyle = 'rgba(255,220,160,0.25)'; c.fillRect(0, sy + 66, W, 2);
        c.fillStyle = grad(0, sy, 0, sy + 66, [[0, 'rgba(0,0,0,0.45)'], [0.4, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, sy, W, 66);
        for (let x = 12; x < W - 50;) {
          const tw = 38 + R() * 16, th = 44 + R() * 16, col = pick(R, ['#1d6a43', '#b4121b', '#d1a92a', '#24406a', '#3a2a1a', '#c86a1c']);
          c.fillStyle = grad(x, 0, x + tw, 0, [[0, 'rgba(0,0,0,0.6)'], [0.08, col], [0.28, '#fff4d0'], [0.4, col], [0.92, col], [1, 'rgba(0,0,0,0.6)']]); c.fillRect(x, sy + 66 - th, tw, th);
          c.fillStyle = '#c8b070'; c.fillRect(x - 1, sy + 62 - th, tw + 2, 6);
          c.fillStyle = '#f4ecd0'; c.fillRect(x + 6, sy + 78 - th, tw - 12, th - 26); text('茶', x + tw / 2, sy + 66 - th / 2 + 4, 17, col, 900);
          x += tw + 5 + R() * 6;
        }
      }
      wood(0, 404, W, H - 404, '#3c1e08', 40); c.fillStyle = grad(0, 396, 0, 410, [[0, '#e8b868'], [1, '#7a4a1c']]); c.fillRect(0, 396, W, 12);
      for (const [tx, col] of [[90, '#7a3a1a'], [190, '#2a4a3a'], [520, '#8a4a22']]) { // teapots and cups on the counter
        c.fillStyle = grad(tx - 30, 0, tx + 30, 0, [[0, '#1a0c04'], [0.3, col], [0.42, '#f0c898'], [0.55, col], [1, '#1a0c04']]); c.beginPath(); c.ellipse(tx, 372, 30, 24, 0, 0, 7); c.fill();
        c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.arc(tx + 34, 370, 13, -1.2, 1.2); c.stroke(); c.beginPath(); c.moveTo(tx - 26, 372); c.lineTo(tx - 46, 356); c.stroke(); c.fillStyle = col; c.fillRect(tx - 8, 344, 16, 6);
        for (let k = 0; k < 3; k++) { c.fillStyle = '#f0e8d8'; c.beginPath(); c.ellipse(tx + 70 + k * 24, 388, 9, 7, 0, 0, 3.15); c.fill(); }
      }
      for (const ux of [330, 420]) { c.fillStyle = grad(ux, 0, ux + 70, 0, [[0, '#4a3010'], [0.25, '#d8a83a'], [0.4, '#fff0b0'], [0.6, '#b8862a'], [1, '#3a2408']]); c.fillRect(ux, 300, 70, 96); c.fillStyle = '#8a6a2a'; c.fillRect(ux - 3, 294, 76, 8); c.fillRect(ux + 28, 280, 14, 14); }
      figure(384, 318, 1.0, ['#d8e4d0', '#98a490'], true);
      tube(120, 10, 220, '#fff4d8', 'rgba(255,220,150,0.4)'); tube(440, 10, 220, '#fff4d8', 'rgba(255,220,150,0.4)'); shade(W, H, 0.5);
    },
    noodle: () => {
      tiles(0, 0, W, H, 24, '#e6efe6'); c.fillStyle = grad(0, 0, 0, H, [[0, 'rgba(255,255,255,0.2)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(60,50,20,0.4)']]); c.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) { const sx = R() * W, sy = 150 + R() * 200; c.fillStyle = grad(0, sy, 0, sy + 120, [[0, 'rgba(110,80,30,0.22)'], [1, 'rgba(110,80,30,0)']]); c.fillRect(sx, sy, 3 + R() * 7, 120); } // grease runs
      // menu board
      c.fillStyle = '#fffbe8'; c.fillRect(420, 50, 318, 196); c.strokeStyle = '#b0121a'; c.lineWidth = 5; c.strokeRect(420, 50, 318, 196); c.fillStyle = '#b0121a'; c.fillRect(420, 50, 318, 40); text('เมนู · MENU', 579, 71, 25, '#fffbe8');
      [['บะหมี่หมูแดง', '60'], ['บะหมี่เป็ดย่าง', '80'], ['เกี๊ยวกุ้ง', '70'], ['ข้าวหมูกรอบ', '70'], ['ก๋วยเตี๋ยวเรือ', '50']].forEach(([n, p], i) => { text(n, 436, 110 + i * 28, 20, '#201010', 700, 'left'); text(p + '.-', 724, 110 + i * 28, 20, '#b0121a', 700, 'right'); c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(436, 123 + i * 28, 288, 1); });
      // glass cabinet of roast duck and crispy pork under a warm lamp
      c.fillStyle = grad(0, 56, 0, 270, [[0, '#ffe2a0'], [1, '#e89a3a']]); c.fillRect(30, 56, 350, 214); brushed(30, 46, 350, 14, 200); brushed(30, 264, 350, 12, 190); brushed(24, 46, 10, 230, 190); brushed(376, 46, 10, 230, 190);
      c.fillStyle = '#9aa2aa'; c.fillRect(40, 74, 330, 4);
      for (let i = 0; i < 7; i++) {
        const dx = 66 + i * 46, pork = i > 4;
        c.strokeStyle = '#70787e'; c.lineWidth = 2; c.beginPath(); c.moveTo(dx, 76); c.lineTo(dx, 96); c.stroke();
        if (pork) { c.fillStyle = grad(dx - 14, 0, dx + 14, 0, [[0, '#7a2a10'], [0.3, '#e8a050'], [0.5, '#f8d8a0'], [0.7, '#c86a28'], [1, '#6a200a']]); c.fillRect(dx - 14, 96, 28, 110); for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(90,30,10,0.5)'; c.fillRect(dx - 14, 108 + k * 17, 28, 2); } }
        else { c.fillStyle = grad(dx - 20, 0, dx + 20, 0, [[0, '#5a1c08'], [0.25, '#b85a1c'], [0.4, '#f0b060'], [0.6, '#a84a16'], [1, '#4a1404']]); c.beginPath(); c.ellipse(dx, 150, 19, 50, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(dx, 100, 7, 12, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,240,200,0.55)'; c.beginPath(); c.ellipse(dx - 6, 136, 3.5, 20, 0.1, 0, 7); c.fill(); }
      }
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 6; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(60 + i * 120, 262); c.lineTo(130 + i * 120, 62); c.stroke(); }
      // stainless counter with stock pots, bowls, a rack of condiments
      brushed(0, 398, W, 16, 214); brushed(0, 414, W, H - 414, 168, 0.2); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 414, W, 3); for (let i = 1; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(i * 192, 418, 2, H - 418); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(i * 192 + 2, 418, 1.5, H - 418); }
      for (const [px, pw, ph] of [[60, 110, 96], [200, 90, 80]]) { c.fillStyle = grad(px, 0, px + pw, 0, [[0, '#3a4048'], [0.2, '#b8c0c8'], [0.34, '#f4f8fc'], [0.5, '#9aa2aa'], [0.85, '#70787e'], [1, '#2a3038']]); c.fillRect(px, 398 - ph, pw, ph); c.fillStyle = '#d8dee4'; c.fillRect(px - 5, 394 - ph, pw + 10, 7); c.fillStyle = '#50585e'; c.fillRect(px - 12, 398 - ph * 0.7, 12, 6); c.fillRect(px + pw, 398 - ph * 0.7, 12, 6); steam(px + pw / 2, 392 - ph); }
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#e8eef0' : '#f8fcff'; c.beginPath(); c.ellipse(340 + i * 44, 394 - k * 7, 19, 7, 0, 0, 7); c.fill(); c.strokeStyle = '#2a5ab0'; c.lineWidth = 1; c.stroke(); }
      for (let i = 0; i < 6; i++) { const bx = 540 + i * 30; c.fillStyle = pick(R, ['#c03020', '#3a2a10', '#e8c040', '#f0f0e8', '#207038']); c.fillRect(bx, 354, 18, 44); c.fillStyle = '#d02020'; c.fillRect(bx + 3, 346, 12, 9); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(bx + 3, 358, 3, 34); }
      c.fillStyle = '#c1121a'; c.fillRect(424, 270, 60, 76); c.fillStyle = '#f6eed8'; c.fillRect(428, 290, 52, 52); text('๒๒', 454, 314, 26, '#c1121a'); // tear-off calendar
      figure(400, 316, 1.05, ['#f4f4f0', '#b4b4b0']);
      tube(60, 12, 290, '#ffffff', 'rgba(230,255,240,0.35)'); tube(420, 12, 290, '#ffffff', 'rgba(230,255,240,0.35)'); shade(W, H, 0.3);
    },
    seafood: () => {
      tiles(0, 0, W, H, 24, '#dcecf2'); c.fillStyle = grad(0, 0, 0, H, [[0, 'rgba(255,255,255,0.2)'], [1, 'rgba(10,40,70,0.4)']]); c.fillRect(0, 0, W, H);
      for (let t = 0; t < 4; t++) { // live tanks, two rows
        const tx = 24 + (t % 2) * 250, ty = 60 + Math.floor(t / 2) * 166, tw = 236, th = 150;
        c.fillStyle = grad(0, ty, 0, ty + th, [[0, '#7fe6ff'], [0.4, '#2aa6d8'], [1, '#0a4a86']]); c.fillRect(tx, ty, tw, th);
        for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + R() * 0.4})`; c.beginPath(); c.arc(tx + 20 + R() * 30 + (i % 2) * 150, ty + 10 + R() * (th - 14), 1.5 + R() * 3, 0, 7); c.fill(); }
        for (let i = 0; i < 7; i++) { const fx = tx + 24 + R() * (tw - 60), fy = ty + 30 + R() * (th - 50), fl = 26 + R() * 26, col = pick(R, ['#ff8a4a', '#d8e0e8', '#ffb060', '#b0c0d0', '#e85a3a']), dir = R() < 0.5 ? 1 : -1;
          c.fillStyle = grad(0, fy - 8, 0, fy + 8, [[0, col], [1, 'rgba(20,40,60,0.9)']]); c.beginPath(); c.ellipse(fx, fy, fl / 2, fl / 5.5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(fx - dir * fl / 2, fy); c.lineTo(fx - dir * (fl / 2 + 10), fy - 7); c.lineTo(fx - dir * (fl / 2 + 10), fy + 7); c.closePath(); c.fill(); c.fillStyle = '#0a0a0a'; c.fillRect(fx + dir * fl * 0.32, fy - 2.5, 2.4, 2.4); }
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(tx, ty, tw, 5); c.strokeStyle = '#30363c'; c.lineWidth = 6; c.strokeRect(tx, ty, tw, th);
        c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 8; c.beginPath(); c.moveTo(tx + 30, ty + th - 6); c.lineTo(tx + 90, ty + 8); c.stroke();
        glowDot(tx + tw / 2, ty + th / 2, 170, 'rgba(90,210,255,0.14)');
      }
      c.fillStyle = '#fffbe8'; c.fillRect(540, 60, 204, 240); c.strokeStyle = '#0c3f7a'; c.lineWidth = 5; c.strokeRect(540, 60, 204, 240); c.fillStyle = '#0c3f7a'; c.fillRect(540, 60, 204, 40); text('ซีฟู้ดสด', 642, 81, 25, '#fff');
      [['กุ้งเผา', '350'], ['ปูผัดผงกะหรี่', '480'], ['ปลากะพงนึ่ง', '420'], ['หอยทอด', '120'], ['หูฉลาม', '600']].forEach(([n, p], i) => { text(n, 552, 124 + i * 36, 19, '#201010', 700, 'left'); text(p, 734, 124 + i * 36, 19, '#b0121a', 700, 'right'); });
      brushed(0, 398, W, 16, 214); brushed(0, 414, W, H - 414, 160, 0.2);
      c.fillStyle = grad(0, 350, 0, 400, [[0, '#f4fbff'], [1, '#b8d8ea']]); c.fillRect(20, 356, 480, 44); // crushed ice
      for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '120,170,200'},${0.3 + R() * 0.5})`; c.fillRect(20 + R() * 478, 356 + R() * 42, 2 + R() * 4, 2 + R() * 3); }
      for (let i = 0; i < 9; i++) { const fx = 50 + i * 50, col = pick(R, ['#c8d0d8', '#ff8a5a', '#e0a0a0', '#a8b8c8']); c.fillStyle = grad(0, 360, 0, 384, [[0, '#f8fbff'], [0.5, col], [1, '#506070']]); c.beginPath(); c.ellipse(fx, 372, 24, 9, -0.15, 0, 7); c.fill(); c.fillStyle = '#101010'; c.fillRect(fx + 15, 368, 2.5, 2.5); }
      figure(520, 322, 1.0, ['#e8f0f4', '#a8b0b4']);
      tube(60, 12, 290, '#ffffff', 'rgba(210,240,255,0.4)'); tube(420, 12, 290, '#ffffff', 'rgba(210,240,255,0.4)'); shade(W, H, 0.3);
    },
    mart: () => {
      c.fillStyle = grad(0, 0, 0, H, [[0, '#f8fbf8'], [1, '#c8d4cc']]); c.fillRect(0, 0, W, H); mul(0, 0, W, H, fine, 0.3);
      for (const [y, col] of [[26, '#0f8a4a'], [40, '#f08a1c'], [50, '#d81c26']]) { c.fillStyle = col; c.fillRect(0, y, W, y === 26 ? 14 : 10); }
      text('มินิมาร์ท 24 ชม.', W / 2, 78, 26, '#0f7a4a');
      // drinks fridges: three glass doors, five shelves of bottles and cans each
      for (let d = 0; d < 3; d++) {
        const fx = 16 + d * 122, fy = 100, fw = 116, fh = 300;
        c.fillStyle = grad(0, fy, 0, fy + fh, [[0, '#f4fdff'], [1, '#bfe2f0']]); c.fillRect(fx, fy, fw, fh);
        for (let s = 0; s < 5; s++) { const sy = fy + 8 + s * 58; c.fillStyle = '#d8e0e4'; c.fillRect(fx + 4, sy + 50, fw - 8, 4);
          for (let i = 0; i < 7; i++) { const bx = fx + 8 + i * 15, col = pick(R, ['#d81c26', '#0f8a4a', '#f0b81c', '#2a5ab0', '#f07a1c', '#6a2a8a', '#1a1a1a', '#e8e8e8']), tall = R() < 0.6;
            c.fillStyle = grad(bx, 0, bx + 12, 0, [[0, 'rgba(0,0,0,0.5)'], [0.15, col], [0.35, '#ffffff'], [0.5, col], [1, 'rgba(0,0,0,0.5)']]); c.fillRect(bx, sy + (tall ? 8 : 22), 12, tall ? 42 : 28);
            if (tall) { c.fillStyle = pick(R, ['#f0f0f0', '#d81c26', '#2a5ab0']); c.fillRect(bx + 3.5, sy + 2, 5, 7); }
            c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(bx + 1, sy + 30, 10, 9); } }
        c.strokeStyle = '#e8ecf0'; c.lineWidth = 7; c.strokeRect(fx, fy, fw, fh); c.fillStyle = '#70787e'; c.fillRect(fx + fw - 14, fy + 110, 4, 80);
        c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 9; c.beginPath(); c.moveTo(fx + 20, fy + fh - 10); c.lineTo(fx + 70, fy + 12); c.stroke();
      }
      // shelves of snacks, noodles, toiletries: each product a printed pack
      for (let s = 0; s < 5; s++) {
        const sy = 104 + s * 60; c.fillStyle = '#eef2ee'; c.fillRect(392, sy + 50, 360, 8); c.fillStyle = '#f0b81c'; c.fillRect(392, sy + 52, 360, 4);
        for (let k = 0; k < 6; k++) { c.fillStyle = '#fff'; c.fillRect(398 + k * 60, sy + 52, 22, 5); }
        for (let x = 396; x < 742;) { const pw = 20 + R() * 22, ph = 30 + R() * 18, col = pick(R, ['#d81c26', '#f0b81c', '#0f8a4a', '#2a5ab0', '#f07a1c', '#e85a9a', '#7a3a1a', '#f0f0f0', '#30b0c0']);
          c.fillStyle = grad(x, 0, x + pw, 0, [[0, col], [0.3, '#ffffff'], [0.42, col], [1, 'rgba(0,0,0,0.35)']]); c.fillRect(x, sy + 50 - ph, pw, ph);
          c.fillStyle = pick(R, ['#fff', '#ffe27a', '#201010']); c.fillRect(x + 3, sy + 56 - ph, pw - 6, ph * 0.3); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + 4, sy + 60 - ph + ph * 0.34, pw - 8, 2); c.fillRect(x + 4, sy + 65 - ph + ph * 0.34, pw - 12, 2);
          x += pw + 2; }
      }
      // floor tiles + counter with a till, lottery tickets, a rack of sweets
      tiles(0, 404, W, H - 404, 43, '#dfe4dc', 0.25); c.fillStyle = grad(0, 404, 0, H, [[0, 'rgba(255,255,255,0.25)'], [1, 'rgba(0,10,0,0.3)']]); c.fillRect(0, 404, W, H - 404);
      c.fillStyle = grad(0, 420, 0, H, [[0, '#f4f6f4'], [1, '#aab4ac']]); c.fillRect(250, 420, 290, H - 420); c.fillStyle = '#0f8a4a'; c.fillRect(250, 420, 290, 12); c.fillStyle = '#f08a1c'; c.fillRect(250, 432, 290, 5);
      figure(330, 330, 0.95, ['#0f8a4a', '#0a5a30'], true);
      c.fillStyle = '#2a2e34'; c.fillRect(420, 366, 80, 54); c.fillStyle = '#7fe0b0'; c.fillRect(428, 374, 64, 22); text('฿ 87.00', 460, 385, 13, '#0a3020');
      for (let i = 0; i < 6; i++) { c.fillStyle = pick(R, ['#e85a9a', '#f0b81c', '#30b0c0', '#d81c26']); c.fillRect(262 + i * 15, 392, 12, 28); }
      tube(40, 10, 320, '#ffffff', 'rgba(240,255,250,0.4)'); tube(410, 10, 320, '#ffffff', 'rgba(240,255,250,0.4)'); shade(W, H, 0.22);
    },
    diner: () => {
      c.fillStyle = grad(0, 0, 0, H, [[0, '#f6ecd0'], [0.6, '#e0c890'], [1, '#8a6a3a']]); c.fillRect(0, 0, W, H); mul(0, 0, W, H, fine, 0.4);
      tiles(0, 250, W, 154, 22, '#c8dcd0');
      c.fillStyle = '#b0121a'; c.fillRect(0, 238, W, 12);
      // framed photographs, a red shrine with fairy lights, a wall fan, a big menu
      for (let i = 0; i < 4; i++) { const fx = 24 + i * 96; c.fillStyle = '#2a1a0a'; c.fillRect(fx, 60 + (i % 2) * 14, 78, 100); c.fillStyle = grad(fx, 60, fx + 78, 160, [[0, '#c8c0a8'], [1, '#6a6458']]); c.fillRect(fx + 6, 66 + (i % 2) * 14, 66, 88); figure(fx + 39, 104 + (i % 2) * 14, 0.6, ['#3a3a44', '#1a1a20'], i % 2 === 1); }
      c.fillStyle = '#b0121a'; c.fillRect(420, 44, 100, 120); c.fillStyle = '#f2c44a'; c.fillRect(428, 52, 84, 60); text('福', 470, 84, 46, '#b0121a', 900); for (let i = 0; i < 7; i++) glowDot(424 + i * 15, 124 + (i % 2) * 20, 9, pick(R, ['rgba(255,60,40,0.9)', 'rgba(255,200,60,0.9)']));
      c.fillStyle = '#fffbe8'; c.fillRect(540, 40, 208, 190); c.strokeStyle = '#b0121a'; c.lineWidth = 4; c.strokeRect(540, 40, 208, 190); text('รายการอาหาร', 644, 60, 20, '#b0121a');
      [['ข้าวผัดปู', '120'], ['ผัดไทยกุ้งสด', '90'], ['ต้มยำกุ้ง', '180'], ['เป็ดปักกิ่ง', '450'], ['ราดหน้าทะเล', '100']].forEach(([n, p], i) => { text(n, 552, 90 + i * 28, 18, '#201010', 700, 'left'); text(p, 738, 90 + i * 28, 18, '#b0121a', 700, 'right'); });
      // round tables with pink cloths, steel stools, a drinks fridge
      wood(0, 404, W, H - 404, '#5a3a1c', 34);
      for (const tx of [150, 430]) { c.fillStyle = grad(tx - 110, 0, tx + 110, 0, [[0, '#a04a5a'], [0.4, '#f0a8b8'], [1, '#903a4a']]); c.beginPath(); c.ellipse(tx, 420, 110, 22, 0, 0, 7); c.fill(); c.fillRect(tx - 96, 420, 192, 110); for (let k = 0; k < 7; k++) { c.fillStyle = 'rgba(90,20,40,0.25)'; c.fillRect(tx - 90 + k * 28, 430, 6, 100); } c.fillStyle = '#f8f8f4'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(tx - 60 + k * 40, 414, 14, 5, 0, 0, 7); c.fill(); } }
      for (const sx of [40, 276, 310, 560]) { brushed(sx, 470, 40, 8, 200); brushed(sx + 4, 478, 5, 90, 150); brushed(sx + 31, 478, 5, 90, 150); }
      c.fillStyle = grad(0, 250, 0, 404, [[0, '#f4fdff'], [1, '#bfe2f0']]); c.fillRect(630, 250, 110, 154); for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) { c.fillStyle = pick(R, ['#d81c26', '#0f8a4a', '#f0b81c', '#7a3a1a']); c.fillRect(638 + i * 14, 262 + s * 48, 10, 36); } c.strokeStyle = '#d81c26'; c.lineWidth = 6; c.strokeRect(630, 250, 110, 154);
      figure(384, 330, 1.0, ['#f4f4f0', '#b4b4b0']);
      tube(60, 12, 290, '#fffbe8', 'rgba(255,240,200,0.4)'); tube(420, 12, 290, '#fffbe8', 'rgba(255,240,200,0.4)'); shade(W, H, 0.35);
    },
  };
  SHOP_KINDS.forEach((kind, i) => {
    const x = (i % 2) * IW, y = Math.floor(i / 2) * IH;
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, IW, IH); c.clip(); c.textAlign = 'center'; c.textBaseline = 'middle';
    paint[kind]();
    c.restore();
    rough(x, y, IW, IH, 150); rough(x, y + 392, IW, 84, kind === 'gold' ? 40 : 90);
    D.interior[kind] = uvRect(AW, AH, x, y, IW, IH, 2);
    // the outer parts of the picture are folded round onto the side walls: [corner u, front u] for each
    const [cl, cr] = SIDE_CROP[kind], full = D.interior[kind], U = (px) => (x + Math.min(IW - 2, Math.max(2, px))) / AW;
    D.side[kind] = { l: [U(0), full[1], U(cl), full[3]], r: [U(IW), full[1], U(cr), full[3]] };
  });

  // =========================================================================
  // ROLLER SHUTTERS (1536, 0) + (1536, 512): 512 x 512 each
  // =========================================================================
  for (let v = 0; v < 2; v++) {
    const x = 1536, y = v * 512, S = 512, tone = v ? [96, 118, 124] : [132, 134, 138];
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, S, S); c.clip();
    for (let yy = 0; yy < S; yy += 12) { // corrugated slats: lit top roll, shadowed lap
      const k = 0.9 + R() * 0.2, col = (m) => `rgb(${Math.round(tone[0] * k * m)},${Math.round(tone[1] * k * m)},${Math.round(tone[2] * k * m)})`;
      c.fillStyle = grad(0, yy, 0, yy + 12, [[0, col(1.32)], [0.3, col(1.05)], [0.75, col(0.72)], [0.92, col(0.4)], [1, col(0.25)]]); c.fillRect(0, yy, S, 12);
    }
    mul(0, 0, S, S, grain, 0.4);
    for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(i * 170 + 2, 0, 3, S); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(i * 170 + 5, 0, 1.5, S); } // guide channels
    for (let i = 0; i < 60; i++) { const sx = R() * S, sy = R() < 0.4 ? S - 150 + R() * 100 : R() * S, sl = 20 + R() * 120; c.fillStyle = grad(0, sy, 0, sy + sl, [[0, `rgba(124,58,20,${0.25 + R() * 0.4})`], [1, 'rgba(124,58,20,0)']]); c.fillRect(sx, sy, 2 + R() * 9, sl); }
    c.fillStyle = grad(0, S - 90, 0, S, [[0, 'rgba(96,44,16,0)'], [1, 'rgba(70,32,12,0.7)']]); c.fillRect(0, S - 90, S, 90);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${R() < 0.6 ? '90,40,14' : '20,14,10'},${0.2 + R() * 0.5})`; const sy = S - R() * R() * S; c.fillRect(R() * S, sy, 1 + R() * 5, 1 + R() * 3); }
    // fly posters, a stencilled notice, a painted phone number
    for (let i = 0; i < 4; i++) { const px = 20 + R() * 400, py = 250 + R() * 150, pw = 50 + R() * 40, ph = 64 + R() * 40; c.save(); c.translate(px, py); c.rotate((R() - 0.5) * 0.12); c.fillStyle = pick(R, ['#d8cfae', '#c8b8c8', '#b8d0c4', '#e0c0a0']); c.fillRect(0, 0, pw, ph); c.fillStyle = pick(R, ['#a0101a', '#1a3a7a', '#101010']); c.fillRect(5, 6, pw - 10, 12); for (let k = 0; k < 5; k++) { c.fillStyle = 'rgba(20,20,20,0.6)'; c.fillRect(5, 26 + k * 8, (pw - 10) * (0.5 + R() * 0.5), 2.5); } c.fillStyle = 'rgba(60,50,40,0.3)'; c.fillRect(0, ph * 0.6, pw, ph * 0.4); c.restore(); }
    c.save(); c.translate(v ? 300 : 110, 214); c.fillStyle = 'rgba(240,236,220,0.85)'; c.fillRect(-90, -30, 180, 60); c.strokeStyle = '#b0121a'; c.lineWidth = 4; c.strokeRect(-84, -24, 168, 48); text(v ? 'ห้ามจอดรถ' : 'ห้ามจอดขวางประตู', 0, 0, v ? 30 : 20, '#b0121a'); c.restore();
    text(v ? 'โทร 02-222-5888' : 'ให้เช่า 081-555-0199', v ? 140 : 360, 226, 24, 'rgba(250,250,240,0.8)');
    // spray-can graffiti: fat soft-edged tags over everything
    const spray = (col, lw, pts) => { c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.shadowColor = col; c.shadowBlur = 6; c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach((p, i) => (i ? c.quadraticCurveTo(p[0], p[1], p[2], p[3]) : c.moveTo(p[0], p[1]))); c.stroke(); c.restore(); };
    for (let i = 0; i < 4; i++) {
      const gx = 30 + R() * 300, gy = 300 + R() * 130, col = pick(R, ['rgba(255,46,154,0.85)', 'rgba(47,243,255,0.8)', 'rgba(250,250,250,0.85)', 'rgba(20,20,24,0.9)', 'rgba(255,200,40,0.85)', 'rgba(80,220,120,0.8)']);
      const pts = [[gx, gy]]; let px = gx, py = gy;
      for (let k = 0; k < 7; k++) { const nx = px + 16 + R() * 34, ny = gy + (R() - 0.5) * 80; pts.push([px + (R() - 0.5) * 30, py + (R() - 0.5) * 70, nx, ny]); px = nx; py = ny; }
      spray(col, 5 + R() * 5, pts);
      for (let k = 0; k < 3; k++) { c.fillStyle = col; c.fillRect(gx + R() * 150, gy + 20 + R() * 20, 2.5, 14 + R() * 40); } // drips
    }
    spray('rgba(250,250,250,0.9)', 9, [[60, 480], [80, 420, 110, 470], [130, 500, 150, 440], [170, 420, 190, 480], [210, 500, 236, 450]]);
    if (v === 0) { c.fillStyle = '#1c1c20'; c.fillRect(S / 2 - 22, S - 38, 44, 16); c.fillStyle = '#c8a030'; c.fillRect(S / 2 - 9, S - 24, 18, 20); c.strokeStyle = '#8a8a90'; c.lineWidth = 3; c.beginPath(); c.arc(S / 2, S - 26, 7, Math.PI, 0); c.stroke(); }
    c.restore();
    rough(x, y, S, S, 110);
    for (let i = 0; i < 40; i++) { r.fillStyle = 'rgba(225,225,225,0.6)'; r.fillRect((x + R() * S) / 2, (y + S - R() * R() * S) / 2, 2 + R() * 6, 4 + R() * 20); }
    D.shutters.push(uvRect(AW, AH, x, y, S, S, 2));
  }

  // =========================================================================
  // MATERIAL TILES, 256 x 256
  // =========================================================================
  const slots = [];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 2; i++) slots.push([1536 + i * 256, 1024 + j * 256]);
  for (let i = 0; i < 6; i++) slots.push([i * 256, 2304]);
  for (let i = 0; i < 8; i++) slots.push([i * 256, 2560]);
  let si = 0;
  const tile = (key, rgh, fn, inset = 3) => {
    const [x, y] = slots[si++];
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); c.textAlign = 'center'; c.textBaseline = 'middle'; fn(); c.restore();
    rough(x, y, 256, 256, rgh);
    D[key] = uvRect(AW, AH, x, y, 256, 256, inset);
    return [x, y];
  };
  tile('steel', 62, () => { brushed(0, 0, 256, 256, 172, 0.07); for (let i = 0; i < 8; i++) glowDot(R() * 256, R() * 256, 20 + R() * 30, `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},0.07)`); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, 0, 256, 2); c.fillRect(0, 254, 256, 2); });
  tile('wood', 170, () => { wood(0, 0, 256, 256, '#9a6634', 43); mul(0, 0, 256, 256, grain, 0.3); });
  tile('drawers', 150, () => {
    wood(0, 0, 256, 256, '#7a4418');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const dx = i * 64, dy = j * 64; c.strokeStyle = '#2a1204'; c.lineWidth = 3; c.strokeRect(dx + 1.5, dy + 1.5, 61, 61); c.strokeStyle = 'rgba(255,210,150,0.25)'; c.lineWidth = 1; c.strokeRect(dx + 5, dy + 5, 54, 54); c.fillStyle = '#efe2c0'; c.fillRect(dx + 14, dy + 10, 14, 20); c.fillRect(dx + 36, dy + 10, 14, 20); c.fillStyle = '#3a1810'; c.fillRect(dx + 19, dy + 13, 2, 14); c.fillRect(dx + 41, dy + 13, 2, 12); c.strokeStyle = '#d8a83a'; c.lineWidth = 2.5; c.beginPath(); c.arc(dx + 32, dy + 45, 6, 0, 7); c.stroke(); }
  });
  tile('lacquer', 40, () => {
    c.fillStyle = grad(0, 0, 0, 256, [[0, '#d81c26'], [1, '#9a0c14']]); c.fillRect(0, 0, 256, 256); mul(0, 0, 256, 256, fine, 0.4);
    c.strokeStyle = '#f2c44a'; c.lineWidth = 4; c.strokeRect(10, 10, 236, 236); c.lineWidth = 1.5; c.strokeRect(20, 20, 216, 216);
    for (const [cx, cy] of [[30, 30], [226, 30], [30, 226], [226, 226]]) { c.strokeRect(cx - 9, cy - 9, 18, 18); c.strokeRect(cx - 4, cy - 4, 8, 8); }
    for (let i = 0; i < 12; i++) glowDot(R() * 256, R() * 256, 18 + R() * 30, 'rgba(255,120,110,0.1)');
  });
  tile('goldTray', 70, () => {
    c.fillStyle = '#5c060c'; c.fillRect(0, 0, 256, 256); mul(0, 0, 256, 256, grain, 0.5);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const gx = 16 + i * 32, gy = 16 + j * 32, col = pick(R, ['#ffd24a', '#ffc21f', '#ffe98a']);
      if (j % 3 === 2) { c.strokeStyle = col; c.lineWidth = 3.5; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(gx - 13, gy); c.lineTo(gx + 13, gy); c.stroke(); c.setLineDash([]); }
      else { c.strokeStyle = col; c.lineWidth = 3.6; c.beginPath(); c.arc(gx, gy, 9, 0, 7); c.stroke(); c.strokeStyle = 'rgba(120,60,0,0.6)'; c.lineWidth = 1; c.beginPath(); c.arc(gx, gy, 11, 0.4, 2.6); c.stroke(); }
      c.fillStyle = '#fffbe0'; c.fillRect(gx - 5, gy - 10, 3, 2.5); }
    c.strokeStyle = '#c8ccd4'; c.lineWidth = 5; c.strokeRect(2, 2, 252, 252);
  });
  tile('glass', 24, () => {
    c.fillStyle = grad(0, 0, 256, 256, [[0, '#eefaff'], [0.5, '#c4dfea'], [1, '#e4f4fa']]); c.fillRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 4; i++) { c.lineWidth = 6 + R() * 16; c.beginPath(); c.moveTo(-20 + i * 80, 256); c.lineTo(70 + i * 80, 0); c.stroke(); }
    c.strokeStyle = '#a8b0b8'; c.lineWidth = 6; c.strokeRect(0, 0, 256, 256);
  });
  tile('shelf', 120, () => {
    c.fillStyle = '#eef2ee'; c.fillRect(0, 0, 256, 256);
    for (let s = 0; s < 4; s++) { const sy = s * 64; c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, sy, 256, 14); c.fillStyle = '#f0b81c'; c.fillRect(0, sy + 58, 256, 6);
      for (let x = 2; x < 250;) { const pw = 16 + R() * 18, ph = 34 + R() * 12, col = pick(R, ['#d81c26', '#f0b81c', '#0f8a4a', '#2a5ab0', '#f07a1c', '#e85a9a', '#7a3a1a', '#30b0c0']); c.fillStyle = grad(x, 0, x + pw, 0, [[0, col], [0.3, '#fff'], [0.42, col], [1, 'rgba(0,0,0,0.4)']]); c.fillRect(x, sy + 58 - ph, pw, ph); c.fillStyle = pick(R, ['#fff', '#ffe27a']); c.fillRect(x + 3, sy + 63 - ph, pw - 6, ph * 0.3); x += pw + 2; } }
  });
  tile('bamboo', 190, () => {
    c.fillStyle = '#c89a58'; c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 16; i++) { const over = (i + j) % 2; c.fillStyle = over ? `rgb(${216 + R() * 24},${172 + R() * 20},${104 + R() * 16})` : `rgb(${150 + R() * 20},${108 + R() * 16},${56 + R() * 12})`; c.fillRect(i * 16 + (j % 2 ? 8 : 0) - 8, j * 8, 16, 7); }
    for (const y of [0, 120, 244]) { c.fillStyle = grad(0, y, 0, y + 12, [[0, '#e8c080'], [0.5, '#a87838'], [1, '#6a4418']]); c.fillRect(0, y, 256, 12); }
  });
  tile('burlap', 235, () => {
    c.fillStyle = '#b89a6a'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 3) { c.fillStyle = `rgba(60,40,14,${0.18 + R() * 0.2})`; c.fillRect(i, 0, 1.2, 256); c.fillStyle = `rgba(250,230,180,${0.1 + R() * 0.2})`; c.fillRect(0, i, 256, 1.2); }
    c.strokeStyle = 'rgba(140,20,20,0.6)'; c.lineWidth = 3; c.strokeRect(70, 86, 116, 84); text('ข้าวหอมมะลิ', 128, 116, 19, 'rgba(140,20,20,0.75)'); text('50 กก.', 128, 146, 19, 'rgba(30,60,140,0.7)');
    for (let i = 0; i < 10; i++) glowDot(R() * 256, R() * 256, 20 + R() * 40, 'rgba(40,24,6,0.14)');
  });
  tile('crate', 150, () => { // plastic bottle crate: slots and ribs (tinted by the vertex colour)
    c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(14 + i * 62, 30 + j * 110, 42, 70); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(14 + i * 62, 100 + j * 110, 42, 3); }
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 122, 256, 5); c.fillRect(0, 0, 256, 6); c.fillRect(0, 250, 256, 6);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(0,0,0,${R() * 0.14})`; c.fillRect(R() * 256, R() * 256, 2 + R() * 8, 1.5); }
  });
  tile('tile', 55, () => { tiles(0, 0, 256, 256, 32, '#e8efe8'); for (let i = 0; i < 14; i++) { const sx = R() * 256; c.fillStyle = grad(0, 0, 0, 256, [[0, 'rgba(110,80,30,0)'], [1, `rgba(110,80,30,${0.1 + R() * 0.2})`]]); c.fillRect(sx, 0, 4 + R() * 10, 256); } });
  tile('floor', 100, () => { tiles(0, 0, 256, 256, 64, '#b9b3a6', 0.5); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${pick(R, ['60,50,40', '230,225,210', '120,60,40'])},${0.15 + R() * 0.3})`; c.fillRect(R() * 256, R() * 256, 1 + R() * 3, 1 + R() * 3); } for (let i = 0; i < 10; i++) glowDot(R() * 256, R() * 256, 20 + R() * 40, 'rgba(20,14,8,0.2)'); });
  tile('canvas', 220, () => { // striped awning / umbrella canvas (white-based: the vertex colour dyes it)
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#bcbcbc'; c.fillRect(i * 32, 0, 32, 256); }
    for (let i = 0; i < 256; i += 2) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(0, i, 256, 1); }
    for (let i = 0; i < 18; i++) { const sx = R() * 256, sl = 40 + R() * 160; c.fillStyle = grad(0, 0, 0, sl, [[0, `rgba(40,30,20,${0.1 + R() * 0.2})`], [1, 'rgba(40,30,20,0)']]); c.fillRect(sx, 0, 3 + R() * 10, sl); }
    for (let i = 0; i < 8; i++) glowDot(R() * 256, R() * 256, 20 + R() * 40, 'rgba(30,24,16,0.14)');
  });
  tile('menu', 130, () => {
    c.fillStyle = '#fff6d0'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#c1121a'; c.fillRect(0, 0, 256, 50); text('ก๋วยเตี๋ยว · ข้าวมันไก่', 128, 26, 23, '#fff6d0');
    [['ผัดไทย', '50'], ['ข้าวมันไก่', '50'], ['หมูปิ้ง', '10'], ['ส้มตำ', '40'], ['น้ำแข็งใส', '25'], ['ชาเย็น', '25']].forEach(([n, p], i) => { text(n, 14, 76 + i * 32, 23, '#201010', 700, 'left'); text(p + '฿', 244, 76 + i * 32, 23, '#c1121a', 700, 'right'); });
    mul(0, 0, 256, 256, grain, 0.2);
  });
  tile('poster', 180, () => {
    c.fillStyle = '#cfc6ae'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9; i++) { const px = R() * 190, py = R() * 190, pw = 60 + R() * 60, ph = 70 + R() * 70; c.save(); c.translate(px, py); c.rotate((R() - 0.5) * 0.2); c.fillStyle = pick(R, ['#e8dcc0', '#d8a8a0', '#a8c0d8', '#e8d070', '#b8d8b0', '#f0f0e8']); c.fillRect(0, 0, pw, ph); c.fillStyle = pick(R, ['#a0101a', '#1a3a7a', '#101010', '#0f6a3a']); c.fillRect(6, 8, pw - 12, 16); for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(20,20,20,0.55)'; c.fillRect(6, 32 + k * 9, (pw - 12) * (0.4 + R() * 0.6), 3); } c.restore(); }
    mul(0, 0, 256, 256, grain, 0.45);
  });
  tile('ice', 50, () => {
    c.fillStyle = '#e4f2fa'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) { c.fillStyle = `rgba(${R() < 0.55 ? '255,255,255' : '110,160,196'},${0.3 + R() * 0.5})`; c.fillRect(R() * 256, R() * 256, 2 + R() * 6, 2 + R() * 5); }
    for (let i = 0; i < 9; i++) { const fx = 30 + R() * 190, fy = 20 + i * 27, col = pick(R, ['#c8d0d8', '#ff8a5a', '#e0a0a0', '#a8b8c8']), a = (R() - 0.5) * 0.5; c.save(); c.translate(fx, fy); c.rotate(a); c.fillStyle = grad(0, -10, 0, 10, [[0, '#f8fbff'], [0.5, col], [1, '#506070']]); c.beginPath(); c.ellipse(0, 0, 40, 10, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-38, 0); c.lineTo(-54, -9); c.lineTo(-54, 9); c.closePath(); c.fill(); c.fillStyle = '#101010'; c.fillRect(28, -4, 3, 3); c.restore(); }
  });
  tile('food', 120, () => { // trays of cooked food: curries, stir-fries, rice
    c.fillStyle = '#b8c0c8'; c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const tx = 6 + i * 84, ty = 6 + j * 126, base = pick(R, ['#c8581c', '#7a8a2a', '#d8a030', '#8a3a1a', '#e8e0c8', '#b02a1a']);
      c.fillStyle = base; c.fillRect(tx, ty, 76, 114);
      for (let k = 0; k < 150; k++) { c.fillStyle = pick(R, ['rgba(255,220,140,0.6)', 'rgba(60,20,6,0.45)', 'rgba(60,140,40,0.7)', 'rgba(220,40,30,0.7)', 'rgba(255,255,240,0.5)']); c.beginPath(); c.ellipse(tx + 4 + R() * 68, ty + 4 + R() * 106, 2 + R() * 5, 1.5 + R() * 3, R() * 3, 0, 7); c.fill(); }
      c.strokeStyle = '#e8eef4'; c.lineWidth = 4; c.strokeRect(tx, ty, 76, 114); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.strokeRect(tx + 3, ty + 3, 70, 108); }
  });
  tile('tank', 30, () => {
    c.fillStyle = grad(0, 0, 0, 256, [[0, '#7fe6ff'], [0.4, '#2aa6d8'], [1, '#0a4a86']]); c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + R() * 0.4})`; c.beginPath(); c.arc(30 + R() * 30, R() * 256, 1.5 + R() * 3.5, 0, 7); c.fill(); }
    for (let i = 0; i < 8; i++) { const fx = 40 + R() * 180, fy = 40 + R() * 190, fl = 34 + R() * 30, col = pick(R, ['#ff8a4a', '#d8e0e8', '#ffb060', '#e85a3a']), dir = R() < 0.5 ? 1 : -1; c.fillStyle = grad(0, fy - 9, 0, fy + 9, [[0, col], [1, 'rgba(20,40,60,0.9)']]); c.beginPath(); c.ellipse(fx, fy, fl / 2, fl / 5.5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(fx - dir * fl / 2, fy); c.lineTo(fx - dir * (fl / 2 + 11), fy - 8); c.lineTo(fx - dir * (fl / 2 + 11), fy + 8); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(0, 0, 256, 6); c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 12; c.beginPath(); c.moveTo(30, 250); c.lineTo(110, 6); c.stroke();
  });
  tile('ducks', 60, () => { // warm-lit cabinet of roast ducks, seen through glass
    c.fillStyle = grad(0, 0, 0, 256, [[0, '#ffe2a0'], [1, '#e89a3a']]); c.fillRect(0, 0, 256, 256); c.fillStyle = '#9aa2aa'; c.fillRect(0, 16, 256, 5);
    for (let i = 0; i < 5; i++) { const dx = 28 + i * 50; c.strokeStyle = '#70787e'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(dx, 18); c.lineTo(dx, 46); c.stroke(); c.fillStyle = grad(dx - 22, 0, dx + 22, 0, [[0, '#5a1c08'], [0.25, '#b85a1c'], [0.4, '#f0b060'], [0.6, '#a84a16'], [1, '#4a1404']]); c.beginPath(); c.ellipse(dx, 124, 21, 70, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(dx, 52, 8, 14, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,240,200,0.55)'; c.beginPath(); c.ellipse(dx - 7, 104, 4, 28, 0.1, 0, 7); c.fill(); }
    brushed(0, 214, 256, 42, 190); for (let i = 0; i < 6; i++) { c.fillStyle = pick(R, ['#c8581c', '#e8d0a0', '#7a8a2a']); c.beginPath(); c.ellipse(24 + i * 42, 212, 18, 8, 0, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 9; for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(30 + i * 120, 250); c.lineTo(100 + i * 120, 6); c.stroke(); }
  });
  // small swatches share the last tile: white, gloss white, grimy paint, ribbed plastic
  {
    const [x, y] = slots[si++];
    c.fillStyle = '#fff'; c.fillRect(x, y, 128, 256);
    rough(x, y, 128, 128, 200); rough(x, y + 128, 128, 128, 56);
    c.fillStyle = '#e4e4e4'; c.fillRect(x + 128, y, 128, 256);
    c.save(); c.beginPath(); c.rect(x + 128, y, 128, 128); c.clip();
    for (let i = 0; i < 60; i++) glowDot(x + 128 + R() * 128, y + R() * 128, 8 + R() * 36, `rgba(${R() < 0.65 ? '20,16,14' : '255,255,255'},${0.05 + R() * 0.12})`);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(${R() < 0.6 ? '0,0,0' : '255,255,255'},${0.05 + R() * 0.2})`; c.fillRect(x + 128 + R() * 126, y + R() * 126, 1 + R() * 2.5, 1 + R() * 2.5); }
    for (let i = 0; i < 12; i++) { const dx = x + 130 + R() * 122, dl = 30 + R() * 80; c.fillStyle = grad(0, y, 0, y + dl, [[0, `rgba(30,20,12,${0.12 + R() * 0.2})`], [1, 'rgba(30,20,12,0)']]); c.fillRect(dx, y, 2 + R() * 5, dl); }
    c.restore();
    for (let i = 0; i < 128; i += 32) { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(x + 128 + i, y + 128, 1.5, 128); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x + 130 + i, y + 128, 1.5, 128); } // moulded plastic: faint ribs, scuffs, grubby patches
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${R() < 0.6 ? '0,0,0' : '255,255,255'},${0.04 + R() * 0.12})`; c.fillRect(x + 128 + R() * 124, y + 128 + R() * 124, 2 + R() * 9, 1 + R()); }
    for (let i = 0; i < 14; i++) glowDot(x + 148 + R() * 88, y + 148 + R() * 88, 8 + R() * 14, 'rgba(20,14,10,0.1)');
    rough(x + 128, y, 128, 128, 180); rough(x + 128, y + 128, 128, 128, 80);
    D.white = uvRect(AW, AH, x + 40, y + 40, 48, 48, 0);
    D.gloss = uvRect(AW, AH, x + 40, y + 168, 48, 48, 0);
    D.grime = uvRect(AW, AH, x + 128, y, 128, 128, 6);
    D.plastic = uvRect(AW, AH, x + 128, y + 128, 128, 128, 4);
  }
  // normal map from the finished picture (half size), swatches kept flat
  const [hv, h] = mk(AW / 2, AH / 2);
  h.drawImage(cv, 0, 0, AW / 2, AH / 2);
  return {
    texture: toTex(cv, { aniso: Math.min(8, maxAniso) }),
    normal: dataTex(heightToNormal(hv, 2.4, false), { aniso: Math.min(4, maxAniso) }),
    rough: dataTex(rv),
    rects: D,
  };
}
