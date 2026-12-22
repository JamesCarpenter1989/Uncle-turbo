// vehtex.js — the VEHICLE atlas (2048x2048): albedo + a matching detail map.
// Every vehicle part (paint, chrome, glass, lamps, seats, skin, number plates)
// samples these two textures, so a whole vehicle is a single draw call.
//   texture  sRGB albedo. Flat parts sample the white swatch and take their colour
//            from vertex colours; body shells sample a greyscale "skin" (panel lines,
//            rivets, grime towards the sills) that multiplies the vertex colour.
//   detail   linear: RG = tangent-space normal (orange peel, hammered panels, rivets,
//            seams, pressed ribs), B = roughness multiplier (0.5 = x1; grime is rougher).
import { rng, pick } from './kit.js';
import { mk, toTex, dataTex, heightToNormal, uvRect, fit, neonText, FONT } from './textures.js';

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
  // ==== body skins, stickers + the detail (normal / roughness) map ==============
  const [hv, h] = mk(S, S), [rv, r] = mk(S, S);
  h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
  r.fillStyle = '#808080'; r.fillRect(0, 0, S, S);
  // relief for the pictures that are already in the atlas (tufted vinyl, chequer plate, tread, grille, lenses, plates)
  const relief = (key, x, y, w, hh, a) => { void key; h.save(); h.globalAlpha = a; h.drawImage(cv, x, y, w, hh, x, y, w, hh); h.restore(); };
  relief('tuft', 0, 400, 512, 512, 0.8); relief('chequer', 930, 920, 256, 256, 0.9); relief('tread', 1470, 1170, 256, 64, 0.9);
  relief('grille', 1200, 1170, 256, 128, 0.9); relief('lenses', 520, 920, 400, 128, 0.35);
  relief('plates', 0, 80, 776, 128, 0.3); relief('door', 1200, 920, 256, 128, 0.12);
  r.fillStyle = '#5a5a5a'; r.fillRect(520, 920, 400, 128);          // lenses: glossy
  r.fillStyle = '#a8a8a8'; r.fillRect(0, 400, 512, 512);            // vinyl: a little duller in the seams
  const P = { c, h, r, R };
  paintSkin(P, D, S, 'skinPaint', 520, 1310, 512, 512, { len: 3.0, hgt: 3.0, grime: 0.16 });
  paintSkin(P, D, S, 'skinBus', 800, 662, 1024, 248, { len: 10.5, hgt: 2.72, grime: 0.24, bus: true });
  paintSkin(P, D, S, 'skinTaxi', 1040, 1310, 768, 256, { len: 4.54, hgt: 0.75, grime: 0.34, arches: [-1.42, 1.38], seams: [-2.0, -0.86, 0.27, 1.28, 1.98], crease: 0.74, flap: 1.72 });
  paintSkin(P, D, S, 'skinSong', 1040, 1576, 768, 256, { len: 4.89, hgt: 0.74, grime: 0.38, arches: [-1.55, 1.45], seams: [-2.1, -1.36, -0.42], ribs: [-0.3, 2.3], rust: 1 });
  paintSkin(P, D, S, 'skinTuk', 1040, 1842, 512, 200, { len: 1.4, hgt: 0.68, grime: 0.3, rivets: true, swage: 0.5, rust: 0.4 });
  paintGrain(P, D, S, 'grain', 1820, 1310, 128);
  paintStickers(P, D, S);
  const detail = dataTex(heightToNormal(hv, 2.4, false, rv), { aniso: Math.min(4, maxAniso) });
  return { texture: toTex(cv, { aniso: Math.min(8, maxAniso) }), detail, rects: D };
}

/**
 * One body skin: greyscale paint (multiplies the vertex colour) with orange peel, panel seams,
 * rivets, dents, scratches, chips and road grime rising from the sills. u = along the vehicle,
 * v = height (canvas bottom = sill). o.len / o.hgt = metres covered, so features can be placed
 * in vehicle coordinates (z from -len/2, y from the bottom of the shell).
 */
