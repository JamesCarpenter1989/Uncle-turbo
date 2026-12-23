// chartex.js — textures for people.
//   buildCharaAtlas()  the hero driver, Somchai (2048x2048 albedo + detail map: normal RG, roughness B):
//                      head (skin, stubble shadow on the shaved scalp and jaw, moustache, creases),
//                      torso (ribbed white vest with wrinkles over tattooed skin), both arms
//                      (sak yant: dotted script rows, Hah Taew on the left shoulder, tiger stripes on
//                      the left forearm), hands, legs, shorts, amulet.
//   paintPeopleTiles() the 18 tiles every pedestrian / passenger is dressed from (faces, skin, hair,
//                      T-shirts, polo, check, football shirt, vest, apron, floral, denim, shorts, sarong, bag).
//   buildPeopleAtlas() those tiles as the street's people atlas (1024x1280, unlit).
import { rng, pick } from './kit.js';
import { mk, toTex, dataTex, heightToNormal, uvRect, FONT } from './textures.js';

const SKIN = '#a8744f';
const INK = 'rgba(22,38,52,0.95)';

/** Skin: base tone, warm / cool blotches, freckles. */
function skinBase(c, x, y, w, h, R, tone = SKIN) {
  c.fillStyle = tone; c.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 900; i++) {
    const bx = x + R() * w, by = y + R() * h, br = 10 + R() * 46, g = c.createRadialGradient(bx, by, 0, bx, by, br), k = R();
    g.addColorStop(0, k < 0.4 ? `rgba(150,60,40,${0.03 + R() * 0.05})` : k < 0.75 ? `rgba(60,30,18,${0.03 + R() * 0.05})` : `rgba(255,214,170,${0.03 + R() * 0.05})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(Math.max(x, bx - br), Math.max(y, by - br), Math.min(br * 2, x + w - Math.max(x, bx - br)), Math.min(br * 2, y + h - Math.max(y, by - br)));
  }
  for (let i = 0; i < (w * h) / 60; i++) { c.fillStyle = `rgba(${R() < 0.6 ? '70,34,20' : '255,220,190'},${0.04 + R() * 0.09})`; c.fillRect(x + R() * w, y + R() * h, 0.8 + R() * 1.2, 0.8 + R() * 1.2); }
}
/** Pores / fine relief into a height canvas. */
function pores(h, x, y, w, hh, R, n = 1) {
  for (let i = 0; i < ((w * hh) / 30) * n; i++) { const v = R() < 0.5 ? 96 : 160; h.fillStyle = `rgba(${v},${v},${v},0.35)`; h.fillRect(x + R() * w, y + R() * hh, 1 + R() * 1.4, 1 + R() * 1.4); }
}
/** Break an ink layer up into hand-poked dots, then stamp it on the skin (slightly faded, a little bled). */
function stampInk(c, layer, x, y, w, h, R, K) {
  const l = layer.getContext('2d');
  l.save(); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (layer.width * layer.height) / 26; i++) { l.fillStyle = `rgba(0,0,0,${0.35 + R() * 0.5})`; l.fillRect(R() * layer.width, R() * layer.height, 0.8 * K + R() * K, 0.8 * K + R() * K); }
  l.restore();
  c.save(); c.globalAlpha = 0.2; c.drawImage(layer, x - 1, y - 1, w + 2, h + 2); c.globalAlpha = 0.86; c.drawImage(layer, x, y, w, h); c.restore();
}
/** A sak yant script row: Thai-letter mantra syllables with an unalome flourish over some of them. */
const MANTRA = ['นะ โม พุท ธา ยะ', 'มะ อะ อุ', 'อิ ติ ปิ โส', 'นะ มะ พะ ทะ', 'จะ ภะ กะ สะ', 'พุท โธ', 'อิ สวา สุ', 'นะ ชา ลี ติ', 'อุ อา กะ สะ', 'ภะ คะ วา'];
function scriptRow(l, R, x0, x1, y, px, slant = 0) {
  l.save(); l.font = FONT(px, 700); l.textAlign = 'left'; l.textBaseline = 'alphabetic'; l.fillStyle = INK; l.strokeStyle = INK; l.lineWidth = Math.max(1, px * 0.07);
  let x = x0;
  while (x < x1) {
    const s = pick(R, MANTRA), wd = l.measureText(s).width;
    if (x + wd > x1 + px) break;
    const yy = y + slant * (x - x0);
    l.fillText(s, x, yy);
    if (R() < 0.6) unalome(l, x + wd * (0.2 + R() * 0.6), yy - px * 0.95, px * 0.5);
    x += wd + px * 0.5;
  }
  l.restore();
}
/** Unalome: a little spiral that straightens into a zigzag rising to a point. */
function unalome(l, x, y, s) {
  l.beginPath();
  for (let i = 0; i <= 14; i++) { const a = i * 0.7, r = s * 0.32 * (1 - i / 18); l[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); }
  for (let i = 1; i <= 4; i++) l.lineTo(x + (i % 2 ? 1 : -1) * s * 0.16 * (1 - i / 5), y - s * (0.3 + i * 0.16));
  l.lineTo(x, y - s * 1.2); l.stroke();
}

export function buildCharaAtlas(maxAniso) {
  const K = 2, S = 1024 * K;
  const [cv, c] = mk(S, S), [hv, h] = mk(S, S), [rv, r] = mk(S, S);
  const R = rng(5150);
  for (const k of [c, h, r]) k.scale(K, K);
  c.fillStyle = SKIN; c.fillRect(0, 0, 1024, 1024);
  h.fillStyle = '#808080'; h.fillRect(0, 0, 1024, 1024);
  r.fillStyle = '#808080'; r.fillRect(0, 0, 1024, 1024);
  const D = {};
  const rect = (key, x, y, w, hh, inset = 1.5) => { D[key] = uvRect(1024, 1024, x, y, w, hh, inset); };
  const layer = (w, hh) => { const [lv, l] = mk(w * K, hh * K); l.scale(K, K); l.lineCap = 'round'; l.lineJoin = 'round'; return [lv, l]; };
  const line = (k, pts, style, lw) => { k.strokeStyle = style; k.lineWidth = lw; k.lineCap = 'round'; k.beginPath(); pts.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](p[0], p[1])); k.stroke(); };
  const curve = (k, x0, y0, cx, cy, x1, y1, style, lw) => { k.strokeStyle = style; k.lineWidth = lw; k.lineCap = 'round'; k.beginPath(); k.moveTo(x0, y0); k.quadraticCurveTo(cx, cy, x1, y1); k.stroke(); };
  /** A skin crease: dark line, soft highlight above it, a groove in the height map. */
  const crease = (x0, y0, cx, cy, x1, y1, lw = 2, a = 0.4) => {
    curve(c, x0, y0, cx, cy, x1, y1, `rgba(60,24,14,${a})`, lw);
    curve(c, x0, y0 - lw * 1.4, cx, cy - lw * 1.4, x1, y1 - lw * 1.4, `rgba(255,220,180,${a * 0.25})`, lw * 1.5);
    curve(h, x0, y0, cx, cy, x1, y1, 'rgba(40,40,40,0.85)', lw * 1.3);
    curve(h, x0, y0 - lw * 2.2, cx, cy - lw * 2.2, x1, y1 - lw * 2.2, 'rgba(180,180,180,0.5)', lw * 2.4);
  };

  // =========================================================================
  // HEAD (0,0) 512x512.  x = 256 + angle/360*512 (0 = face, seam at the back), y = 256*(1 - height)
  // =========================================================================
  {
    c.save(); c.beginPath(); c.rect(0, 0, 512, 512); c.clip();
    skinBase(c, 0, 0, 512, 512, R);
    const X = (deg) => 256 + (deg / 360) * 512, Y = (dy) => 256 * (1 - dy);
    const lerpPts = (pts, a) => { for (let i = 1; i < pts.length; i++) if (a <= pts[i][0]) { const t = (a - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; } return pts[pts.length - 1][1]; };
    const HAIRLINE = [[0, 0.6], [18, 0.63], [34, 0.73], [48, 0.56], [60, 0.3], [68, 0.05], [74, -0.13], [83, -0.13], [89, 0.12], [100, 0.04], [115, -0.2], [140, -0.38], [180, -0.46]];
    const BEARD = [[0, -0.3], [14, -0.3], [22, -0.37], [40, -0.31], [60, -0.21], [74, -0.1], [82, -0.1], [83, -2], [180, -2]];
    const hairAt = (x) => lerpPts(HAIRLINE, Math.abs(((x - 256) / 512) * 360)), beardAt = (x) => lerpPts(BEARD, Math.abs(((x - 256) / 512) * 360));
    // flush on the cheeks, nose and ears; shade under the brow, beside the nose, under the lip and the jaw
    const blot = (x, y, rx, ry, col) => { c.save(); c.translate(x, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore(); };
    for (const s of [-1, 1]) {
      blot(X(s * 38), Y(-0.12), 34, 26, 'rgba(168,64,44,0.22)');
      blot(X(s * 90), Y(0.02), 20, 34, 'rgba(160,60,44,0.25)');
      blot(X(s * 22), Y(0.085), 22, 13, 'rgba(50,20,12,0.4)');            // eye socket
      blot(X(s * 11), Y(-0.14), 7, 20, 'rgba(60,24,14,0.3)');             // side of the nose
      blot(X(s * 60), Y(-0.62), 60, 30, 'rgba(50,20,12,0.3)');            // under the jaw
    }
    blot(X(0), Y(-0.12), 14, 16, 'rgba(176,70,48,0.22)');
    blot(X(0), Y(-0.56), 20, 8, 'rgba(50,20,12,0.32)');
    blot(X(0), Y(0.5), 70, 44, 'rgba(255,220,180,0.12)');                 // forehead catches the light
    const under = c.createLinearGradient(0, Y(-0.72), 0, 512); under.addColorStop(0, 'rgba(46,18,10,0)'); under.addColorStop(1, 'rgba(46,18,10,0.5)');
    c.fillStyle = under; c.fillRect(0, Y(-0.72), 512, 512 - Y(-0.72));
    // shaved scalp: a blue-grey shadow, soft at the hairline, then thousands of stubble dots
    for (const [off, a] of [[7, 0.07], [3, 0.09], [0, 0.13]]) {
      c.fillStyle = `rgba(38,36,48,${a})`; c.beginPath(); c.moveTo(0, 0);
      for (let x = 0; x <= 512; x += 4) c.lineTo(x, Y(hairAt(x)) + off);
      c.lineTo(512, 0); c.closePath(); c.fill();
    }
    for (const [off, a] of [[-6, 0.05], [0, 0.08]]) { // beard shadow: jaw, chin, upper lip, down the neck
      c.fillStyle = `rgba(34,30,38,${a})`; c.beginPath(); c.moveTo(X(-83), 512);
      for (let x = X(-83); x <= X(83); x += 4) c.lineTo(x, Y(beardAt(x)) + off);
      c.lineTo(X(83), 512); c.closePath(); c.fill();
    }
    for (let i = 0; i < 52000; i++) {
      const x = R() * 512, y = R() * 512, dy = 1 - y / 256, hb = hairAt(x) + (R() - 0.5) * 0.07;
      const scalp = dy > hb, beard = !scalp && dy < beardAt(x) + (R() - 0.5) * 0.06 && R() < 0.55 * Math.min(1, (dy + 1.3) / 0.5);
      if (!scalp && !beard) continue;
      if (beard && Math.abs(x - 256) < 20 && Math.abs(dy + 0.455) < 0.045) continue; // lips
      c.fillStyle = `rgba(${R() < 0.12 ? '150,150,156' : '20,18,22'},${0.3 + R() * 0.4})`; // a few grey ones: he is 50
      c.fillRect(x, y, 0.7 + R() * 0.7, 0.7 + R() * 0.9);
      if (R() < 0.3) { h.fillStyle = 'rgba(190,190,190,0.5)'; h.fillRect(x, y, 1.2, 1.2); }
    }
    // brows, eyes (mostly behind the shades), lips, moustache
    for (const s of [-1, 1]) {
      for (let i = 0; i < 70; i++) { const t = R(), bx = X(s * (7 + t * 24)), by = Y(0.2 + Math.sin(t * 3.1) * 0.03 - t * 0.03) + (R() - 0.5) * 7; line(c, [[bx, by], [bx + s * (3 + R() * 4), by - 2 + R() * 2]], `rgba(22,16,14,${0.5 + R() * 0.4})`, 1.3); }
      c.fillStyle = '#e8ddd0'; c.beginPath(); c.ellipse(X(s * 21.5), Y(0.085), 9, 3.6, 0, 0, 7); c.fill();
      c.fillStyle = '#20140e'; c.beginPath(); c.arc(X(s * 21.5), Y(0.085), 3.6, 0, 7); c.fill();
      curve(c, X(s * 21.5) - 10, Y(0.085), X(s * 21.5), Y(0.085) - 6, X(s * 21.5) + 10, Y(0.085), 'rgba(30,14,10,0.8)', 1.6);
      for (let i = 0; i < 3; i++) crease(X(s * 33), Y(0.1) - 3 + i * 4, X(s * 37), Y(0.1) - 4 + i * 5, X(s * 41), Y(0.1) - 6 + i * 7, 0.8, 0.3); // crow's feet
      crease(X(s * 11), Y(-0.2), X(s * 21), Y(-0.3), X(s * 22), Y(-0.48), 1.6, 0.35);                                                // nasolabial fold
    }
    for (let i = 0; i < 3; i++) crease(X(-26 + i * 3), Y(0.36 + i * 0.09), X(0), Y(0.385 + i * 0.09), X(26 - i * 3), Y(0.36 + i * 0.09), 1.1, 0.26); // forehead lines
    c.fillStyle = 'rgba(126,60,50,0.75)'; c.beginPath(); c.ellipse(X(0), Y(-0.455), 17, 5, 0, 0, 7); c.fill();
    line(c, [[X(-12), Y(-0.45)], [X(0), Y(-0.445)], [X(12), Y(-0.45)]], 'rgba(50,20,16,0.8)', 1.3);
    for (let i = 0; i < 420; i++) { // moustache: thick, drooping at the corners
      const t = R() * 2 - 1, mx = X(t * 20), drop = Math.pow(Math.abs(t), 2.2) * 0.12, my = Y(-0.31 - drop - R() * 0.07);
      line(c, [[mx, my], [mx + t * 3 + (R() - 0.5) * 2, my + 5 + R() * 4]], `rgba(${R() < 0.15 ? '120,116,116' : '18,13,11'},${0.6 + R() * 0.4})`, 1.2);
    }
    // creases in the thick neck under the skull (what the chase camera sees) — they wrap round the seam
    for (const [dy, a] of [[-0.56, 0.5], [-0.74, 0.42]]) for (const ox of [-512, 0, 512]) {
      crease(ox + X(105), Y(dy + 0.05), ox + X(180), Y(dy - 0.03), ox + X(255), Y(dy + 0.05), 2.4, a);
    }
    for (const ox of [0, 512]) { const g = c.createRadialGradient(ox, Y(-0.62), 4, ox, Y(-0.62), 80); g.addColorStop(0, 'rgba(255,214,170,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(ox - 80, Y(-0.62) - 40, 160, 80); }
    pores(h, 0, 0, 512, 512, R, 1);
    // sweat on the crown and forehead: glossier
    r.save(); r.beginPath(); r.rect(0, 0, 512, 512); r.clip();
    r.fillStyle = '#909090'; r.fillRect(0, 0, 512, 512);
    const sg = r.createLinearGradient(0, 0, 0, 200); sg.addColorStop(0, 'rgba(70,70,70,0.9)'); sg.addColorStop(1, 'rgba(70,70,70,0)'); r.fillStyle = sg; r.fillRect(0, 0, 512, 200);
    for (let i = 0; i < 60; i++) { r.fillStyle = `rgba(60,60,60,${0.2 + R() * 0.3})`; r.beginPath(); r.arc(R() * 512, R() * 420, 3 + R() * 12, 0, 7); r.fill(); }
    r.restore();
    c.restore();
    rect('head', 0, 0, 512, 512, 0.5);
  }

  // =========================================================================
  // TORSO (512,0) 512x512.  x: 256 = spine, 128 / 384 = flanks, 0 / 512 = front; y: 0 = neck, 512 = seat
  // =========================================================================
  {
    const ox = 512;
    for (const k of [c, h, r]) { k.save(); k.translate(ox, 0); k.beginPath(); k.rect(0, 0, 512, 512); k.clip(); }
    // skin everywhere first (shoulders, upper back, chest), with the back's landmarks
    skinBase(c, 0, 0, 512, 512, R);
    pores(h, 0, 0, 512, 200, R, 0.6);
    const sp = c.createLinearGradient(236, 0, 276, 0); sp.addColorStop(0, 'rgba(50,20,12,0)'); sp.addColorStop(0.5, 'rgba(50,20,12,0.28)'); sp.addColorStop(1, 'rgba(50,20,12,0)');
    c.fillStyle = sp; c.fillRect(236, 20, 40, 200);
    for (const s of [-1, 1]) { const g = c.createRadialGradient(256 + s * 40, 70, 4, 256 + s * 40, 70, 46); g.addColorStop(0, 'rgba(255,216,176,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(256 + s * 40 - 46, 24, 92, 92); }
    crease(150, 10, 256, 22, 362, 10, 2.2, 0.36); // roll at the base of the neck
    // tattoos on the upper back: Gao Yord (nine spires) under the nape, script rows, a ring yant each side
    {
      const [lv, l] = layer(512, 230);
      l.strokeStyle = INK; l.fillStyle = INK; l.lineWidth = 2;
      for (let i = -4; i <= 4; i++) {
        const bx = 256 + i * 9.5, top = 30 + Math.abs(i) * 7, base = 78;
        l.lineWidth = 1.6; l.beginPath(); l.moveTo(bx - 4, base); l.lineTo(bx - 4, top + 12); l.lineTo(bx, top + 6); l.lineTo(bx + 4, top + 12); l.lineTo(bx + 4, base); l.stroke();
        for (let j = 0; j < 3; j++) l.fillRect(bx - 1.6, top + 18 + j * 8, 3.2, 4);
        unalome(l, bx, top + 4, 9);
      }
      l.lineWidth = 2; l.strokeRect(210, 80, 92, 3);
      for (let j = 0; j < 4; j++) scriptRow(l, R, 214 + j * 5, 300 - j * 5, 97 + j * 12, 9.5);
      for (const s of [-1, 1]) { // ring yants on the shoulder blades (half hidden by the vest straps)
        const cx = 256 + s * 82, cy = 62;
        for (const rad of [22, 16, 9]) { l.beginPath(); l.arc(cx, cy, rad, 0, 7); l.stroke(); }
        for (let a = 0; a < 8; a++) { const an = (a / 8) * 6.283; l.beginPath(); l.moveTo(cx + Math.cos(an) * 9, cy + Math.sin(an) * 9); l.lineTo(cx + Math.cos(an) * 22, cy + Math.sin(an) * 22); l.stroke(); unalome(l, cx + Math.cos(an) * 27, cy + Math.sin(an) * 27 + 4, 7); }
        for (let j = 0; j < 3; j++) scriptRow(l, R, cx - 30, cx + 30, 104 + j * 11, 8);
      }
      stampInk(c, lv, 0, 0, 512, 230, R, K);
    }
    // the vest: everything except the scooped neck (front and back) and the two deep armholes
    const holes = (k) => {
      k.beginPath();
      k.moveTo(196, -4); k.bezierCurveTo(196, 110, 226, 152, 256, 152); k.bezierCurveTo(286, 152, 316, 110, 316, -4); k.closePath();                   // back scoop
      for (const m of [0, 1]) { const q = (x) => (m ? 512 - x : x);
        k.moveTo(q(172), -4); k.bezierCurveTo(q(168), 80, q(160), 130, q(128), 146); k.bezierCurveTo(q(96), 130, q(84), 80, q(80), -4); k.closePath(); // armhole
        k.moveTo(q(56), -4); k.bezierCurveTo(q(56), 96, q(30), 128, q(-4), 128); k.lineTo(q(-4), -4); k.closePath();                                   // front scoop (half)
      }
    };
    const [vv, v] = layer(512, 512), [vh, vH] = layer(512, 512);
    v.fillStyle = '#eeeeea'; v.fillRect(0, 0, 512, 512);
    vH.fillStyle = '#b0b0b0'; vH.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 3) { // rib knit
      v.fillStyle = 'rgba(0,0,0,0.075)'; v.fillRect(x, 0, 1, 512); v.fillStyle = 'rgba(255,255,255,0.3)'; v.fillRect(x + 1.4, 0, 0.8, 512);
      vH.fillStyle = 'rgba(40,40,40,0.4)'; vH.fillRect(x, 0, 1, 512);
    }
    const fold = (x0, y0, cx, cy, x1, y1, lw, a) => {
      curve(v, x0, y0, cx, cy, x1, y1, `rgba(40,44,60,${a})`, lw); curve(v, x0, y0 - lw * 0.9, cx, cy - lw * 0.9, x1, y1 - lw * 0.9, `rgba(255,255,255,${a * 1.6})`, lw * 0.8);
      curve(vH, x0, y0, cx, cy, x1, y1, 'rgba(60,60,60,0.55)', lw * 1.2); curve(vH, x0, y0 - lw * 1.3, cx, cy - lw * 1.3, x1, y1 - lw * 1.3, 'rgba(235,235,235,0.5)', lw * 1.3);
    };
    for (let i = 0; i < 7; i++) { const y = 246 + i * 36 + R() * 14, sag = 10 + R() * 16; fold(120 + R() * 40, y - 6, 256 + (R() - 0.5) * 60, y + sag, 392 - R() * 40, y - 6, 5 + R() * 5, 0.1 + R() * 0.06); } // lower back, bunched by sitting
    for (const m of [0, 1]) { const q = (x) => (m ? 512 - x : x);
      for (let i = 0; i < 5; i++) fold(q(128 + i * 5), 152 + i * 6, q(150 + i * 14), 220 + i * 22, q(210 + i * 12), 250 + i * 40, 4 + R() * 4, 0.09 + R() * 0.05); // pulled from the armpit across the back
      for (let i = 0; i < 4; i++) fold(q(120 - i * 5), 156 + i * 8, q(90 - i * 8), 230 + i * 20, q(40 - i * 6), 270 + i * 44, 4 + R() * 4, 0.08 + R() * 0.05);    // and round the belly
      for (let i = 0; i < 4; i++) fold(q(0), 300 + i * 44, q(40), 312 + i * 44, q(90), 296 + i * 46, 5, 0.07);                                                    // belly rolls
    }
    for (let i = 0; i < 26; i++) { const bx = R() * 512, by = 140 + R() * 372, br = 20 + R() * 60, g = v.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, `rgba(${R() < 0.5 ? '120,112,84' : '60,64,84'},${0.04 + R() * 0.07})`); g.addColorStop(1, 'rgba(0,0,0,0)'); v.fillStyle = g; v.fillRect(bx - br, by - br, br * 2, br * 2); }
    const sw = v.createLinearGradient(226, 0, 286, 0); sw.addColorStop(0, 'rgba(96,100,104,0)'); sw.addColorStop(0.5, 'rgba(96,100,104,0.2)'); sw.addColorStop(1, 'rgba(96,100,104,0)'); v.fillStyle = sw; v.fillRect(226, 150, 60, 250); // damp down the spine
    v.fillStyle = 'rgba(0,0,0,0.12)'; v.fillRect(0, 496, 512, 2);
    for (const [k2, cut] of [[v, 'rgba(0,0,0,1)'], [vH, 'rgba(0,0,0,1)']]) { k2.save(); k2.globalCompositeOperation = 'destination-out'; k2.fillStyle = cut; holes(k2); k2.fill(); k2.restore(); }
    // soft shadow the vest edge throws on the skin, then the vest, then its bound edges
    c.save(); c.strokeStyle = 'rgba(40,16,10,0.3)'; c.lineWidth = 7; holes(c); c.stroke(); c.restore();
    c.drawImage(vv, 0, 0, 512, 512);
    h.drawImage(vh, 0, 0, 512, 512);
    c.save(); c.strokeStyle = 'rgba(250,250,246,0.95)'; c.lineWidth = 5; holes(c); c.stroke(); c.strokeStyle = 'rgba(60,60,70,0.35)'; c.lineWidth = 1; holes(c); c.stroke(); c.restore();
    h.save(); h.strokeStyle = '#f0f0f0'; h.lineWidth = 5; holes(h); h.stroke(); h.restore();
    // roughness: fabric matt, skin with a sweat sheen
    r.fillStyle = '#d8d8d8'; r.fillRect(0, 0, 512, 512);
    r.save(); holes(r); r.clip(); r.fillStyle = '#6c6c6c'; r.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) { r.fillStyle = `rgba(50,50,50,${0.2 + R() * 0.3})`; r.beginPath(); r.arc(R() * 512, R() * 160, 3 + R() * 10, 0, 7); r.fill(); }
    r.restore();
    for (const k of [c, h, r]) k.restore();
    rect('torso', 512, 0, 512, 512, 0.5);
  }

  // =========================================================================
  // ARMS (0,512) left, (256,512) right: 256x512 each. x: 128 = the side the chase camera sees,
  // y: 0 = shoulder, ~285 = elbow, 512 = wrist. Rows wrap round the arm.
  // =========================================================================
  for (const side of [0, 1]) {
    const ox = side * 256, oy = 512;
    c.save(); c.translate(ox, oy); c.beginPath(); c.rect(0, 0, 256, 512); c.clip();
    skinBase(c, 0, 0, 256, 512, R);
    // rounder: a lighter band where the arm faces out, darker underneath
    const g = c.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(50,20,12,0.22)'); g.addColorStop(0.5, 'rgba(255,220,180,0.08)'); g.addColorStop(1, 'rgba(50,20,12,0.22)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 512);
    const eg = c.createRadialGradient(128, 285, 2, 128, 285, 34); eg.addColorStop(0, 'rgba(70,34,22,0.4)'); eg.addColorStop(1, 'rgba(70,34,22,0)'); c.fillStyle = eg; c.fillRect(90, 250, 76, 70); // elbow
    for (let i = 0; i < 700; i++) { const hx = R() * 256, hy = 300 + R() * 200; line(c, [[hx, hy], [hx + (R() - 0.5) * 3, hy + 3 + R() * 4]], `rgba(30,18,12,${0.1 + R() * 0.16})`, 0.6); } // forearm hair
    const [lv, l] = layer(256, 512);
    l.strokeStyle = INK; l.fillStyle = INK;
    const wrapLine = (y, lw = 2.4) => { l.lineWidth = lw; l.beginPath(); l.moveTo(-4, y); l.lineTo(260, y); l.stroke(); };
    if (side === 0) {
      // LEFT shoulder: Hah Taew, the five sacred lines, each with its unalome; slanting the traditional way
      for (let i = 0; i < 5; i++) { scriptRow(l, R, 58, 204, 34 + i * 17, 12.5, -0.06); l.lineWidth = 1.2; unalome(l, 54, 34 + i * 17 - 3, 8); }
      wrapLine(116); wrapLine(122, 1.2);
      // upper arm: dotted script rows all the way round
      for (let i = 0; i < 8; i++) scriptRow(l, R, -6 + (i % 2) * 14, 262, 142 + i * 14.5, 10.5);
      wrapLine(258, 1.2); wrapLine(264); wrapLine(312); wrapLine(318, 1.2);
      // forearm: tiger stripes
      for (let k2 = 0; k2 < 2; k2++) for (let i = 0; i < 9; i++) {
        const yy = 338 + i * 17 + (k2 ? 8 : 0), x0 = k2 * 128 + (i % 2 ? 0 : 14), wd = 86 + ((i * 37) % 30);
        l.beginPath(); l.moveTo(x0, yy); l.quadraticCurveTo(x0 + wd * 0.45, yy + 13 + (i % 3) * 3, x0 + wd, yy - 4); l.quadraticCurveTo(x0 + wd * 0.5, yy + 4, x0, yy); l.fill();
        if (i % 3 === 0) { l.beginPath(); l.moveTo(x0 + wd * 0.5, yy + 6); l.quadraticCurveTo(x0 + wd * 0.8, yy + 15, x0 + wd + 18, yy + 4); l.quadraticCurveTo(x0 + wd * 0.8, yy + 9, x0 + wd * 0.5, yy + 6); l.fill(); }
      }
      wrapLine(496); wrapLine(503, 1.4);
    } else {
      // RIGHT shoulder: Paed Tidt (eight directions) ring yant
      const cx = 128, cy = 58; l.lineWidth = 1.8;
      for (const rad of [44, 36, 20, 9]) { l.beginPath(); l.arc(cx, cy, rad, 0, 7); l.stroke(); }
      for (let a = 0; a < 8; a++) { const an = (a / 8) * 6.283 + 0.39; l.beginPath(); l.moveTo(cx + Math.cos(an) * 20, cy + Math.sin(an) * 20); l.lineTo(cx + Math.cos(an) * 36, cy + Math.sin(an) * 36); l.stroke(); l.save(); l.font = FONT(9, 700); l.textAlign = 'center'; l.textBaseline = 'middle'; l.fillText(pick(R, ['นะ', 'โม', 'พุท', 'ธา', 'ยะ', 'อุ', 'มะ', 'อะ']), cx + Math.cos(an + 0.39) * 28, cy + Math.sin(an + 0.39) * 28); l.restore(); }
      unalome(l, cx, cy + 3, 9);
      wrapLine(114); wrapLine(120, 1.2);
      for (let i = 0; i < 8; i++) scriptRow(l, R, -6 + (i % 2) * 14, 262, 142 + i * 14.5, 10.5);
      wrapLine(258, 1.2); wrapLine(264);
      // forearm: a square yant grid with a syllable in each cell, between script rows
      for (let i = 0; i < 2; i++) scriptRow(l, R, 0, 262, 292 + i * 14, 10.5);
      l.lineWidth = 1.8;
      for (let i = 0; i <= 4; i++) { l.beginPath(); l.moveTo(80, 322 + i * 24); l.lineTo(176, 322 + i * 24); l.stroke(); l.beginPath(); l.moveTo(80 + i * 24, 322); l.lineTo(80 + i * 24, 418); l.stroke(); }
      l.save(); l.font = FONT(11, 700); l.textAlign = 'center'; l.textBaseline = 'middle';
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) l.fillText(pick(R, ['นะ', 'มะ', 'พะ', 'ทะ', 'อุ', 'อะ', 'จะ', 'ภะ']), 92 + i * 24, 334 + j * 24);
      l.restore();
      for (const sx of [80, 128, 176]) unalome(l, sx, 318, 12);
      for (let i = 0; i < 3; i++) scriptRow(l, R, 0, 262, 440 + i * 14, 10.5);
      wrapLine(496); wrapLine(503, 1.4);
    }
    stampInk(c, lv, 0, 0, 256, 512, R, K);
    c.restore();
    pores(h, ox, oy, 256, 512, R, 0.5);
    r.fillStyle = '#787878'; r.fillRect(ox, oy, 256, 512);
    rect(side ? 'armR' : 'armL', ox, oy, 256, 512, 0.5);
  }

  // =========================================================================
  // MISC (512,512)
  // =========================================================================
  skinBase(c, 512, 512, 128, 128, R); pores(h, 512, 512, 128, 128, R, 0.5); rect('skin', 512, 512, 128, 128, 4);
  { // hand: knuckle creases, veins, nails at the top edge
    const x = 512, y = 640; skinBase(c, x, y, 128, 128, R); pores(h, x, y, 128, 128, R, 0.8);
    for (let i = 0; i < 26; i++) { const yy = y + 8 + R() * 112, xx = x + R() * 100; curve(c, xx, yy, xx + 12, yy + 2, xx + 24, yy, 'rgba(70,30,20,0.3)', 0.8); curve(h, xx, yy, xx + 12, yy + 2, xx + 24, yy, 'rgba(60,60,60,0.7)', 1.2); }
    rect('hand', x, y, 128, 128, 4);
    skinBase(c, x, y + 128, 128, 64, R, '#c2896a'); c.fillStyle = 'rgba(232,200,180,0.75)'; c.fillRect(x, y + 128, 128, 20); c.fillStyle = 'rgba(60,30,20,0.4)'; c.fillRect(x, y + 147, 128, 1.5);
    r.fillStyle = '#404040'; r.fillRect(x, y + 128, 128, 20);
    rect('finger', x, y + 128, 128, 64, 2); // top strip = nail
  }
  { // legs: shin hair
    const x = 640, y = 640; skinBase(c, x, y, 128, 192, R); pores(h, x, y, 128, 192, R, 0.5);
    for (let i = 0; i < 500; i++) { const hx = x + R() * 128, hy = y + R() * 192; line(c, [[hx, hy], [hx + (R() - 0.5) * 3, hy + 3 + R() * 4]], `rgba(30,18,12,${0.12 + R() * 0.2})`, 0.6); }
    rect('leg', x, y, 128, 192, 3);
  }
  { // shorts: dark board-short cloth with a woven check, seams and a side stripe
    const x = 640, y = 512; c.fillStyle = '#262a38'; c.fillRect(x, y, 128, 128);
    for (let i = 0; i < 128; i += 2) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x + i, y, 1, 128); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x, y + i, 128, 1); h.fillStyle = 'rgba(60,60,60,0.5)'; h.fillRect(x + i, y, 1, 128); h.fillRect(x, y + i, 128, 1); }
    for (let i = 0; i < 128; i += 16) { c.fillStyle = 'rgba(120,150,220,0.14)'; c.fillRect(x + i, y, 3, 128); c.fillRect(x, y + i, 128, 3); }
    c.fillStyle = 'rgba(240,240,240,0.5)'; c.fillRect(x + 60, y, 8, 128);
    for (let i = 0; i < 12; i++) { const bx = x + R() * 128, by = y + R() * 128, g = c.createRadialGradient(bx, by, 0, bx, by, 26); g.addColorStop(0, `rgba(${R() < 0.5 ? '0,0,0' : '160,170,200'},0.14)`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(bx - 26, by - 26, 52, 52); }
    r.fillStyle = '#e0e0e0'; r.fillRect(x, y, 128, 128);
    rect('shorts', x, y, 128, 128, 3);
  }
  c.fillStyle = '#fff'; c.fillRect(768, 512, 64, 64); rect('white', 768, 512, 64, 64, 12);
  { // gold: brushed + tiny dents so chain links do not look like plastic
    const x = 832, y = 512; c.fillStyle = '#fff'; c.fillRect(x, y, 64, 64);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '120,70,0' : '255,255,255'},${0.06 + R() * 0.1})`; c.fillRect(x + R() * 64, y + R() * 64, 6 + R() * 14, 0.8); h.fillStyle = `rgba(${R() < 0.5 ? '70,70,70' : '190,190,190'},0.5)`; h.fillRect(x + R() * 64, y + R() * 64, 6 + R() * 12, 1); }
    r.fillStyle = '#707070'; r.fillRect(x, y, 64, 64);
    rect('gold', x, y, 64, 64, 4);
  }
  { // Buddha amulet (Phra Somdej): clay tablet with the seated figure on a three-tier base, under an arch
    const x = 896, y = 512, w = 96, hh = 128;
    c.fillStyle = '#c9a57c'; c.fillRect(x, y, w, hh); h.fillStyle = '#606060'; h.fillRect(x, y, w, hh);
    const both = (fn) => { c.fillStyle = '#e2c49c'; c.strokeStyle = '#e2c49c'; fn(c); h.fillStyle = '#e8e8e8'; h.strokeStyle = '#e8e8e8'; fn(h); };
    both((k) => { k.lineWidth = 4; k.beginPath(); k.moveTo(x + 14, y + 116); k.lineTo(x + 14, y + 44); k.quadraticCurveTo(x + 48, y - 10, x + 82, y + 44); k.lineTo(x + 82, y + 116); k.stroke(); });
    both((k) => { for (let i = 0; i < 3; i++) k.fillRect(x + 22 + i * 5, y + 96 + i * 0 - i * 9 + 9, 52 - i * 10, 7); });
    both((k) => { k.beginPath(); k.ellipse(x + 48, y + 74, 20, 8, 0, 0, 7); k.fill(); k.beginPath(); k.ellipse(x + 48, y + 58, 11, 15, 0, 0, 7); k.fill(); k.beginPath(); k.arc(x + 48, y + 36, 7, 0, 7); k.fill(); k.beginPath(); k.moveTo(x + 45, y + 30); k.lineTo(x + 48, y + 20); k.lineTo(x + 51, y + 30); k.fill(); });
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(70,40,20,${0.05 + R() * 0.12})`; c.fillRect(x + R() * w, y + R() * hh, 1 + R() * 2, 1 + R() * 2); }
    r.fillStyle = '#d0d0d0'; r.fillRect(x, y, w, hh);
    rect('amulet', x, y, w, hh, 2);
  }
  { // flip-flop sole: ribbed rubber
    const x = 768, y = 576; c.fillStyle = '#e8e8e8'; c.fillRect(x, y, 64, 64);
    for (let i = 0; i < 64; i += 4) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x, y + i, 64, 1.5); h.fillStyle = '#404040'; h.fillRect(x, y + i, 64, 1.5); }
    r.fillStyle = '#d0d0d0'; r.fillRect(x, y, 64, 64);
    rect('sole', x, y, 64, 64, 3);
  }
  { // sunglass lens: dark, a little lighter towards the bottom (graduated tint)
    const x = 832, y = 576, g = c.createLinearGradient(0, y, 0, y + 64); g.addColorStop(0, '#5a5448'); g.addColorStop(1, '#b0a488');
    c.fillStyle = g; c.fillRect(x, y, 64, 64); r.fillStyle = '#383838'; r.fillRect(x, y, 64, 64);
    rect('lens', x, y, 64, 64, 3);
  }
  { // seat-worn vinyl for the watch strap / misc dark bits
    const x = 768, y = 640; c.fillStyle = '#d8d8d8'; c.fillRect(x, y, 64, 64);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.15})`; c.fillRect(x + R() * 64, y + R() * 64, 1.5, 1.5); h.fillStyle = `rgba(${R() < 0.5 ? 60 : 200},${R() < 0.5 ? 60 : 200},90,0.5)`; h.fillRect(x + R() * 64, y + R() * 64, 1.5, 1.5); }
    rect('grain', x, y, 64, 64, 3);
  }
  const detail = dataTex(heightToNormal(hv, 2.2, false, rv), { aniso: Math.min(4, maxAniso) });
  return { texture: toTex(cv, { aniso: Math.min(8, maxAniso) }), detail, rects: D };
}

