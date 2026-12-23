// districts/kstex.js — STAGE 6b: the one atlas that is Khao San's and Rattanakosin's own (2048 x 2048, painted when the track
// is first chosen). Nothing on it is the Chinatown art: the guesthouse fronts, the bars, the avenue's 1930s buildings, the
// temple wall, the gilded frames, the carts' boards and the banners are all painted here. No real brands, no real people.
//   signs      projecting neon signs for the strip (hostels, massage, tattoo, roti, bars: made-up names)
//   decals     everything else, by name (see the bottom of the file)
import { mk, toTex, uvRect, fit, neonText, neonRect, drawVSign, drawHSign, FONT } from '../textures.js';

const PINK = '#ff2e9a', CYAN = '#2ff3ff', GOLD = '#ffcf3a', RED = '#ff3a3a', GREEN = '#3dff8a', WHITE = '#ffffff', VIOLET = '#b06aff', ORANGE = '#ff8a2a';
const VSIGNS = [
  { t: 'HOSTEL', bg: '#061226', fg: CYAN, edge: CYAN, glow: 0x2ff3ff },
  { t: 'นวด', sub: 'MASSAGE', bg: '#04180e', fg: GREEN, edge: GREEN, glow: 0x3dff8a },
  { t: 'TATTOO', bg: '#14061c', fg: PINK, edge: VIOLET, glow: 0xff2e9a },
  { t: 'ROOMS', sub: 'ห้องพัก', bg: '#1a0f02', fg: GOLD, edge: ORANGE, glow: 0xffcf3a },
  { t: 'REGGAE', sub: 'BAR', bg: '#06140a', fg: GOLD, edge: GREEN, glow: 0x9dff5a },
  { t: 'โรตี', sub: 'ROTI', bg: '#9c0b13', fg: WHITE, edge: GOLD, glow: 0xff3a3a },
  { t: 'TRAVEL', bg: '#f3f3f3', fg: '#0c4aa8', edge: WHITE, glow: 0xffffff, solid: 1 },
  { t: 'ผัดไทย', sub: 'PAD THAI', bg: '#1c0a02', fg: ORANGE, edge: GOLD, glow: 0xff8a2a },
  { t: 'LIVE', sub: 'MUSIC', bg: '#0a0620', fg: VIOLET, edge: PINK, glow: 0xb06aff },
];
const HSIGNS = [
  { a: 'MONKEY BUCKET', b: 'BAR · LIVE DJ', bg: '#14060c', fg: PINK, fg2: CYAN, edge: PINK, glow: 0xff2e9a },
  { a: 'BANANA LEAF', b: 'GUEST HOUSE', bg: '#04180e', fg: GREEN, fg2: GOLD, edge: GREEN, glow: 0x3dff8a },
  { a: 'TOM YUM CLUB', b: 'ดนตรีสด · LIVE MUSIC', bg: '#1a0a04', fg: ORANGE, fg2: WHITE, edge: ORANGE, glow: 0xff8a2a },
  { a: 'นวดแผนไทย', b: 'FOOT MASSAGE', bg: '#0a0620', fg: VIOLET, fg2: WHITE, edge: VIOLET, glow: 0xb06aff },
  { a: 'GECKO HOSTEL', b: 'ROOMS · AIR-CON', bg: '#04142c', fg: CYAN, fg2: GOLD, edge: CYAN, glow: 0x2ff3ff },
  { a: 'MAGIC ROTI', b: 'โรตีกล้วย · BANANA', bg: '#9c0b13', fg: WHITE, fg2: GOLD, edge: GOLD, glow: 0xff3a3a },
  { a: 'ISLAND TICKETS', b: 'BUS · BOAT · TRAIN', bg: '#f3f3f3', fg: '#0c4aa8', fg2: '#d0101c', edge: WHITE, glow: 0xffffff, solid: 1 },
];

