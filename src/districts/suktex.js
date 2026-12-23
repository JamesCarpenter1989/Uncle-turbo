// districts/suktex.js — STAGE 6: the one atlas that is Sukhumvit's own (2048 x 2048, painted when the track is first chosen).
// Everything else on Sukhumvit reuses the shared atlases (facades, shop interiors, the tower windows, the people, the vehicles).
//   signs      projecting neon signs for the bars, pubs, massage shops and hostels (original names: no real brands anywhere)
//   boards     LED billboards, the mall's name and its big screen, the convenience store's fascia and window,
//              the Skytrain station boards (NANA / ASOK), the arch of the neon soi, small street plates
import { mk, toTex, uvRect, fit, neonText, neonRect, drawVSign, drawHSign, FONT } from '../textures.js';

const PINK = '#ff2e9a', CYAN = '#2ff3ff', GOLD = '#ffcf3a', RED = '#ff3a3a', GREEN = '#3dff8a', WHITE = '#ffffff', VIOLET = '#b06aff', ORANGE = '#ff8a2a';
const VSIGNS = [
  { t: 'BAR', sub: 'บาร์', bg: '#14060c', fg: PINK, edge: PINK, glow: 0xff2e9a },
  { t: 'นวด', sub: 'MASSAGE', bg: '#04180e', fg: GREEN, edge: GREEN, glow: 0x3dff8a },
  { t: 'HOTEL', bg: '#080a20', fg: CYAN, edge: CYAN, glow: 0x2ff3ff },
  { t: 'PUB', sub: 'LIVE', bg: '#1a0a04', fg: GOLD, edge: ORANGE, glow: 0xffcf3a },
  { t: 'สปา', sub: 'SPA', bg: '#120620', fg: VIOLET, edge: PINK, glow: 0xb06aff },
  { t: 'TAILOR', bg: '#f3f3f3', fg: '#1a2a7a', edge: WHITE, glow: 0xffffff, solid: 1 },
  { t: 'ROOFTOP', bg: '#04142c', fg: '#5ad1ff', edge: CYAN, glow: 0x2ff3ff },
  { t: 'อาหาร', sub: 'FOOD', bg: '#9c0b13', fg: WHITE, edge: GOLD, glow: 0xff3a3a },
  { t: 'DISCO', bg: '#0a0620', fg: PINK, edge: VIOLET, glow: 0xff2e9a },
];
const HSIGNS = [
  { a: 'LUCKY CAT', b: 'BAR · บาร์', bg: '#14060c', fg: PINK, fg2: CYAN, edge: PINK, glow: 0xff2e9a },
  { a: 'PINK ELEPHANT', b: 'LIVE MUSIC', bg: '#12051a', fg: PINK, fg2: WHITE, edge: VIOLET, glow: 0xff2e9a },
  { a: 'BLUE GECKO', b: 'COCKTAILS', bg: '#04142c', fg: CYAN, fg2: GOLD, edge: CYAN, glow: 0x2ff3ff },
  { a: 'นวดแผนไทย', b: 'THAI MASSAGE', bg: '#03180c', fg: GREEN, fg2: WHITE, edge: GREEN, glow: 0x3dff8a },
  { a: 'NEON TIGER', b: 'SPORTS PUB', bg: '#1a0a04', fg: ORANGE, fg2: GOLD, edge: ORANGE, glow: 0xff8a2a },
  { a: 'ผัดไทย', b: 'PAD THAI 24H', bg: '#9c0b13', fg: WHITE, fg2: GOLD, edge: GOLD, glow: 0xff3a3a },
  { a: 'MANGO SKY', b: 'ROOFTOP BAR', bg: '#0a0620', fg: GOLD, fg2: PINK, edge: GOLD, glow: 0xffcf3a },
  { a: 'HOSTEL', b: 'ที่พัก · ROOMS', bg: '#f3f3f3', fg: '#1a2a7a', fg2: '#d0101c', edge: WHITE, glow: 0xffffff, solid: 1 },
];