// ---------------------------------------------------------------------------
// Pedestrian tiles. Authored at 256 px, drawn at `S` px per tile, `cols` tiles per row.
// Clothing tiles: the middle of the tile is the FRONT of the garment, the left / right edges
// meet at the back; bottom = hem. Most are near-white so the vertex colour dyes them.
// ---------------------------------------------------------------------------
export const PEOPLE_TILES = ['faceM', 'faceF', 'faceO', 'skin', 'tee', 'print', 'polo', 'check', 'football', 'singlet', 'apron', 'floral', 'denim', 'shorts', 'sarong', 'hair', 'bag', 'white'];

export function paintPeopleTiles(c, ox, oy, S, cols, R, AW, AH, hc = null) {
  const D = {};
  const weave = (a = 0.06, step = 3) => { for (let i = 0; i < 256; i += step) { c.fillStyle = `rgba(0,0,0,${a})`; c.fillRect(0, i, 256, 1); c.fillStyle = `rgba(255,255,255,${a * 1.6})`; c.fillRect(i, 0, 1, 256); } };
  const folds = (n = 9, a = 0.1) => {
    for (let i = 0; i < n; i++) { // long soft creases, mostly hanging from the shoulders and bunching at the waist
      const x0 = R() * 256, y0 = 40 + R() * 150, len = 50 + R() * 90, dx = (R() - 0.5) * 50, g = c.createLinearGradient(x0, 0, x0 + 12, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, `rgba(20,20,40,${a})`); g.addColorStop(0.6, `rgba(255,255,255,${a * 1.3})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.transform(1, 0, dx / len, 1, -dx * y0 / len, 0); c.fillStyle = g; c.fillRect(x0, y0, 12, len); c.restore();
    }
    for (const sx of [64, 192]) { const g = c.createLinearGradient(sx - 26, 0, sx + 26, 0); g.addColorStop(0, 'rgba(0,0,20,0)'); g.addColorStop(0.5, 'rgba(0,0,20,0.2)'); g.addColorStop(1, 'rgba(0,0,20,0)'); c.fillStyle = g; c.fillRect(sx - 26, 0, 52, 256); } // under the arms
    const g = c.createLinearGradient(0, 200, 0, 256); g.addColorStop(0, 'rgba(0,0,20,0)'); g.addColorStop(1, 'rgba(0,0,20,0.16)'); c.fillStyle = g; c.fillRect(0, 200, 256, 56);
  };
  const collar = (col = 'rgba(0,0,0,0.16)') => { c.fillStyle = col; c.fillRect(0, 0, 256, 9); c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(0, 9, 256, 1.5); c.fillRect(0, 247, 256, 1.5); };
  const buttons = () => { c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(124, 0, 8, 256); for (let y = 24; y < 250; y += 38) { c.fillStyle = 'rgba(250,250,250,0.95)'; c.beginPath(); c.arc(128, y, 3.2, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 0.8; c.stroke(); } };
  const lapels = (col) => { c.fillStyle = col; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(128, 6); c.lineTo(128 + s * 34, 0); c.lineTo(128 + s * 30, 26); c.closePath(); c.fill(); } c.fillRect(0, 0, 256, 6); };
  const face = (kind) => {
    c.fillStyle = '#f6f0ea'; c.fillRect(0, 0, 256, 256);
    const X = (deg) => 128 + (deg / 360) * 256, Y = (dy) => 128 * (1 - dy);
    const blot = (x, y, rx, ry, col) => { c.save(); c.translate(x, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore(); };
    // hair shadow under the hair cap: crown, back and sides
    c.fillStyle = '#39302e'; c.fillRect(0, 0, 256, Y(0.72));
    c.fillRect(0, 0, X(-96), Y(-0.3)); c.fillRect(X(96), 0, 256 - X(96), Y(-0.3));
    const hg = c.createLinearGradient(0, Y(0.72), 0, Y(0.6)); hg.addColorStop(0, '#39302e'); hg.addColorStop(1, 'rgba(57,48,46,0)'); c.fillStyle = hg; c.fillRect(X(-96), Y(0.72), X(96) - X(-96), Y(0.6) - Y(0.72));
    for (const s of [-1, 1]) {
      blot(X(s * 40), Y(-0.14), 18, 13, kind === 'F' ? 'rgba(230,110,110,0.3)' : 'rgba(200,110,90,0.2)');
      blot(X(s * 22), Y(0.1), 15, 10, 'rgba(70,36,28,0.5)');
      c.fillStyle = '#fbf8f4'; c.beginPath(); c.ellipse(X(s * 22), Y(0.085), 7, 3.2, 0, 0, 7); c.fill();
      c.fillStyle = '#1a100c'; c.beginPath(); c.arc(X(s * 22), Y(0.085), 3.1, 0, 7); c.fill();
      c.strokeStyle = 'rgba(30,16,12,0.9)'; c.lineWidth = kind === 'F' ? 1.8 : 1.2; c.beginPath(); c.moveTo(X(s * 22) - 7, Y(0.085)); c.quadraticCurveTo(X(s * 22), Y(0.085) - 4.5, X(s * 22) + 7, Y(0.085) - 0.5); c.stroke();
      c.strokeStyle = kind === 'O' ? 'rgba(120,116,112,0.95)' : 'rgba(26,18,14,0.9)'; c.lineWidth = kind === 'F' ? 2.2 : 3.6; c.beginPath(); c.moveTo(X(s * 10), Y(0.2)); c.quadraticCurveTo(X(s * 22), Y(0.25), X(s * 34), Y(0.19)); c.stroke();
      blot(X(s * 9), Y(-0.16), 4, 9, 'rgba(90,50,40,0.3)');
      if (kind === 'O') { c.strokeStyle = 'rgba(90,50,40,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(s * 9), Y(-0.22)); c.quadraticCurveTo(X(s * 18), Y(-0.32), X(s * 19), Y(-0.5)); c.stroke(); c.beginPath(); c.ellipse(X(s * 22), Y(0.02), 7, 3, 0, 0, 3.14); c.stroke(); }
    }
    blot(X(0), Y(-0.23), 8, 3.5, 'rgba(70,36,28,0.5)');   // under the nose
    c.fillStyle = 'rgba(60,30,24,0.6)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(X(s * 5), Y(-0.215), 2, 1.3, 0, 0, 7); c.fill(); }
    c.fillStyle = kind === 'F' ? 'rgba(196,60,70,0.85)' : 'rgba(150,84,74,0.75)'; c.beginPath(); c.ellipse(X(0), Y(-0.455), kind === 'F' ? 9 : 10.5, kind === 'F' ? 3.6 : 3, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(60,24,20,0.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(-14), Y(-0.45)); c.quadraticCurveTo(X(0), Y(-0.435), X(14), Y(-0.45)); c.stroke();
    blot(X(0), Y(-0.57), 12, 4, 'rgba(90,50,40,0.28)');
    if (kind === 'O') {
      c.strokeStyle = 'rgba(90,50,40,0.35)'; c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(X(-26), Y(0.38 + i * 0.09)); c.quadraticCurveTo(X(0), Y(0.4 + i * 0.09), X(26), Y(0.38 + i * 0.09)); c.stroke(); }
      for (let i = 0; i < 120; i++) { const t = R() * 2 - 1, mx = X(t * 17), my = Y(-0.31 - Math.abs(t) ** 2 * 0.08 - R() * 0.06); c.strokeStyle = `rgba(${R() < 0.5 ? '150,146,142' : '50,44,40'},0.9)`; c.lineWidth = 1; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + t * 2, my + 4); c.stroke(); }
    }
    if (kind === 'M') for (let i = 0; i < 900; i++) { const x = X((R() * 2 - 1) * 70), dy = -0.28 - R() * 0.7; if (Math.abs(x - 128) < 12 && Math.abs(dy + 0.455) < 0.05) continue; c.fillStyle = 'rgba(40,30,30,0.16)'; c.fillRect(x, Y(dy), 1.2, 1.2); }
    const ug = c.createLinearGradient(0, Y(-0.7), 0, 256); ug.addColorStop(0, 'rgba(70,36,28,0)'); ug.addColorStop(1, 'rgba(70,36,28,0.5)'); c.fillStyle = ug; c.fillRect(0, Y(-0.7), 256, 256 - Y(-0.7));
  };
  const paint = {
    faceM: () => face('M'), faceF: () => face('F'), faceO: () => face('O'),
    skin: () => {
      c.fillStyle = '#f6f0ea'; c.fillRect(0, 0, 256, 256);
      const g = c.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(90,40,30,0.24)'); g.addColorStop(0.5, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(90,40,30,0.24)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${R() < 0.6 ? '110,60,40' : '255,240,225'},${0.04 + R() * 0.08})`; c.fillRect(R() * 256, R() * 256, 1 + R() * 3, 1 + R() * 3); }
      for (let i = 0; i < 12; i++) { const bx = R() * 256, by = R() * 256, g2 = c.createRadialGradient(bx, by, 0, bx, by, 40); g2.addColorStop(0, `rgba(170,80,60,${0.04 + R() * 0.05})`); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g2; c.fillRect(bx - 40, by - 40, 80, 80); }
    },
    tee: () => { c.fillStyle = '#f2f2f0'; c.fillRect(0, 0, 256, 256); weave(0.05); folds(); collar(); },
    print: () => {
      c.fillStyle = '#f2f2f0'; c.fillRect(0, 0, 256, 256); weave(0.05); folds(8); collar();
      c.save(); c.translate(128, 104); c.fillStyle = '#d02a30'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.fillStyle = '#f4d040'; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill();
      c.fillStyle = '#1c2a6a'; c.font = FONT(17, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('สยาม', 0, 0); c.font = FONT(13, 700); c.fillText('BANGKOK', 0, 44); c.restore();
    },
    polo: () => {
      c.fillStyle = '#f2f2f0'; c.fillRect(0, 0, 256, 256);
      for (let y = 20; y < 256; y += 26) { c.fillStyle = 'rgba(10,20,60,0.5)'; c.fillRect(0, y, 256, 8); c.fillStyle = 'rgba(200,30,40,0.5)'; c.fillRect(0, y + 10, 256, 2.5); }
      weave(0.05, 2); folds(7); c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(123, 0, 10, 60); lapels('rgba(20,30,70,0.75)');
      for (const y of [22, 44]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(128, y, 2.6, 0, 7); c.fill(); }
    },
    check: () => {
      c.fillStyle = '#f0ece4'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 32) { c.fillStyle = 'rgba(30,60,150,0.4)'; c.fillRect(i, 0, 13, 256); c.fillRect(0, i, 256, 13); c.fillStyle = 'rgba(190,30,40,0.45)'; c.fillRect(i + 20, 0, 3, 256); c.fillRect(0, i + 20, 256, 3); }
      weave(0.05, 2); folds(8); buttons(); lapels('rgba(40,60,130,0.6)');
    },
    football: () => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4f4f4' : '#c81e2c'; c.fillRect(i * 32, 0, 32, 256); }
      weave(0.04, 2); folds(6, 0.08); collar('rgba(20,20,60,0.85)');
      c.fillStyle = '#16205a'; c.fillRect(64, 92, 128, 30); c.fillStyle = '#fff'; c.font = FONT(19, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('เยาวราช FC', 128, 108);
      c.fillStyle = '#f4d040'; c.beginPath(); c.moveTo(160, 50); c.lineTo(176, 50); c.lineTo(176, 64); c.lineTo(168, 72); c.lineTo(160, 64); c.closePath(); c.fill();
    },
    singlet: () => {
      c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 4) { c.fillStyle = 'rgba(0,0,0,0.09)'; c.fillRect(x, 0, 1.2, 256); }
      folds(8);
      c.fillStyle = '#b98058'; // skin shows at the scooped neck and the deep armholes
      c.beginPath(); c.moveTo(96, 0); c.quadraticCurveTo(128, 78, 160, 0); c.fill();
      for (const sx of [64, 192]) { c.beginPath(); c.moveTo(sx - 30, 0); c.quadraticCurveTo(sx, 110, sx + 30, 0); c.fill(); }
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0, 50, 18, 0); c.fill(); c.beginPath(); c.moveTo(256, 0); c.quadraticCurveTo(256, 50, 238, 0); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(96, 0); c.quadraticCurveTo(128, 78, 160, 0); c.stroke();
      for (const sx of [64, 192]) { c.beginPath(); c.moveTo(sx - 30, 0); c.quadraticCurveTo(sx, 110, sx + 30, 0); c.stroke(); }
    },
    apron: () => {
      c.fillStyle = '#f0f0ec'; c.fillRect(0, 0, 256, 256); weave(0.05); folds(6); collar();
      c.fillStyle = '#8a1c22'; c.beginPath(); c.moveTo(100, 34); c.lineTo(156, 34); c.lineTo(190, 96); c.lineTo(190, 256); c.lineTo(66, 256); c.lineTo(66, 96); c.closePath(); c.fill();
      c.strokeStyle = '#8a1c22'; c.lineWidth = 6; c.beginPath(); c.moveTo(102, 36); c.lineTo(112, 0); c.moveTo(154, 36); c.lineTo(144, 0); c.stroke(); c.fillRect(0, 118, 256, 7);
      for (let i = 66; i < 190; i += 3) { c.fillStyle = 'rgba(0,0,0,0.1)'; c.fillRect(i, 34, 1, 222); }
      c.strokeStyle = 'rgba(255,220,200,0.5)'; c.lineWidth = 1.5; c.strokeRect(98, 150, 60, 46);
      for (let i = 0; i < 16; i++) { const bx = 70 + R() * 116, by = 60 + R() * 190, g = c.createRadialGradient(bx, by, 0, bx, by, 14); g.addColorStop(0, 'rgba(40,20,10,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(bx - 14, by - 14, 28, 28); }
    },
    floral: () => {
      c.fillStyle = '#f4ead0'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 46; i++) {
        const fx = R() * 256, fy = R() * 256, fr = 8 + R() * 9, col = pick(R, ['#d0303a', '#e87a20', '#1c8a7a', '#2a5ab0']);
        for (const dx of [-256, 0, 256]) { c.save(); c.translate(fx + dx, fy); c.rotate(R() * 6.28); c.fillStyle = col; for (let p = 0; p < 5; p++) { c.rotate(1.2566); c.beginPath(); c.ellipse(fr * 0.6, 0, fr * 0.6, fr * 0.3, 0, 0, 7); c.fill(); } c.fillStyle = '#f4d040'; c.beginPath(); c.arc(0, 0, fr * 0.22, 0, 7); c.fill(); c.restore(); }
        c.fillStyle = '#2a7a40'; c.beginPath(); c.ellipse(R() * 256, R() * 256, 9, 3.4, R() * 3, 0, 7); c.fill();
      }
      weave(0.04, 2); folds(8); buttons(); lapels('rgba(244,234,208,1)'); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(128, 6); c.lineTo(128 + s * 30, 26); c.lineTo(128 + s * 34, 0); c.stroke(); }
    },
    denim: () => {
      c.fillStyle = '#e8e8ec'; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(0,0,0,0.1)'; c.lineWidth = 1; for (let i = -256; i < 256; i += 3) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 256, 256); c.stroke(); }
      for (let i = 0; i < 26; i++) { const bx = R() * 256, by = R() * 256, br = 16 + R() * 40, g = c.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, `rgba(${R() < 0.5 ? '255,255,255' : '0,0,30'},${0.08 + R() * 0.1})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(bx - br, by - br, br * 2, br * 2); }
      for (const sx of [2, 126, 250]) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(sx, 0, 2, 256); c.fillStyle = 'rgba(240,200,120,0.55)'; for (let y = 0; y < 256; y += 5) c.fillRect(sx + 4, y, 1.2, 3); }
      for (let i = 0; i < 9; i++) { const y = 60 + R() * 180; c.strokeStyle = 'rgba(0,0,30,0.16)'; c.lineWidth = 3; c.beginPath(); c.moveTo(R() * 80, y); c.quadraticCurveTo(128, y + 14, 256 - R() * 80, y - 4); c.stroke(); }
    },
    shorts: () => {
      c.fillStyle = '#ecece8'; c.fillRect(0, 0, 256, 256); weave(0.07, 2);
      for (const y of [6, 244]) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, y, 256, 1.5); c.fillStyle = 'rgba(255,255,255,0.4)'; for (let x = 0; x < 256; x += 6) c.fillRect(x, y + 4, 3.5, 1.2); }
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.strokeRect(150, 90, 70, 86); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(150, 90, 70, 16); c.fillRect(126, 0, 2.5, 256);
      for (let i = 0; i < 8; i++) { const y = 30 + R() * 200; c.strokeStyle = 'rgba(0,0,30,0.12)'; c.lineWidth = 3; c.beginPath(); c.moveTo(R() * 60, y); c.quadraticCurveTo(128, y + 16, 256 - R() * 60, y); c.stroke(); }
    },
    sarong: () => {
      c.fillStyle = '#f0ece8'; c.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 16) { c.fillStyle = 'rgba(40,10,60,0.22)'; c.fillRect(x, 0, 5, 190); c.fillStyle = 'rgba(240,200,80,0.5)'; c.fillRect(x + 8, 0, 1.5, 190); }
      c.fillStyle = 'rgba(40,10,60,0.6)'; c.fillRect(0, 190, 256, 66);
      for (let x = 0; x < 256; x += 22) { c.fillStyle = 'rgba(244,208,64,0.95)'; c.save(); c.translate(x + 11, 224); c.rotate(0.785); c.fillRect(-7, -7, 14, 14); c.restore(); c.fillStyle = 'rgba(200,40,60,0.9)'; c.save(); c.translate(x + 11, 224); c.rotate(0.785); c.fillRect(-3, -3, 6, 6); c.restore(); }
      for (const y of [194, 250]) { c.fillStyle = 'rgba(244,208,64,0.9)'; c.fillRect(0, y, 256, 2.5); }
      weave(0.05, 2);
      for (let i = 0; i < 7; i++) { const x0 = R() * 256, g = c.createLinearGradient(x0, 0, x0 + 16, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,30,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x0, 0, 16, 256); }
    },
    hair: () => {
      c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 520; i++) { const x = R() * 256, v = R(); c.strokeStyle = v < 0.5 ? `rgba(0,0,0,${0.2 + R() * 0.4})` : `rgba(255,255,255,${0.2 + R() * 0.5})`; c.lineWidth = 0.8 + R() * 1.6; c.beginPath(); c.moveTo(x, -4); c.bezierCurveTo(x + (R() - 0.5) * 30, 80, x + (R() - 0.5) * 30, 170, x + (R() - 0.5) * 40, 260); c.stroke(); }
      const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    },
    bag: () => { // the striped plastic carrier bag every Thai market hands out
      c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 32) { c.fillStyle = 'rgba(230,60,70,0.75)'; c.fillRect(x, 0, 12, 256); c.fillStyle = 'rgba(40,110,200,0.6)'; c.fillRect(x + 16, 0, 5, 256); }
      for (let i = 0; i < 14; i++) { const y = R() * 256; c.strokeStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,40'},0.3)`; c.lineWidth = 2 + R() * 3; c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(128, y + (R() - 0.5) * 60, 256, y + (R() - 0.5) * 30); c.stroke(); }
    },
    white: () => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); },
  };
  PEOPLE_TILES.forEach((key, i) => {
    const tx = ox + (i % cols) * S, ty = oy + Math.floor(i / cols) * S;
    c.save(); c.translate(tx, ty); c.beginPath(); c.rect(0, 0, S, S); c.clip(); c.scale(S / 256, S / 256);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    paint[key]();
    c.restore();
    if (hc && key !== 'white' && !key.startsWith('face')) { hc.save(); hc.globalAlpha = 0.35; hc.drawImage(c.canvas, tx, ty, S, S, tx, ty, S, S); hc.restore(); }
    D[key] = uvRect(AW, AH, tx, ty, S, S, key === 'white' ? S * 0.3 : Math.max(1, S / 128));
  });
  return D;
}

export function buildPeopleAtlas(maxAniso) {
  const W = 1024, H = 1280, [cv, c] = mk(W, H);
  const rects = paintPeopleTiles(c, 0, 0, 256, 4, rng(777), W, H);
  return { texture: toTex(cv, { aniso: Math.min(4, maxAniso) }), rects };
}