export function buildKsAtlas(maxAniso = 4) {
  const S = 2048, [cv, c] = mk(S, S);
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  const signs = [], D = {};
  VSIGNS.forEach((s, i) => { drawVSign(c, i * 204, 0, s); signs.push({ vertical: true, w: 1.1, h: 3.85, glow: s.glow, solid: !!s.solid, uv: uvRect(S, S, i * 204, 0, 200, 700) }); });
  HSIGNS.forEach((s, i) => {
    const x = (i % 4) * 512, y = 704 + Math.floor(i / 4) * 302;
    drawHSign(c, x, y, s);
    signs.push({ vertical: false, w: 3.4, h: 2.0, glow: s.glow, solid: !!s.solid, uv: uvRect(S, S, x, y, 512, 300) });
  });
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const rect = (key, x, y, w, h, inset = 1) => { D[key] = uvRect(S, S, x, y, w, h, inset); };
  const grad = (x, y, w, h, a, b, vert = true) => { const g = vert ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, y, w, h); };
  const txt = (s, x, y, maxW, px, col, w = 900) => { fit(c, s, maxW, px, w); c.fillStyle = col; c.fillText(s, x, y); };
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  /** Grime: streaks running down, blotches. */
  const grime = (x, y, w, h, n = 40, a = 0.1) => {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    for (let i = 0; i < n; i++) { const gx = x + rnd() * w, gy = y + rnd() * h * 0.7, gl = 20 + rnd() * h * 0.4; const g = c.createLinearGradient(0, gy, 0, gy + gl); g.addColorStop(0, `rgba(10,6,14,${a * (0.5 + rnd())})`); g.addColorStop(1, 'rgba(10,6,14,0)'); c.fillStyle = g; c.fillRect(gx, gy, 2 + rnd() * 9, gl); }
    c.restore();
  };

  // ================================================================================================================
  // the 8th sign slot (1536, 1006, 512 x 300): the banners that hang across the strip, and the soi's arch
  // ================================================================================================================
  { const x = 1536, y = 1006;
    c.fillStyle = '#b00d16'; c.fillRect(x, y, 512, 96); c.strokeStyle = GOLD; c.lineWidth = 5; c.strokeRect(x + 6, y + 6, 500, 84);
    txt('ถนนข้าวสาร · KHAO SAN ROAD', x + 256, y + 50, 470, 50, '#ffe27a'); rect('banKhao', x, y, 512, 96);
    grad(x, y + 100, 512, 96, '#0a1a5a', '#2a0c5a', false); c.strokeStyle = CYAN; c.lineWidth = 4; c.strokeRect(x + 6, y + 106, 500, 84);
    txt('ดนตรีสดทุกคืน · LIVE MUSIC TONIGHT', x + 256, y + 150, 470, 44, '#eaf8ff'); rect('banLive', x, y + 100, 512, 96);
    c.fillStyle = '#062412'; c.fillRect(x, y + 200, 512, 100); neonRect(c, x + 8, y + 208, 496, 84, GREEN, 4, 10);
    fit(c, 'SOI RAMBUTAN · ซอยเงาะ', 460, 54); neonText(c, 'SOI RAMBUTAN · ซอยเงาะ', x + 256, y + 252, GOLD, 12, 0.4); rect('arch', x, y + 200, 512, 100); }

  // ================================================================================================================
  // Khao San: five upper facades (256 x 512 each: three floors over the shop), lit from the street below
  // ================================================================================================================
  const FY = 1312, FH = 512;
  const WALLS = [['#d8c27a', '#7a6a3a'], ['#5fb8b0', '#2a5a5a'], ['#e0a0a8', '#7a4a58'], ['#d8d4c8', '#6a6a70'], ['#8aa8d8', '#3a4a70']];
  const PAINTED = [['GUEST HOUSE', 'ที่พัก · ROOMS 250฿', '#7a1420'], ['HOSTEL', 'DORM · WIFI · AIR-CON', '#0c3a6a'], ['TATTOO · PIERCING', 'สัก · HENNA', '#3a0c4a'], ['LAUNDRY 40฿/KG', 'ซักรีด · 24 HR', '#0c4a2a'], ['TRAVEL · VISA', 'TICKETS · ตั๋ว', '#6a3a0c']];
  WALLS.forEach(([top, _unused], i) => {
    const x = i * 256;
    grad(x, FY, 256, FH, WALLS[i][1], top);                              // darker up top, lit from the neon below
    for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.04})`; c.fillRect(x + rnd() * 256, FY, 1 + rnd() * 2, FH); } // render-coat streaks
    grime(x, FY, 256, FH, 34, 0.16);
    c.fillStyle = 'rgba(20,14,24,0.85)'; c.fillRect(x, FY, 256, 16); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x, FY + 16, 256, 3); // parapet coping
    for (let f = 0; f < 3; f++) {
      const wy = FY + 44 + f * 150, lit = [(i + f) % 3 !== 0, (i * 2 + f) % 4 !== 1];
      // the floor's balcony slab + rail
      c.fillStyle = 'rgba(20,14,24,0.7)'; c.fillRect(x + 8, wy + 112, 240, 7);
      c.strokeStyle = 'rgba(16,12,20,0.9)'; c.lineWidth = 2; for (let r = 0; r < 3; r++) { c.beginPath(); c.moveTo(x + 10, wy + 84 + r * 9); c.lineTo(x + 246, wy + 84 + r * 9); c.stroke(); }
      for (let px = x + 12; px < x + 248; px += 13) { c.beginPath(); c.moveTo(px, wy + 82); c.lineTo(px, wy + 112); c.stroke(); }
      for (let wI = 0; wI < 2; wI++) {
        const wx = x + 26 + wI * 118, on = lit[wI];
        c.fillStyle = '#16121c'; c.fillRect(wx - 5, wy - 5, 96, 96);
        if (on) { const g = c.createLinearGradient(0, wy, 0, wy + 86); const warm = (i + f + wI) % 3 === 0; g.addColorStop(0, warm ? '#ffe2a0' : '#cfe8ff'); g.addColorStop(1, warm ? '#e08a3a' : '#7aa8d8'); c.fillStyle = g; }
        else c.fillStyle = '#1a2030';
        c.fillRect(wx, wy, 86, 86);
        if (on) { c.fillStyle = 'rgba(120,40,60,0.55)'; c.fillRect(wx, wy, 26 + ((i + f) % 3) * 10, 86); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(wx + 50, wy + 40, 16, 46); } // a curtain, someone's rucksack on the sill
        c.strokeStyle = '#0c0a10'; c.lineWidth = 3; c.strokeRect(wx, wy, 86, 86); c.beginPath(); c.moveTo(wx + 43, wy); c.lineTo(wx + 43, wy + 86); c.stroke();
        if ((i + f + wI) % 2 === 0) { // air-con unit + drip stain
          c.fillStyle = '#b8bcc0'; c.fillRect(wx + 56, wy + 92, 30, 18); c.fillStyle = '#3a3c44'; c.fillRect(wx + 60, wy + 95, 16, 12);
          const g = c.createLinearGradient(0, wy + 110, 0, wy + 150); g.addColorStop(0, 'rgba(10,8,12,0.45)'); g.addColorStop(1, 'rgba(10,8,12,0)'); c.fillStyle = g; c.fillRect(wx + 66, wy + 110, 5, 40);
        }
      }
      if ((i + f) % 2 === 1) for (let k = 0; k < 4; k++) { c.fillStyle = ['#e04040', '#f0f0f0', '#40a0e0', '#f0c040'][(k + i) % 4]; c.fillRect(x + 40 + k * 46, wy + 88, 30, 24); } // laundry over the rail
    }
    // the painted board over the shop
    const [a, b, bg] = PAINTED[i], by = FY + FH - 62;
    c.fillStyle = bg; c.fillRect(x + 6, by, 244, 56); c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 2; c.strokeRect(x + 9, by + 3, 238, 50);
    txt(a, x + 128, by + 19, 224, 26, '#fff6d8'); txt(b, x + 128, by + 41, 224, 17, '#ffd24a', 700);
    rect('ks' + i, x, FY, 256, FH);
  });

  // ================================================================================================================
  // Rattanakosin: one bay of the avenue's uniform 1930s buildings (384 x 512: an arcade under two floors of tall
  // windows between flat pilasters, a plain cornice), painted pale so the vertex colour makes it cream or ochre
  // ================================================================================================================
  { const x = 1280, y = FY, W = 384;
    grad(x, y, W, FH, '#b8b0a0', '#f4eee0');                               // up-lit from the pavement
    grime(x, y, W, FH, 22, 0.07);
    c.fillStyle = '#fffaf0'; c.fillRect(x, y, W, 22); c.fillStyle = 'rgba(60,50,40,0.5)'; c.fillRect(x, y + 22, W, 5); c.fillStyle = '#e8e0d0'; c.fillRect(x, y + 27, W, 10); // cornice
    for (const px of [0, W - 26]) { const g = c.createLinearGradient(x + px, 0, x + px + 26, 0); g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(40,30,20,0.3)'); c.fillStyle = g; c.fillRect(x + px, y + 37, 26, FH - 37); }
    for (let f = 0; f < 2; f++) for (let k = 0; k < 3; k++) { // tall windows in threes, dark timber louvres, a few lit
      const wx = x + 50 + k * 100, wy = y + 62 + f * 150, lit = (k + f * 2) % 4 === 1;
      c.fillStyle = 'rgba(60,50,40,0.55)'; c.fillRect(wx - 6, wy - 6, 96, 124);
      c.fillStyle = lit ? '#ffd890' : '#2c2622'; c.fillRect(wx, wy, 84, 112);
      c.strokeStyle = lit ? 'rgba(90,50,20,0.8)' : 'rgba(110,96,80,0.75)'; c.lineWidth = 2; for (let l = 0; l < 13; l++) { c.beginPath(); c.moveTo(wx, wy + 6 + l * 8.4); c.lineTo(wx + 84, wy + 6 + l * 8.4); c.stroke(); }
      c.strokeStyle = '#3a3028'; c.lineWidth = 4; c.strokeRect(wx, wy, 84, 112); c.beginPath(); c.moveTo(wx + 42, wy); c.lineTo(wx + 42, wy + 112); c.stroke();
      c.fillStyle = '#fffaf0'; c.fillRect(wx - 10, wy + 118, 104, 7);
    }
    c.fillStyle = '#fffaf0'; c.fillRect(x, y + 356, W, 9); c.fillStyle = 'rgba(60,50,40,0.45)'; c.fillRect(x, y + 365, W, 4); // string course over the arcade
    for (let k = 0; k < 2; k++) { // the arcade: two square-headed openings, deep shadow, a lit doorway far inside
      const ax = x + 38 + k * 166, ay = y + 384;
      const g = c.createLinearGradient(0, ay, 0, y + FH); g.addColorStop(0, '#0e0a0c'); g.addColorStop(1, '#2a2018'); c.fillStyle = g; c.fillRect(ax, ay, 142, FH - 384);
      c.fillStyle = k ? '#ffcf80' : '#3a2c20'; c.fillRect(ax + 44, ay + 34, 54, 94); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(ax + 44, ay + 34, 54, 12);
      c.strokeStyle = 'rgba(255,250,240,0.6)'; c.lineWidth = 3; c.strokeRect(ax, ay, 142, FH - 384 + 6);
    }
    rect('ratt', x, y, W, FH); }

  // ================================================================================================================
  // the temple wall (192 x 192, tiles along), a gable's gilded pattern (192 x 192), a gilded frame with a patterned
  // panel (192 x 320: no portrait, a lotus-and-diamond pattern), roof tiles (192 x 128)
  // ================================================================================================================
  { const x = 1664, y = FY; // wall: white render, a red base, a gold band under the coping
    grad(x, y, 192, 192, '#f6f2e8', '#c8c0b0'); grime(x, y, 192, 192, 14, 0.07);
    c.fillStyle = '#8a1016'; c.fillRect(x, y + 160, 192, 32); c.fillStyle = '#e8b828'; c.fillRect(x, y + 14, 192, 9); c.fillStyle = '#fff8e0'; c.fillRect(x, y, 192, 14);
    c.strokeStyle = 'rgba(120,110,100,0.5)'; c.lineWidth = 2; c.strokeRect(x + 22, y + 44, 148, 96);
    c.fillStyle = '#e8b828'; c.beginPath(); c.moveTo(x + 96, y + 58); c.lineTo(x + 126, y + 92); c.lineTo(x + 96, y + 126); c.lineTo(x + 66, y + 92); c.closePath(); c.fill();
    c.fillStyle = '#f6f2e8'; c.beginPath(); c.moveTo(x + 96, y + 72); c.lineTo(x + 112, y + 92); c.lineTo(x + 96, y + 112); c.lineTo(x + 80, y + 92); c.closePath(); c.fill();
    rect('wall', x, y, 192, 192); }
  const lotus = (cx, cy, r, col) => { c.fillStyle = col; for (let k = 0; k < 8; k++) { c.save(); c.translate(cx, cy); c.rotate((k * Math.PI) / 4); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.45, -r * 0.5, 0, -r); c.quadraticCurveTo(-r * 0.45, -r * 0.5, 0, 0); c.fill(); c.restore(); } };
  { const x = 1856, y = FY; // gable: gold flame-and-lotus work on deep red
    c.fillStyle = '#6a0c12'; c.fillRect(x, y, 192, 192);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { lotus(x + 24 + i * 48, y + 24 + j * 48, 20, '#f2c030'); c.fillStyle = '#fff0a0'; c.beginPath(); c.arc(x + 24 + i * 48, y + 24 + j * 48, 5, 0, 6.283); c.fill(); }
    c.strokeStyle = '#f2c030'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(x + i * 48, y); c.lineTo(x + i * 48, y + 192); c.moveTo(x, y + i * 48); c.lineTo(x + 192, y + i * 48); c.stroke(); }
    rect('gable', x, y, 192, 192); }
  { const x = 1664, y = FY + 192, W = 192, H = 320; // the gilded frame: carved gold, a royal-yellow and blue patterned panel
    const g = c.createLinearGradient(x, y, x + W, y + H); g.addColorStop(0, '#fff0a0'); g.addColorStop(0.5, '#d89a18'); g.addColorStop(1, '#ffe27a'); c.fillStyle = g; c.fillRect(x, y, W, H);
    c.strokeStyle = 'rgba(90,50,0,0.7)'; c.lineWidth = 2; for (let k = 0; k < 3; k++) c.strokeRect(x + 4 + k * 7, y + 4 + k * 7, W - 8 - k * 14, H - 8 - k * 14);
    for (let k = 0; k < 14; k++) { c.fillStyle = 'rgba(255,250,200,0.8)'; c.beginPath(); c.arc(x + 14 + (k * (W - 28)) / 13, y + 11, 3, 0, 6.283); c.arc(x + 14 + (k * (W - 28)) / 13, y + H - 11, 3, 0, 6.283); c.fill(); }
    const px = x + 28, py = y + 28, pw = W - 56, ph = H - 56;
    grad(px, py, pw, ph, '#16308a', '#0a1648');
    c.save(); c.beginPath(); c.rect(px, py, pw, ph); c.clip();
    for (let j = -1; j < 8; j++) for (let i = -1; i < 5; i++) { const cx = px + i * 34 + (j % 2 ? 17 : 0) + 4, cy = py + j * 38 + 14; c.strokeStyle = '#f2c030'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy - 17); c.lineTo(cx + 15, cy); c.lineTo(cx, cy + 17); c.lineTo(cx - 15, cy); c.closePath(); c.stroke(); lotus(cx, cy, 8, '#ffe27a'); }
    c.restore();
    lotus(x + W / 2, y + H / 2, 44, '#ffd84a'); lotus(x + W / 2, y + H / 2, 26, '#fff6c8'); c.fillStyle = '#d89a18'; c.beginPath(); c.arc(x + W / 2, y + H / 2, 8, 0, 6.283); c.fill();
    c.strokeStyle = '#ffe27a'; c.lineWidth = 3; c.strokeRect(px, py, pw, ph);
    rect('frame', x, y, W, H); }
  { const x = 1856, y = FY + 192; // glazed roof tiles: orange with a green border course (192 x 128)
    c.fillStyle = '#c8501a'; c.fillRect(x, y, 192, 128);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 13; i++) { const tx = x + i * 16 - (j % 2 ? 8 : 0), ty = y + j * 16; const g = c.createLinearGradient(0, ty, 0, ty + 16); g.addColorStop(0, 'rgba(255,170,90,0.55)'); g.addColorStop(1, 'rgba(90,20,0,0.5)'); c.fillStyle = g; c.beginPath(); c.arc(tx + 8, ty + 4, 8, 0, Math.PI); c.fill(); }
    c.fillStyle = '#1f7a3a'; c.fillRect(x, y + 112, 192, 16); c.fillStyle = '#e8b828'; c.fillRect(x, y + 108, 192, 4);
    rect('tiles', x, y, 192, 128);
    // (under it, 192 x 192) the monument's stone: pale, up-lit, with a carved band
    const my = y + 128; grad(x, my, 192, 192, '#fff8e8', '#d8ccb0'); grime(x, my, 192, 192, 10, 0.05);
    c.strokeStyle = 'rgba(120,100,70,0.35)'; c.lineWidth = 2; for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(x, my + k * 32); c.lineTo(x + 192, my + k * 32); c.stroke(); }
    rect('stone', x, my, 192, 192, 3); }

  // ================================================================================================================
  // the strip's ground floors (256 x 220 each): six fronts you look INTO, bright
  // ================================================================================================================
  const GY = 1828, GH = 220;
  const front = (i, draw, key) => { const x = i * 256; c.save(); c.beginPath(); c.rect(x, GY, 256, GH); c.clip(); draw(x, GY); c.restore(); rect(key, x, GY, 256, GH); };
  front(0, (x, y) => { // a bar: back-lit shelves, stools, a little stage light
    grad(x, y, 256, GH, '#3a0c3a', '#14061c');
    for (let r = 0; r < 3; r++) { c.fillStyle = '#ff9ad8'; c.fillRect(x + 18, y + 34 + r * 30, 150, 3); for (let k = 0; k < 13; k++) { c.fillStyle = ['#ffd24a', '#7ae0ff', '#ff6a8a', '#9dff8a', '#ffffff'][(k + r) % 5]; c.fillRect(x + 22 + k * 11, y + 14 + r * 30 + (k % 3) * 2, 6, 20 - (k % 3) * 2); } }
    c.fillStyle = '#2a1408'; c.fillRect(x + 8, y + 134, 190, 86); c.fillStyle = '#ffb060'; c.fillRect(x + 8, y + 130, 190, 5);
    for (let k = 0; k < 4; k++) { c.fillStyle = '#12080c'; c.fillRect(x + 26 + k * 44, y + 160, 5, 60); c.beginPath(); c.arc(x + 28 + k * 44, y + 158, 13, 0, 6.283); c.fill(); }
    c.fillStyle = 'rgba(80,230,255,0.5)'; c.beginPath(); c.moveTo(x + 228, y); c.lineTo(x + 256, y + GH); c.lineTo(x + 180, y + GH); c.closePath(); c.fill();
    fit(c, 'COCKTAILS', 80, 20); neonText(c, 'COCKTAILS', x + 208, y + 30, PINK, 8, 0.4);
  }, 'gfBar');
  front(1, (x, y) => { // a guesthouse lobby: a desk, a key board, a fan, rucksacks
    grad(x, y, 256, GH, '#f0d8a0', '#b88a4a');
    c.fillStyle = '#6a3a14'; c.fillRect(x + 20, y + 130, 150, 90); c.fillStyle = '#8a5020'; c.fillRect(x + 20, y + 124, 150, 8);
    c.fillStyle = '#4a2a10'; c.fillRect(x + 30, y + 24, 96, 70); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { c.fillStyle = (i + j) % 3 ? '#e8c040' : '#2a1808'; c.fillRect(x + 37 + i * 15, y + 31 + j * 16, 6, 10); }
    c.fillStyle = '#fff6d8'; c.fillRect(x + 150, y + 26, 92, 46); txt('ROOMS', x + 196, y + 40, 84, 18, '#7a1420'); txt('FAN 250 · AIR 450', x + 196, y + 60, 84, 12, '#2a1808', 700);
    for (const [bx, col] of [[186, '#c02828'], [214, '#1a50a0']]) { c.fillStyle = col; c.beginPath(); c.roundRect(x + bx, y + 150, 30, 62, 8); c.fill(); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + bx + 5, y + 172, 20, 4); }
  }, 'gfGuest');
  front(2, (x, y) => { // foot massage: a row of reclining chairs, towels, a price board
    grad(x, y, 256, GH, '#d8f0d8', '#6a9a7a');
    for (let k = 0; k < 3; k++) { const cx = x + 14 + k * 80; c.fillStyle = '#7a4a2a'; c.beginPath(); c.roundRect(cx, y + 118, 66, 70, 10); c.fill(); c.fillStyle = '#f4f0e0'; c.fillRect(cx + 6, y + 124, 54, 20); c.fillStyle = '#5a3418'; c.fillRect(cx + 8, y + 188, 50, 32); }
    c.fillStyle = '#0c4a2a'; c.fillRect(x + 22, y + 16, 212, 64); c.strokeStyle = '#e8c040'; c.lineWidth = 3; c.strokeRect(x + 26, y + 20, 204, 56);
    txt('นวดเท้า · FOOT MASSAGE', x + 128, y + 38, 190, 22, '#fff6d8'); txt('30 นาที 150฿ · 1 ชม. 250฿', x + 128, y + 62, 190, 16, '#ffd24a', 700);
  }, 'gfMassage');
  front(3, (x, y) => { // a mini mart: fridges and shelves in hard white light
    c.fillStyle = '#f4f8ff'; c.fillRect(x, y, 256, GH);
    for (let r = 0; r < 4; r++) { c.fillStyle = '#d8dce6'; c.fillRect(x, y + 44 + r * 46, 256, 5); for (let i = 0; i < 15; i++) { c.fillStyle = ['#e8402a', '#2a7ae8', '#ffd02a', '#2ab86a', '#ff8ac0', '#ffffff', '#8a5ae0'][(i * 7 + r * 3) % 7]; const w = 9 + ((i * 13 + r * 5) % 7); c.fillRect(x + 4 + i * 17, y + 44 + r * 46 - 26 - ((i + r) % 3) * 4, w, 26 + ((i + r) % 3) * 4); } }
    c.fillStyle = 'rgba(20,40,80,0.35)'; for (const mx of [0, 84, 168, 250]) c.fillRect(x + mx, y, 6, GH);
    c.fillStyle = '#0c8a8a'; c.fillRect(x, y, 256, 20); txt('MINI MART · 24 ชม.', x + 128, y + 11, 230, 16, '#ffffff');
  }, 'gfMart');
  front(4, (x, y) => { // a tattoo and travel shop: flash sheets on the wall, a desk of brochures
    grad(x, y, 256, GH, '#2a1c3a', '#120a1c');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) { c.fillStyle = '#f4ecd8'; c.fillRect(x + 12 + i * 48, y + 14 + j * 62, 40, 54); c.strokeStyle = ['#1a1a1a', '#b01020', '#0c3a8a'][(i + j) % 3]; c.lineWidth = 2.5; c.beginPath(); c.arc(x + 32 + i * 48, y + 40 + j * 62, 9 + ((i * 3 + j) % 3) * 3, 0, 4.4 + i * 0.3); c.moveTo(x + 20 + i * 48, y + 56 + j * 62); c.lineTo(x + 44 + i * 48, y + 28 + j * 62); c.stroke(); }
    c.fillStyle = '#3a2a1a'; c.fillRect(x + 10, y + 150, 236, 70); for (let k = 0; k < 7; k++) { c.fillStyle = ['#2ab8e8', '#ffd02a', '#ff6a3a', '#3dff8a'][k % 4]; c.fillRect(x + 20 + k * 32, y + 156, 24, 34); }
    fit(c, 'TATTOO', 100, 26); neonText(c, 'TATTOO', x + 196, y + 140, PINK, 8, 0.4);
  }, 'gfTattoo');
  front(5, (x, y) => { // clothes: racks of elephant-print trousers and singlets
    grad(x, y, 256, GH, '#f6e8c8', '#a88a5a');
    for (let r = 0; r < 2; r++) { c.fillStyle = '#8a8a90'; c.fillRect(x + 6, y + 20 + r * 100, 244, 4); for (let k = 0; k < 12; k++) { const col = ['#2a3a8a', '#b02a5a', '#1a7a5a', '#d88a1a', '#5a2a8a', '#1a1a1a'][(k + r * 2) % 6]; c.fillStyle = col; c.beginPath(); c.moveTo(x + 10 + k * 20, y + 26 + r * 100); c.lineTo(x + 28 + k * 20, y + 26 + r * 100); c.lineTo(x + 30 + k * 20, y + 96 + r * 100); c.lineTo(x + 8 + k * 20, y + 96 + r * 100); c.closePath(); c.fill(); c.fillStyle = 'rgba(255,255,255,0.55)'; for (let d = 0; d < 3; d++) c.fillRect(x + 12 + k * 20, y + 40 + d * 18 + r * 100, 14, 3); } }
    c.fillStyle = '#b00d16'; c.fillRect(x + 150, y + 192, 100, 24); txt('100฿ · 3 = 250฿', x + 200, y + 205, 92, 14, '#fff6d8');
  }, 'gfClothes');

  // ================================================================================================================
  // boards and small things (1536.., 1828..): the carts' boards, street plates, the tuk-tuk rank, flags, bunting, a white swatch
  // ================================================================================================================
  const BX = 1536;
  const board = (key, x, y, w, h, bg, a, b, fa = '#fff6d8', fb = '#ffd24a') => { c.fillStyle = bg; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.strokeRect(x + 3, y + 3, w - 6, h - 6); txt(a, x + w / 2, y + h * 0.36, w - 14, h * 0.42, fa); txt(b, x + w / 2, y + h * 0.74, w - 14, h * 0.28, fb, 700); rect(key, x, y, w, h); };
  board('cPad', BX, GY, 128, 54, '#9c0b13', 'ผัดไทย', 'PAD THAI 50฿');
  board('cShake', BX + 128, GY, 128, 54, '#e8731a', 'น้ำปั่น', 'FRUIT SHAKE 40฿', '#fff6d8', '#3a1400');
  board('cRoll', BX + 256, GY, 128, 54, '#0c5a2a', 'ปอเปี๊ยะ', 'SPRING ROLLS 30฿');
  board('cScorp', BX + 384, GY, 128, 54, '#16121c', 'SCORPION 100฿', 'PHOTO 10฿ · ถ่ายรูป', '#ffe14a', '#ff8ac0');
  const plate = (key, x, y, a, b) => { c.fillStyle = '#1846b0'; c.fillRect(x, y, 170, 54); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(x + 4, y + 4, 162, 46); txt(a, x + 85, y + 19, 150, 22, '#fff'); txt(b, x + 85, y + 40, 150, 15, '#fff', 700); rect(key, x, y, 170, 54); };
  plate('pKhao', BX, GY + 56, 'ถนนข้าวสาร', 'KHAO SAN RD'); plate('pRatch', BX + 171, GY + 56, 'ราชดำเนินกลาง', 'RATCHADAMNOEN'); plate('pTanao', BX + 342, GY + 56, 'ถนนตะนาว', 'TANAO RD');
  board('rank', BX, GY + 112, 128, 54, '#ffd02a', 'TUK-TUK', 'ตุ๊กตุ๊ก · RANK', '#16121c', '#b00d16');
  board('mass', BX + 128, GY + 112, 128, 54, '#0c4a2a', 'นวดเท้า', 'FOOT MASSAGE 150฿');
  { // flags: the national tricolour and a plain royal-yellow one (64 x 54 each), a strip of bunting (192 x 26)
    const x = BX + 256, y = GY + 112, st = [['#c8102e', 9], ['#ffffff', 9], ['#241d6b', 18], ['#ffffff', 9], ['#c8102e', 9]]; let yy = y;
    for (const [col, h] of st) { c.fillStyle = col; c.fillRect(x, yy, 64, h); yy += h; } rect('flag', x, y, 64, 54);
    c.fillStyle = '#ffd400'; c.fillRect(x + 66, y, 64, 54); rect('flagY', x + 66, y, 64, 54);
    c.fillStyle = '#ffffff'; c.fillRect(x + 132, y, 60, 54); D.white = uvRect(S, S, x + 140, y + 8, 44, 38);
    const by = GY + 168;
    c.clearRect(BX, by, 384, 40); // (see-through between the pennants)
    for (let k = 0; k < 12; k++) { c.fillStyle = [PINK, GOLD, CYAN, GREEN, ORANGE, VIOLET][k % 6]; c.beginPath(); c.moveTo(BX + k * 32 + 2, by + 2); c.lineTo(BX + k * 32 + 30, by + 2); c.lineTo(BX + k * 32 + 16, by + 38); c.closePath(); c.fill(); }
    c.fillStyle = '#e8e8e8'; c.fillRect(BX, by, 384, 3); rect('bunting', BX, by, 384, 40);
    board('pSoi', BX + 386, by - 2, 126, 44, '#1846b0', 'ซอยเงาะ', 'SOI RAMBUTAN', '#fff', '#fff'); }
  void RED;
  return { texture: toTex(cv, { aniso: Math.min(4, maxAniso) }), signs, decals: D };
}