function paintSkin(P, D, S, key, x, y, w, hh, o) {
  const { c, h, r, R } = P;
  const X = (z) => x + ((z + o.len / 2) / o.len) * w, Y = (m) => y + hh - (m / o.hgt) * hh, px = w / o.len;
  for (const k of [c, h, r]) { k.save(); k.beginPath(); k.rect(x - 4, y - 4, w + 8, hh + 8); k.clip(); }
  c.fillStyle = '#f1f1f1'; c.fillRect(x - 4, y - 4, w + 8, hh + 8);
  // paint mottling: big soft blotches, sun-faded patches
  for (let i = 0; i < 70; i++) {
    const bx = x + R() * w, by = y + R() * hh, br = 14 + R() * 60;
    const g = c.createRadialGradient(bx, by, 0, bx, by, br), dark = R() < 0.6;
    g.addColorStop(0, dark ? `rgba(0,0,0,${0.02 + R() * 0.035})` : `rgba(255,255,255,${0.04 + R() * 0.05})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  // orange peel (fine) + a few broad shallow dents
  const peel = c.createImageData(64, 64), [pv, pc] = mk(64, 64);
  for (let i = 0; i < 4096; i++) { const v = 128 + (R() - 0.5) * (o.bus ? 46 : 30); peel.data[i * 4] = peel.data[i * 4 + 1] = peel.data[i * 4 + 2] = v; peel.data[i * 4 + 3] = 255; }
  pc.putImageData(peel, 0, 0);
  h.save(); h.globalAlpha = 0.5; h.translate(x, y); h.scale(1.5, 1.5); h.fillStyle = h.createPattern(pv, 'repeat'); h.fillRect(-4, -4, w / 1.5 + 8, hh / 1.5 + 8); h.restore();
  for (let i = 0; i < (o.bus ? 16 : 5); i++) {
    const bx = x + R() * w, by = y + hh * (0.25 + R() * 0.7), br = 16 + R() * 40;
    const g = h.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, 'rgba(70,70,70,0.5)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    h.fillStyle = g; h.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  const seam = (x0, y0, x1, y1, lw = 2) => {
    c.strokeStyle = 'rgba(0,0,0,0.62)'; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0 + 1.5, y0 + 1.5); c.lineTo(x1 + 1.5, y1 + 1.5); c.stroke();
    h.strokeStyle = '#1c1c1c'; h.lineWidth = lw + 1.5; h.beginPath(); h.moveTo(x0, y0); h.lineTo(x1, y1); h.stroke();
    r.strokeStyle = '#d8d8d8'; r.lineWidth = lw + 3; r.beginPath(); r.moveTo(x0, y0); r.lineTo(x1, y1); r.stroke();
  };
  const rivet = (rx, ry, rad = 2.6) => {
    const g = h.createRadialGradient(rx, ry, 0, rx, ry, rad * 1.5); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#d0d0d0'); g.addColorStop(1, 'rgba(128,128,128,0)');
    h.fillStyle = g; h.fillRect(rx - rad * 2, ry - rad * 2, rad * 4, rad * 4);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(rx + 0.8, ry + 0.9, rad, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(rx - 0.5, ry - 0.6, rad * 0.55, 0, 7); c.fill();
  };
  const streak = (sx, sy, len, a = 0.2, wd = 3) => {
    const g = c.createLinearGradient(0, sy, 0, sy + len); g.addColorStop(0, `rgba(20,14,10,${a})`); g.addColorStop(1, 'rgba(20,14,10,0)');
    c.fillStyle = g; c.fillRect(sx, sy, wd, len);
    const g2 = r.createLinearGradient(0, sy, 0, sy + len); g2.addColorStop(0, 'rgba(230,230,230,0.6)'); g2.addColorStop(1, 'rgba(230,230,230,0)');
    r.fillStyle = g2; r.fillRect(sx, sy, wd, len);
  };
  if (o.bus) {
    // hammered lower panels: a field of overlapping dimples between the sill and the waist rail
    const y0 = Y(1.06), y1 = Y(0.16);
    for (let i = 0; i < 5200; i++) {
      const bx = x + R() * w, by = y0 + R() * (y1 - y0), br = 3 + R() * 4.5;
      const g = h.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, 'rgba(60,60,60,0.4)'); g.addColorStop(0.7, 'rgba(146,146,146,0.2)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      h.fillStyle = g; h.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + R() * 0.035})`; c.beginPath(); c.arc(x + R() * w, y0 + R() * (y1 - y0), 2 + R() * 3, 0, 7); c.fill(); }
    // riveted panels: vertical seams between the windows, rails at the waist, the cant rail and the sill
    for (let z = -o.len / 2 + 0.5; z < o.len / 2; z += 1.3) {
      seam(X(z), Y(2.5), X(z), Y(0.14));
      for (let m = 0.24; m < 2.5; m += 0.115) if (m < 1.24 || m > 2.24) { rivet(X(z) - 5, Y(m)); rivet(X(z) + 5, Y(m)); }
    }
    for (const m of [0.2, 1.06, 1.2, 2.3, 2.46]) { seam(x - 4, Y(m), x + w + 4, Y(m), m === 1.06 ? 3 : 2); for (let rx = x + 5; rx < x + w; rx += 11.6) rivet(rx, Y(m) + (m > 1.3 ? 5 : -5)); }
    // hatches: engine bay, battery box, fuel filler; a patched panel
    for (const [z, m, pw, ph] of [[4.1, 0.62, 0.95, 0.5], [-1.2, 0.56, 0.6, 0.36], [1.7, 0.6, 0.34, 0.3], [-4.3, 0.7, 0.5, 0.34]]) {
      c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2; c.strokeRect(X(z) - (pw * px) / 2, Y(m) - (ph * px) / 2, pw * px, ph * px);
      h.strokeStyle = '#202020'; h.lineWidth = 3; h.strokeRect(X(z) - (pw * px) / 2, Y(m) - (ph * px) / 2, pw * px, ph * px);
      h.fillStyle = 'rgba(160,160,160,0.5)'; h.fillRect(X(z) - (pw * px) / 2, Y(m) - (ph * px) / 2, pw * px, ph * px);
      for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(X(z) - pw * px * 0.3, Y(m) - ph * px * 0.3 + k * 7, pw * px * 0.6, 2.5); h.fillStyle = '#383838'; h.fillRect(X(z) - pw * px * 0.3, Y(m) - ph * px * 0.3 + k * 7, pw * px * 0.6, 3); }
    }
    // rain streaks from the gutter and the window sills
    for (let i = 0; i < 90; i++) streak(x + R() * w, Y(R() < 0.5 ? 2.46 : 1.24), 20 + R() * 70, 0.1 + R() * 0.2, 2 + R() * 4);
  }
  for (const z of o.seams || []) seam(X(z), y - 4, X(z), y + hh + 4);
  if (o.crease) { // pressed swage line along the flank + sill seam
    h.strokeStyle = 'rgba(210,210,210,0.8)'; h.lineWidth = 5; h.beginPath(); h.moveTo(x - 4, Y(o.hgt * o.crease)); h.lineTo(x + w + 4, Y(o.hgt * o.crease)); h.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 4, Y(o.hgt * o.crease) - 2); c.lineTo(x + w + 4, Y(o.hgt * o.crease) - 2); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.moveTo(x - 4, Y(o.hgt * o.crease) + 3); c.lineTo(x + w + 4, Y(o.hgt * o.crease) + 3); c.stroke();
    seam(x - 4, Y(o.hgt * 0.2), x + w + 4, Y(o.hgt * 0.2), 1.5);
  }
  if (o.flap) { c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 1.5; c.strokeRect(X(o.flap), Y(o.hgt * 0.92), 0.15 * px, 0.13 * px); h.strokeStyle = '#282828'; h.lineWidth = 2.5; h.strokeRect(X(o.flap), Y(o.hgt * 0.92), 0.15 * px, 0.13 * px); }
  if (o.ribs) { // pressed ribs of a pick-up bed
    for (let z = o.ribs[0]; z < o.ribs[1]; z += 0.26) {
      const g = h.createLinearGradient(X(z), 0, X(z) + 0.11 * px, 0); g.addColorStop(0, 'rgba(128,128,128,0)'); g.addColorStop(0.5, 'rgba(235,235,235,0.9)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      h.fillStyle = g; h.fillRect(X(z), Y(o.hgt * 0.86), 0.11 * px, hh * 0.62);
      c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(X(z) + 0.1 * px, Y(o.hgt * 0.86), 2, hh * 0.62);
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(X(z) + 0.03 * px, Y(o.hgt * 0.86), 2, hh * 0.62);
    }
    seam(X(o.ribs[0] - 0.06), Y(o.hgt * 0.93), X(o.ribs[1] + 0.06), Y(o.hgt * 0.93));
  }
  if (o.rivets) { // tuk-tuk tub: rolled top edge, a pressed panel, rivets along both
    for (const m of [o.hgt * 0.9, o.hgt * 0.14]) { seam(x - 4, Y(m), x + w + 4, Y(m), 1.5); for (let rx = x + 8; rx < x + w; rx += 26) rivet(rx, Y(m) + 7, 3); }
  }
  if (o.swage) {
    h.strokeStyle = 'rgba(215,215,215,0.85)'; h.lineWidth = 7; h.strokeRect(x + w * 0.08, Y(o.hgt * 0.8), w * 0.84, hh * 0.56);
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 2; c.strokeRect(x + w * 0.08 + 3, Y(o.hgt * 0.8) + 3, w * 0.84, hh * 0.56);
  }
  // scratches + stone chips
  for (let i = 0; i < (o.bus ? 60 : 22); i++) {
    const sx = x + R() * w, sy = y + hh * (0.2 + R() * 0.75), len = 10 + R() * 60, a = (R() - 0.5) * 0.5;
    c.strokeStyle = `rgba(255,255,255,${0.1 + R() * 0.16})`; c.lineWidth = 0.8 + R(); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len); c.stroke();
    r.strokeStyle = '#c8c8c8'; r.lineWidth = 2; r.beginPath(); r.moveTo(sx, sy); r.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len); r.stroke();
  }
  for (let i = 0; i < (o.bus ? 260 : 90) * (1 + (o.rust || 0)); i++) {
    const t = R() * R(), sx = x + R() * w, sy = y + hh - t * hh * 0.9, rad = 0.8 + R() * (o.rust ? 3.4 : 2.2);
    c.fillStyle = R() < 0.5 + (o.rust || 0) * 0.3 ? `rgba(70,34,16,${0.5 + R() * 0.4})` : `rgba(18,18,20,${0.4 + R() * 0.4})`;
    c.beginPath(); c.arc(sx, sy, rad, 0, 7); c.fill();
    h.fillStyle = '#585858'; h.beginPath(); h.arc(sx, sy, rad, 0, 7); h.fill();
    r.fillStyle = '#f0f0f0'; r.beginPath(); r.arc(sx, sy, rad + 1, 0, 7); r.fill();
  }
  // spray thrown up behind the wheels
  for (const z of o.arches || (o.bus ? [-3.3, 3.0] : [])) {
    const ax = X(z), rad = (o.bus ? 1.25 : 0.62) * px;
    for (const [k, col] of [[c, 'rgba(26,20,16,0.6)'], [r, 'rgba(245,245,245,0.9)']]) {
      const g = k.createRadialGradient(ax + rad * 0.25, y + hh, rad * 0.35, ax + rad * 0.25, y + hh, rad * 1.5); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      k.fillStyle = g; k.fillRect(ax - rad * 1.5, y, rad * 3.4, hh + 4);
    }
  }
  // road grime: dark, matt band rising from the sill, uneven along the length
  const gh = hh * o.grime;
  for (let i = 0; i < w + 8; i += 4) {
    const t = gh * (0.75 + 0.5 * Math.sin(i * 0.021 + o.len) * Math.sin(i * 0.007) + R() * 0.25);
    const g = c.createLinearGradient(0, y + hh + 4 - t, 0, y + hh + 4); g.addColorStop(0, 'rgba(24,18,14,0)'); g.addColorStop(1, 'rgba(24,18,14,0.72)');
    c.fillStyle = g; c.fillRect(x - 4 + i, y + hh + 4 - t, 4, t);
    const g2 = r.createLinearGradient(0, y + hh + 4 - t, 0, y + hh + 4); g2.addColorStop(0, 'rgba(250,250,250,0)'); g2.addColorStop(1, 'rgba(250,250,250,0.95)');
    r.fillStyle = g2; r.fillRect(x - 4 + i, y + hh + 4 - t, 4, t);
  }
  // roughness breakup everywhere: wiped / dusty patches
  for (let i = 0; i < 60; i++) {
    const bx = x + R() * w, by = y + R() * hh, br = 10 + R() * 50, g = r.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, R() < 0.5 ? 'rgba(190,190,190,0.5)' : 'rgba(96,96,96,0.5)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    r.fillStyle = g; r.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  for (const k of [c, h, r]) k.restore();
  D[key] = uvRect(S, S, x, y, w, hh, 2);
}