export function buildSukAtlas(maxAniso = 4) {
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
  const rect = (key, x, y, w, h) => { D[key] = uvRect(S, S, x, y, w, h); };
  const grad = (x, y, w, h, a, b, vert = true) => { const g = vert ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, y, w, h); };
  const txt = (s, x, y, maxW, px, col, w = 900) => { fit(c, s, maxW, px, w); c.fillStyle = col; c.fillText(s, x, y); };

  // ---- LED billboards (512 x 256 -> 12 x 6 m): four made-up adverts. LED panels: a faint pixel grid over each. ----
  const led = (x, y, w, h) => { c.save(); c.globalAlpha = 0.16; c.fillStyle = '#000'; for (let i = 0; i < w; i += 4) c.fillRect(x + i, y, 1, h); for (let j = 0; j < h; j += 4) c.fillRect(x, y + j, w, 1); c.restore(); };
  const BY = 1312;
  { const x = 0; grad(x, BY, 512, 256, '#ffb400', '#ff5a1e');
    c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(x + 392, BY + 128, 84, 0, 6.283); c.fill();
    c.fillStyle = '#ff8a00'; c.beginPath(); c.arc(x + 392, BY + 128, 66, 0, 6.283); c.fill();
    c.fillStyle = '#2a8a2a'; c.beginPath(); c.ellipse(x + 430, BY + 52, 30, 12, -0.6, 0, 6.283); c.fill();
    txt('MANGO FIZZ', x + 162, BY + 96, 290, 70, '#3a1400'); txt('ซ่า! สดชื่น', x + 162, BY + 178, 260, 52, '#fff6c8'); led(x, BY, 512, 256); rect('ad0', x, BY, 512, 256); }
  { const x = 512; grad(x, BY, 512, 256, '#2a0c5a', '#0a0620');
    for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(255,${180 + i * 12},255,${0.08 + i * 0.03})`; c.fillRect(x + 344 + i * 26, BY + 30 + i * 8, 20, 226 - i * 8); }
    txt('ORCHID', x + 172, BY + 74, 300, 78, '#f0d8ff'); txt('RESIDENCE', x + 172, BY + 138, 300, 48, '#d09aff'); txt('คอนโดใหม่ · สุขุมวิท', x + 172, BY + 202, 310, 36, '#fff'); led(x, BY, 512, 256); rect('ad1', x, BY, 512, 256); }
  { const x = 1024; grad(x, BY, 512, 256, '#00c8e8', '#ff2e9a', false);
    c.save(); c.translate(x + 256, BY + 128); c.rotate(-0.06);
    c.fillStyle = '#07051a'; c.fillRect(-236, -70, 472, 104);
    c.font = FONT(86); c.fillStyle = '#ffe14a'; c.fillText('TURBO ENERGY', 0, -16, 450);
    c.restore();
    txt('ลุงเทอร์โบ · พลังเสือ', x + 256, BY + 208, 440, 44, '#fff'); led(x, BY, 512, 256); rect('ad2', x, BY, 512, 256); }
  { const x = 1536; grad(x, BY, 512, 256, '#b00d16', '#5a060c');
    c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(x + 12, BY + 12, 488, 232);
    txt('ก๋วยเตี๋ยวลุงสมชัย', x + 256, BY + 92, 440, 74, '#ffe27a'); txt('SOMCHAI NOODLES · เปิด 24 ชม.', x + 256, BY + 178, 440, 40, '#fff'); led(x, BY, 512, 256); rect('ad3', x, BY, 512, 256); }

  // ---- the mall on the Asok corner: "JETWAY" (an airport-themed mall, made up), and its big screen: a departures board ----
  const MY = 1572;
  { const x = 0; grad(x, MY, 1024, 256, '#0a1440', '#050a22');
    c.save(); c.shadowColor = '#5ad1ff'; c.shadowBlur = 26; c.fillStyle = '#eaf8ff'; c.font = 'italic ' + FONT(170); c.fillText('JETWAY', x + 420, MY + 112, 700); c.restore();
    c.strokeStyle = '#ffcf3a'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 800, MY + 150); c.lineTo(x + 900, MY + 90); c.lineTo(x + 880, MY + 60); c.moveTo(x + 900, MY + 90); c.lineTo(x + 940, MY + 86); c.stroke(); // a climbing chevron (not a logo of anything)
    txt('DEPARTURES MALL · ศูนย์การค้า เจ็ทเวย์', x + 512, MY + 212, 900, 46, '#8fd4ff', 700); rect('mall', x, MY, 1024, 256); }
  { const x = 1024; c.fillStyle = '#f4f8ff'; c.fillRect(x, MY, 512, 256); // the convenience store's window: bright shelves
    for (let r = 0; r < 4; r++) {
      c.fillStyle = '#d8dce6'; c.fillRect(x, MY + 30 + r * 58, 512, 6);
      for (let i = 0; i < 30; i++) { c.fillStyle = ['#e8402a', '#2a7ae8', '#ffd02a', '#2ab86a', '#ff8ac0', '#ffffff', '#8a5ae0'][(i * 7 + r * 3) % 7]; const w = 10 + ((i * 13 + r * 5) % 9); c.fillRect(x + 4 + i * 17, MY + 30 + r * 58 - 30 - ((i + r) % 3) * 4, w, 30 + ((i + r) % 3) * 4); }
    }
    c.fillStyle = 'rgba(20,40,80,0.35)'; for (const mx of [0, 170, 340, 506]) c.fillRect(x + mx, MY, 6, 256);
    rect('convWin', x, MY, 512, 256); }
  { const x = 1536; c.fillStyle = '#04060e'; c.fillRect(x, MY, 512, 256); // departures board
    txt('DEPARTURES · ขาออก', x + 256, MY + 28, 480, 34, '#ffcf3a');
    const rows = [['TOKYO', 'ชั้น 1', 'BOARDING'], ['LONDON', 'ชั้น 2', 'ON TIME'], ['ISTANBUL', 'ชั้น 3', 'ON TIME'], ['SAN FRANCISCO', 'ชั้น 4', 'FOOD'], ['HOLLYWOOD', 'ชั้น 5', 'CINEMA']];
    c.textAlign = 'left';
    rows.forEach((r, i) => { const y = MY + 78 + i * 38; c.font = FONT(26, 700); c.fillStyle = '#eaf8ff'; c.fillText(r[0], x + 20, y, 230); c.fillStyle = '#8fd4ff'; c.fillText(r[1], x + 270, y, 90); c.fillStyle = i ? '#3dff8a' : '#ff8a2a'; c.fillText(r[2], x + 370, y, 130); });
    c.textAlign = 'center'; led(x, MY, 512, 256); rect('screen', x, MY, 512, 256); }

  // ---- Skytrain station boards, the convenience store's fascia ----
  const SY = 1832, SH = 110;
  const station = (key, x, en, th) => {
    c.fillStyle = '#0a1a4a'; c.fillRect(x, SY, 768, SH); c.fillStyle = '#3dff8a'; c.fillRect(x, SY + SH - 12, 768, 12); c.fillStyle = '#eaf8ff'; c.fillRect(x, SY, 768, 5);
    c.fillStyle = '#eaf8ff'; c.beginPath(); c.arc(x + 62, SY + 50, 34, 0, 6.283); c.fill(); c.fillStyle = '#0a1a4a'; c.fillRect(x + 36, SY + 44, 52, 12); // a plain "station" roundel
    txt(en + ' · ' + th, x + 420, SY + 50, 600, 70, '#ffffff'); rect(key, x, SY, 768, SH);
  };
  station('nana', 0, 'NANA', 'นานา'); station('asok', 768, 'ASOK', 'อโศก');
  { const x = 1536; c.fillStyle = '#0c8a8a'; c.fillRect(x, SY, 512, SH); c.fillStyle = '#ffd02a'; c.fillRect(x, SY + 76, 512, 14); c.fillStyle = '#ffffff'; c.fillRect(x, SY + 92, 512, 6);
    txt('ZIP MART', x + 200, SY + 40, 330, 64, '#ffffff'); c.fillStyle = '#ffd02a'; c.beginPath(); c.arc(x + 440, SY + 40, 34, 0, 6.283); c.fill(); txt('24', x + 440, SY + 42, 50, 40, '#0c8a8a'); rect('conv', x, SY, 512, SH); }

  // ---- the arch of the neon soi, small plates ----
  const FY = 1946, FH = 100;
  { const x = 0; c.fillStyle = '#12051a'; c.fillRect(x, FY, 800, FH); neonRect(c, x + 8, FY + 8, 784, FH - 16, CYAN, 5, 12);
    fit(c, 'SOI RODEO · ซอยโรดิโอ', 730, 66); neonText(c, 'SOI RODEO · ซอยโรดิโอ', x + 400, FY + FH / 2 + 3, PINK, 16, 0.45); rect('arch', x, FY, 800, FH); }
  { const x = 804; c.fillStyle = '#ff6a10'; c.fillRect(x, FY, 300, FH); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(x + 6, FY + 6, 288, FH - 12);
    txt('วินมอเตอร์ไซค์', x + 150, FY + 36, 270, 44, '#ffffff'); txt('MOTO TAXI', x + 150, FY + 76, 250, 30, '#2a1400'); rect('win', x, FY, 300, FH); }
  { const x = 1108; c.fillStyle = '#0a1a4a'; c.fillRect(x, FY, 300, FH); txt('รถไฟฟ้า ↑', x + 150, FY + 34, 270, 44, '#ffffff'); txt('SKYTRAIN', x + 150, FY + 76, 250, 32, '#3dff8a'); rect('sky', x, FY, 300, FH); }
  const plate = (key, x, a, b) => { c.fillStyle = '#1846b0'; c.fillRect(x, FY, 200, FH); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(x + 5, FY + 5, 190, FH - 10); txt(a, x + 100, FY + 36, 176, 44, '#fff'); txt(b, x + 100, FY + 76, 176, 30, '#fff'); rect(key, x, FY, 200, FH); };
  plate('soi11', 1412, 'ซอย 11', 'SOI 11'); plate('soi19', 1616, 'ซอย 19', 'SOI 19');
  c.fillStyle = '#fff'; c.fillRect(1820, FY, 228, FH); D.white = uvRect(S, S, 1830, FY + 10, 200, FH - 20);
  { // (the big junction's own plate, in the spare corner above the vertical signs' column)
    const x = 1840, y = 0; c.fillStyle = '#1846b0'; c.fillRect(x, y, 208, 110); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(x + 5, y + 5, 198, 100); txt('แยกอโศก', x + 104, y + 38, 184, 46, '#fff'); txt('ASOK', x + 104, y + 82, 184, 34, '#fff'); rect('asokPlate', x, y, 208, 110); }
  return { texture: toTex(cv, { aniso: Math.min(4, maxAniso) }), signs, decals: D };
}
