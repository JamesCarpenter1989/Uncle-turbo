// vehtex.js — the VEHICLE atlas (2048x2048) + the procedural night environment.
// Every vehicle part (paint, chrome, glass, lamps, seats, skin, number plates)
// samples this one texture, so a whole vehicle is a single draw call.
// Flat-coloured parts sample the white swatch and take their colour from
// vertex colours; everything else is a named rect in `rects`.
import * as THREE from 'three';
import { rng, pick } from './kit.js';
import { mk, toTex, uvRect, fit, neonText, FONT } from './textures.js';

const PINK = '#ff2e9a', CYAN = '#2ff3ff', GREEN = '#3dff8a';

export function buildVehicleAtlas(maxAniso) {
  const S = 2048;
  const [cv, c] = mk(S, S);
  const R = rng(4242);
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  const D = {};
  const rect = (key, x, y, w, h, inset = 1) => { D[key] = uvRect(S, S, x, y, w, h, inset); };
  c.textAlign = 'center'; c.textBaseline = 'middle';

  // white swatch
  c.fillStyle = '#fff'; c.fillRect(0, 0, 72, 72);
  D.white = uvRect(S, S, 20, 20, 32, 32, 0);

  // ---- number plates (embossed border, province line) ----------------------
  const plate = (x, y, bg, txt, key) => {
    const g = c.createLinearGradient(0, y, 0, y + 128); g.addColorStop(0, bg); g.addColorStop(1, shadeCss(bg, 0.82));
    c.fillStyle = g; rr(c, x, y, 256, 128, 14); c.fill();
    c.strokeStyle = '#111'; c.lineWidth = 6; rr(c, x + 6, y + 6, 244, 116, 10); c.stroke();
    c.fillStyle = '#111'; fit(c, txt, 216, 72); c.fillText(txt, x + 128, y + 52);
    c.font = FONT(22, 700); c.fillText('กรุงเทพมหานคร', x + 128, y + 102);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 14, y + 12, 228, 3);
    rect(key, x, y, 256, 128);
  };
  plate(0, 80, '#f6cf1a', 'กข 888', 'plate');
  plate(260, 80, '#f6cf1a', 'ทจ 4521', 'plateTaxi');
  plate(520, 80, '#f4f4f0', '1กท 507', 'plateWhite');

  // ---- banners -------------------------------------------------------------
  const banner = (x, y, bg, txt, col, key) => {
    c.fillStyle = bg; c.fillRect(x, y, 512, 72);
    c.strokeStyle = col; c.globalAlpha = 0.6; c.lineWidth = 3; c.strokeRect(x + 4, y + 4, 504, 64); c.globalAlpha = 1;
    fit(c, txt, 470, 44); neonText(c, txt, x + 256, y + 38, col, 10, 0.45);
    rect(key, x, y, 512, 72);
  };
  banner(784, 80, '#0a0620', 'ลุงเทอร์โบ · NEON TIGER', PINK, 'banner');
  banner(784, 160, '#04140a', 'เสือเขียว · GREEN MAMBA', GREEN, 'rivalBanner');

  // TAXI-METER roof box
  {
    const x = 1300, y = 80, w = 320, h = 96;
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#fff0a0'); g.addColorStop(0.5, '#ffe14a'); g.addColorStop(1, '#f0b820');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#c1121a'; fit(c, 'TAXI-METER', w - 24, 58); c.fillText('TAXI-METER', x + w / 2, y + h / 2 + 2);
    rect('taxi', x, y, w, h);
  }
  // motorbike-taxi vest number
  {
    const x = 1640, y = 80, w = 128, h = 128;
    c.fillStyle = '#ff6a00'; c.fillRect(x, y, w, h);
    c.fillStyle = '#e8f0f0'; c.fillRect(x + 4, y + 54, w - 8, 10); c.fillRect(x + 4, y + 110, w - 8, 8);
    c.fillStyle = '#111'; c.font = FONT(46); c.fillText('27', x + w / 2, y + 30);
    c.font = FONT(22, 700); c.fillText('เยาวราช', x + w / 2, y + 90);
    rect('vest', x, y, w, h);
  }
  // tuk-tuk yellow TAXI roof lamp
  {
    const x = 1780, y = 80, w = 200, h = 96;
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#fff6b0'); g.addColorStop(1, '#ffc420');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#101010'; fit(c, 'TAXI', w - 40, 70); c.fillText('TAXI', x + w / 2, y + h / 2 + 3);
    rect('taxiLamp', x, y, w, h);
  }
  // bus destination board: amber LED dot matrix
  {
    const x = 0, y = 240, w = 512, h = 96;
    c.fillStyle = '#0a0806'; c.fillRect(x, y, w, h);
    fit(c, '25  เยาวราช - ท่าช้าง', w - 30, 54); neonText(c, '25  เยาวราช - ท่าช้าง', x + w / 2, y + h / 2 + 2, '#ffa020', 8, 0.25);
    c.fillStyle = 'rgba(0,0,0,0.42)'; // LED dot grid
    for (let i = 0; i < w; i += 4) c.fillRect(x + i, y, 1.4, h);
    for (let j = 0; j < h; j += 4) c.fillRect(x, y + j, w, 1.4);
    rect('bus', x, y, w, h);
  }
  // "NEON TIGER" side lettering (chrome-style script on body colour: drawn on transparent black, used emissive)
  {
    const x = 520, y = 240, w = 512, h = 128;
    c.fillStyle = '#08061a'; c.fillRect(x, y, w, h);
    c.save(); c.font = 'italic 800 78px Kanit, sans-serif';
    neonText(c, 'NEON TIGER', x + w / 2, y + 58, CYAN, 12, 0.6); c.restore();
    c.fillStyle = PINK; c.fillRect(x + 40, y + 104, w - 80, 5);
    rect('lettering', x, y, w, h);
  }
  {
    const x = 1040, y = 240, w = 512, h = 128;
    c.fillStyle = '#04140a'; c.fillRect(x, y, w, h);
    c.save(); c.font = 'italic 800 70px Kanit, sans-serif';
    neonText(c, 'GREEN MAMBA', x + w / 2, y + 58, '#ffe14a', 12, 0.5); c.restore();
    c.fillStyle = GREEN; c.fillRect(x + 40, y + 104, w - 80, 5);
    rect('rivalLettering', x, y, w, h);
  }

  // ---- diamond-tufted vinyl (greyscale: tinted by vertex colour) -------------
  {
    const x = 0, y = 400, w = 512, h = 512;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = '#d8d8d8'; c.fillRect(x, y, w, h);
    const st = 64;
    for (let j = -1; j <= h / st + 1; j++) for (let i = -1; i <= w / st + 1; i++) {
      const cx = x + i * st + (j % 2 ? st / 2 : 0), cy = y + j * st * 0.5 * 2;
      // each diamond: bright pillow centre falling off to dark seams
      const g = c.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, st * 0.62);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(200,200,200,0.5)'); g.addColorStop(1, 'rgba(40,40,40,0.75)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(cx, cy - st / 2); c.lineTo(cx + st / 2, cy); c.lineTo(cx, cy + st / 2); c.lineTo(cx - st / 2, cy); c.closePath(); c.fill();
    }
    // stitching along the seams + buttons at the corners
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.5; c.setLineDash([5, 4]);
    for (let k = -8; k < 18; k++) {
      c.beginPath(); c.moveTo(x + k * st, y); c.lineTo(x + k * st + h, y + h); c.stroke();
      c.beginPath(); c.moveTo(x + k * st, y); c.lineTo(x + k * st - h, y + h); c.stroke();
    }
    c.setLineDash([]);
    for (let j = 0; j <= h / st * 2; j++) for (let i = 0; i <= w / st; i++) {
      const bx = x + i * st + (j % 2 ? st / 2 : 0), by = y + j * st / 2;
      c.fillStyle = 'rgba(20,20,20,0.9)'; c.beginPath(); c.arc(bx, by, 6, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(bx - 1.5, by - 1.5, 2.2, 0, 7); c.fill();
    }
    c.restore();
    rect('tuft', x, y, w, h, 3);
  }

  // ---- Somchai's tattoo sleeve (skin tone baked in; wraps round the arm) ------
  const SKIN = '#b97a50';
  {
    const x = 520, y = 400, w = 256, h = 512;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = SKIN; c.fillRect(x, y, w, h);
    const ink = 'rgba(18,48,62,0.9)';
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 5; c.lineCap = 'round';
    // repeating motifs: tiger stripes, scales, wave bands, script lines
    for (let k = 0; k < 2; k++) {
      const ox = x + k * 128;
      for (let i = 0; i < 6; i++) { // tiger stripes (upper arm)
        const yy = y + 20 + i * 26;
        c.beginPath(); c.moveTo(ox + 8, yy); c.quadraticCurveTo(ox + 60, yy + 22, ox + 118, yy - 6); c.quadraticCurveTo(ox + 60, yy + 6, ox + 8, yy); c.fill();
      }
      c.lineWidth = 4;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { // koi scales
        c.beginPath(); c.arc(ox + 16 + i * 32 + (j % 2 ? 16 : 0), y + 200 + j * 20, 15, Math.PI, 0); c.stroke();
      }
      c.fillRect(ox, y + 180, 128, 7); c.fillRect(ox, y + 304, 128, 7);
      for (let i = 0; i < 5; i++) { // sak-yant style script rows
        c.font = FONT(19, 700); c.textAlign = 'center';
        c.fillText('อุนาโลม', ox + 64, y + 334 + i * 24);
      }
      c.lineWidth = 5;
      for (let i = 0; i < 3; i++) { // wrist bands
        c.beginPath(); c.moveTo(ox, y + 462 + i * 14); c.lineTo(ox + 128, y + 462 + i * 14); c.stroke();
      }
    }
    // soft skin shading so it is not flat
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(60,20,10,0.25)'); g.addColorStop(0.3, 'rgba(255,220,180,0.12)'); g.addColorStop(0.6, 'rgba(60,20,10,0.2)'); g.addColorStop(1, 'rgba(60,20,10,0.25)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.restore();
    rect('sleeve', x, y, w, h, 2);
  }
  // back / shoulder piece: twin tigers + yantra, on skin
  {
    const x = 784, y = 400, w = 256, h = 256;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = SKIN; c.fillRect(x, y, w, h);
    const ink = 'rgba(18,48,62,0.92)';
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 4; c.lineCap = 'round';
    // nine-spire yantra
    for (let i = -2; i <= 2; i++) {
      const bx = x + 128 + i * 34, hh = 96 - Math.abs(i) * 16;
      c.beginPath(); c.moveTo(bx - 13, y + 150); c.lineTo(bx, y + 150 - hh); c.lineTo(bx + 13, y + 150); c.stroke();
      c.beginPath(); c.arc(bx, y + 150 - hh - 8, 5, 0, 7); c.stroke();
    }
    c.font = FONT(17, 700);
    for (let j = 0; j < 4; j++) c.fillText('ลุงเทอร์โบ มหานิยม', x + 128, y + 170 + j * 21);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { // tiger stripes on the shoulders
      const yy = y + 24 + i * 22, sx = x + 128 + s * 112;
      c.beginPath(); c.moveTo(sx, yy); c.quadraticCurveTo(sx - s * 36, yy + 14, sx - s * 64, yy - 4); c.quadraticCurveTo(sx - s * 36, yy + 4, sx, yy); c.fill();
    }
    c.restore();
    rect('backTat', x, y, w, h, 2);
  }

  // ---- bus windows: fluorescent-lit interior with seats + passengers --------
  {
    const x = 1050, y = 400, w = 256, h = 256;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = '#c9ebe0'; c.fillRect(x, y, w, h);
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.2, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(20,60,60,0.45)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#f8fff8'; c.fillRect(x, y + 6, w, 9); // tube light
    c.fillStyle = '#b8c8c0'; c.fillRect(x, y + 40, w, 5); // grab bar
    for (let i = 0; i < 4; i++) { c.strokeStyle = '#d0d8d4'; c.lineWidth = 3; c.beginPath(); c.arc(x + 30 + i * 64, y + 58, 9, 0, 7); c.stroke(); } // hand loops
    for (let i = 0; i < 2; i++) { // seat backs + heads
      const sx = x + 24 + i * 124;
      c.fillStyle = '#2a5a8a'; rr(c, sx, y + 150, 86, 120, 12); c.fill();
      if (i === 0 || R() < 0.8) {
        c.fillStyle = '#20160f'; c.beginPath(); c.arc(sx + 46, y + 122, 26, 0, 7); c.fill();
        c.fillStyle = pick(R, ['#c23a3a', '#e8e2d4', '#3a6ac2']); rr(c, sx + 6, y + 150, 80, 110, 20); c.fill();
      }
    }
    c.fillStyle = 'rgba(0,10,10,0.25)'; c.fillRect(x, y + 128, w, 3); // sliding-pane bar
    c.restore();
    rect('busWin', x, y, w, h, 2);
  }
  {
    const x = 1310, y = 400, w = 512, h = 256; // rear window: aisle view
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = '#bfe4d8'; c.fillRect(x, y, w, h);
    c.fillStyle = '#f8fff8'; c.fillRect(x + 60, y + 8, 392, 10);
    for (let i = 0; i < 7; i++) {
      const hx = x + 40 + i * 70 + R() * 14;
      c.fillStyle = '#1c140e'; c.beginPath(); c.arc(hx, y + 150 + R() * 20, 24, 0, 7); c.fill();
      c.fillStyle = pick(R, ['#8a2a2a', '#b8b0a0', '#2a4a8a', '#3a7a5a']); rr(c, hx - 36, y + 176, 72, 90, 18); c.fill();
    }
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(0,30,30,0.5)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.restore();
    rect('busRear', x, y, w, h, 2);
  }

  // ---- tiger-stripe paint panels (player blue/pink, rival green/yellow) -----
  const stripes = (x, y, base, hi, a, b, key) => {
    const w = 512, h = 512;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, hi); g.addColorStop(1, base);
    c.fillStyle = g; c.fillRect(x, y, w, h);
    for (let i = 0; i < 9; i++) {
      const yy = y + 30 + i * 56, dir = i % 2 ? 1 : -1, x0 = dir > 0 ? x - 10 : x + w + 10;
      c.save(); c.shadowColor = a; c.shadowBlur = 10; c.fillStyle = a;
      c.beginPath(); c.moveTo(x0, yy - 16);
      c.quadraticCurveTo(x0 + dir * 150, yy + 26, x0 + dir * (230 + (i % 3) * 40), yy + 4);
      c.quadraticCurveTo(x0 + dir * 140, yy + 44, x0, yy + 22); c.closePath(); c.fill(); c.restore();
    }
    c.strokeStyle = b; c.lineWidth = 6; c.strokeRect(x + 10, y + 10, w - 20, h - 20);
    c.restore();
    rect(key, x, y, w, h, 3);
  };
  stripes(0, 920, '#123fb0', '#2468f0', PINK, CYAN, 'stripes');
  stripes(0, 1440, '#0c6a30', '#1cae52', '#ffe14a', GREEN, 'rivalStripes');

  // ---- lamp lenses -----------------------------------------------------------
  const lens = (x, y, key, inner, mid, outer) => {
    const g = c.createRadialGradient(x + 64, y + 64, 2, x + 64, y + 64, 64);
    g.addColorStop(0, inner); g.addColorStop(0.45, mid); g.addColorStop(1, outer);
    c.fillStyle = g; c.fillRect(x, y, 128, 128);
    c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2;
    for (let r = 14; r < 64; r += 10) { c.beginPath(); c.arc(x + 64, y + 64, r, 0, 7); c.stroke(); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.beginPath(); c.moveTo(x + 64 + Math.cos(a) * 12, y + 64 + Math.sin(a) * 12); c.lineTo(x + 64 + Math.cos(a) * 64, y + 64 + Math.sin(a) * 64); c.stroke(); }
    rect(key, x, y, 128, 128, 2);
  };
  lens(520, 920, 'lensHead', '#ffffff', '#fff4d0', '#c8b890');
  lens(656, 920, 'lensTail', '#ffb0a0', '#ff2020', '#a00010');
  lens(792, 920, 'lensAmber', '#fff0b0', '#ffa020', '#b05800');

  // chequer-plate floor
  {
    const x = 930, y = 920, w = 256, h = 256;
    c.fillStyle = '#6a6e76'; c.fillRect(x, y, w, h);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      c.save(); c.translate(x + i * 16 + 8, y + j * 16 + 8); c.rotate((i + j) % 2 ? 0.78 : -0.78);
      c.fillStyle = '#b8bcc4'; c.fillRect(-6, -1.6, 12, 3.2); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(-6, 1.6, 12, 1.2); c.restore();
    }
    rect('chequer', x, y, w, h, 2);
  }
  // taxi door lettering (drawn in white -> tint with the vertex colour of the door)
  {
    const x = 1200, y = 920, w = 256, h = 128;
    c.fillStyle = '#fff'; c.fillRect(x, y, w, h);
    c.fillStyle = '#111'; c.font = FONT(40); c.fillText('TAXI-METER', x + w / 2, y + 40);
    c.font = FONT(30, 700); c.fillText('แท็กซี่ · ทจ 4521', x + w / 2, y + 92);
    rect('door', x, y, w, h);
  }
  // dashboard: speedometer + gauges
  {
    const x = 1470, y = 920, w = 256, h = 128;
    c.fillStyle = '#0c0c12'; c.fillRect(x, y, w, h);
    for (const [cx, r] of [[70, 50], [178, 38]]) {
      c.fillStyle = '#05050a'; c.beginPath(); c.arc(x + cx, y + 64, r, 0, 7); c.fill();
      c.strokeStyle = CYAN; c.lineWidth = 3; c.beginPath(); c.arc(x + cx, y + 64, r - 3, 0, 7); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 2;
      for (let i = 0; i < 11; i++) { const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5; c.beginPath(); c.moveTo(x + cx + Math.cos(a) * (r - 8), y + 64 + Math.sin(a) * (r - 8)); c.lineTo(x + cx + Math.cos(a) * (r - 15), y + 64 + Math.sin(a) * (r - 15)); c.stroke(); }
      c.strokeStyle = PINK; c.lineWidth = 4; c.beginPath(); c.moveTo(x + cx, y + 64); c.lineTo(x + cx + r * 0.5, y + 64 - r * 0.55); c.stroke();
    }
    rect('dash', x, y, w, h);
  }
  // songthaew route board
  {
    const x = 1200, y = 1060, w = 512, h = 96;
    c.fillStyle = '#f4f0e4'; c.fillRect(x, y, w, h);
    c.fillStyle = '#b0121a'; fit(c, 'เยาวราช — หัวลำโพง', w - 40, 56); c.fillText('เยาวราช — หัวลำโพง', x + w / 2, y + h / 2 + 2);
    rect('route', x, y, w, h);
  }
  // radiator grille / vents (dark slats)
  {
    const x = 1200, y = 1170, w = 256, h = 128;
    c.fillStyle = '#0a0a0e'; c.fillRect(x, y, w, h);
    for (let j = 0; j < 10; j++) { c.fillStyle = '#3a3c44'; c.fillRect(x + 6, y + 6 + j * 12, w - 12, 5); c.fillStyle = '#8a8c94'; c.fillRect(x + 6, y + 6 + j * 12, w - 12, 1.5); }
    rect('grille', x, y, w, h);
  }
  // tyre tread (greyscale, wraps round the tyre)
  {
    const x = 1470, y = 1170, w = 256, h = 64;
    c.fillStyle = '#9a9a9a'; c.fillRect(x, y, w, h);
    c.fillStyle = '#2a2a2a';
    for (let i = 0; i < 16; i++) {
      c.beginPath(); c.moveTo(x + i * 16, y); c.lineTo(x + i * 16 + 8, y + 32); c.lineTo(x + i * 16, y + 64); c.lineTo(x + i * 16 + 5, y + 64); c.lineTo(x + i * 16 + 13, y + 32); c.lineTo(x + i * 16 + 5, y); c.closePath(); c.fill();
    }
    c.fillRect(x, y + 30, w, 4);
    rect('tread', x, y, w, h, 0.5);
  }
  // shirt prints / small stickers
  {
    const x = 1740, y = 920, w = 128, h = 128; // Thai flag
    const bands = ['#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'];
    bands.forEach((col, i) => { c.fillStyle = col; c.fillRect(x, y + i * (h / 6), w, h / 6 + 1); });
    rect('flag', x, y, w, h);
  }
  return { texture: toTex(cv, { aniso: Math.min(8, maxAniso) }), rects: D };
}

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shadeCss(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.round(((n >> 16) & 255) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)})`;
}

/**
 * Procedural night environment -> PMREM cube map, so chrome, glass and car
 * paint reflect a street of neon: a dark purple sky, rows of coloured sign
 * boxes down both sides, sodium lamps overhead and a dim wet road below.
 */
export function buildEnvironment(renderer) {
  const scene = new THREE.Scene();
  const R = rng(9);
  const sky = new THREE.SphereGeometry(60, 24, 12);
  const col = new Float32Array(sky.attributes.position.count * 3), cc = new THREE.Color();
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const y = sky.attributes.position.getY(i) / 60;
    if (y > 0) cc.setRGB(0.05 + 0.22 * (1 - y), 0.02 + 0.05 * (1 - y), 0.12 + 0.22 * (1 - y));
    else cc.setRGB(0.05 + 0.1 * (1 + y), 0.02, 0.08 + 0.1 * (1 + y));
    col.set([cc.r, cc.g, cc.b], i * 3);
  }
  sky.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (x, y, z, sx, sy, sz, hex, k) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); scene.add(m);
  };
  const cols = [0xff2e9a, 0x2ff3ff, 0xffcf3a, 0xff4030, 0xffffff, 0x3dff8a, 0xffa040, 0xff2e9a, 0x2ff3ff];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const z = -40 + i * 6 + R() * 3, vertical = R() < 0.5;
      add(side * (9 + R() * 2), 5 + R() * 6, z, 0.4, vertical ? 4.5 : 2, vertical ? 1.3 : 3.6, pick(R, cols), 5 + R() * 5);
    }
    for (let i = 0; i < 9; i++) add(side * 11, 1.8, -40 + i * 9.5, 0.3, 2.6, 4.2, pick(R, [0xffb060, 0xff5a36, 0xd0ffe0, 0xffd890]), 2.6); // lit shopfronts
    for (let i = 0; i < 5; i++) add(side * 5, 9.3, -36 + i * 18, 0.8, 0.15, 0.4, 0xff9a3c, 30); // sodium lamps
  }
  add(0, 9, -48, 18, 5, 1, 0xffb040, 3); // the gate, far ahead
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.035);
  pm.dispose();
  scene.traverse((o) => { if (o.isMesh) { o.material.dispose(); } });
  sky.dispose(); box.dispose();
  return rt.texture;
}