/** Fine pebble grain for plastics, rubber and bare steel: stops bumpers and trim looking like flat colour. */
function paintGrain(P, D, S, key, x, y, w) {
  const { c, h, r, R } = P;
  c.fillStyle = '#eeeeee'; c.fillRect(x - 4, y - 4, w + 8, w + 8);
  const ci = c.getImageData(x - 4, y - 4, w + 8, w + 8), hi = h.getImageData(x - 4, y - 4, w + 8, w + 8), ri = r.getImageData(x - 4, y - 4, w + 8, w + 8);
  for (let i = 0; i < ci.data.length; i += 4) {
    const n = R(), v = 205 + n * 50, hh = 128 + (R() - 0.5) * 80, rr = 120 + R() * 60;
    ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = v; hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = hh; ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rr;
  }
  c.putImageData(ci, x - 4, y - 4); h.putImageData(hi, x - 4, y - 4); r.putImageData(ri, x - 4, y - 4);
  for (let i = 0; i < 26; i++) { // scuffs
    const bx = x + R() * w, by = y + R() * w, br = 5 + R() * 18, g = c.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},0.12)`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  D[key] = uvRect(S, S, x, y, w, w, 2);
}

/** Route number roundel + the stickers every Bangkok vehicle collects. Slightly raised, glossy vinyl. */
function paintStickers(P, D, S) {
  const { c, h, r } = P;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const put = (key, x, y, w, hh, fn) => {
    c.save(); c.beginPath(); c.rect(x, y, w, hh); c.clip(); fn(); c.restore();
    h.fillStyle = '#b4b4b4'; h.fillRect(x + 2, y + 2, w - 4, hh - 4);
    r.fillStyle = '#4c4c4c'; r.fillRect(x, y, w, hh);
    D[key] = uvRect(S, S, x, y, w, hh, 1);
  };
  put('num25', 1820, 1450, 128, 128, () => { // route number panel
    c.fillStyle = '#f4f0e4'; c.fillRect(1820, 1450, 128, 128);
    c.strokeStyle = '#b0121a'; c.lineWidth = 8; c.strokeRect(1826, 1456, 116, 116);
    c.fillStyle = '#b0121a'; c.font = FONT(84); c.fillText('25', 1884, 1518);
  });
  put('stkSafe', 1840, 662, 200, 72, () => { // "safety first"
    c.fillStyle = '#ffd21a'; c.fillRect(1840, 662, 200, 72); c.strokeStyle = '#111'; c.lineWidth = 5; c.strokeRect(1844, 666, 192, 64);
    c.fillStyle = '#111'; fit(c, 'ปลอดภัยไว้ก่อน', 176, 34); c.fillText('ปลอดภัยไว้ก่อน', 1940, 700);
  });
  put('stkLove', 1840, 740, 200, 72, () => { // "I love Yaowarat"
    c.fillStyle = '#f6f6f2'; c.fillRect(1840, 740, 200, 72);
    c.fillStyle = '#d0142a'; fit(c, 'รัก ♥ เยาวราช', 180, 36); c.fillText('รัก ♥ เยาวราช', 1940, 778);
  });
  put('stkGas', 1840, 818, 94, 94, () => { // gas-fuelled vehicle diamond
    c.fillStyle = '#12a04a'; c.fillRect(1840, 818, 94, 94);
    c.save(); c.translate(1887, 865); c.rotate(Math.PI / 4); c.fillStyle = '#f6f6f2'; c.fillRect(-30, -30, 60, 60); c.restore();
    c.fillStyle = '#12a04a'; c.font = FONT(30); c.fillText('NGV', 1887, 867);
  });
  put('stkYant', 1944, 818, 94, 94, () => { // lucky yantra
    c.fillStyle = '#b0121a'; c.fillRect(1944, 818, 94, 94);
    c.strokeStyle = '#ffd24a'; c.lineWidth = 3;
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(1991 + i * 22 - 10, 886); c.lineTo(1991 + i * 22, 850 + Math.abs(i) * 10); c.lineTo(1991 + i * 22 + 10, 886); c.stroke(); }
    c.fillStyle = '#ffd24a'; c.font = FONT(15, 700); c.fillText('เฮง เฮง เฮง', 1991, 898); c.beginPath(); c.arc(1991, 836, 6, 0, 7); c.stroke();
  });
}

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shadeCss(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.round(((n >> 16) & 255) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)})`;
}
