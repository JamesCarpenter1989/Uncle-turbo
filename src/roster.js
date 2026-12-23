// roster.js — STAGE 5: who races. Plain data (no three.js, no DOM): the vehicle atlas paints their banners from it,
// rivals.js builds and drives them, hud.js names them.
//
// Each rival: a livery, a driver, and a PERSONALITY (the numbers rivals.js drives by):
//   top       m/s it holds on a clear road (x the difficulty)        accel    m/s²
//   gap       s of headway it keeps behind whatever is in front      brake    m/s² it is willing to brake at
//   lc        metres of clear road a lane must be better by before it moves over (low = weaves)
//   line      how hard it hugs the inside of the bends (0..1)        latV     m/s sideways
//   ram       0..1: leans on whoever is alongside                    soi      chance it takes the Soi Texas shortcut
//   err       mistakes per minute (brakes late, loses it)            show     two-wheel show-offs per minute
//   pill      how readily it swallows a pill (per second, with a clear road ahead)   wild = it does not wait for a clear road
export const RIVALS = [
  {
    id: 'seng', name: 'Hia Seng', th: 'เฮียเส็ง', nick: 'GOLDEN DRAGON', nickTh: 'มังกรทอง', tag: 'old-school · clean lines', tagTh: 'เก๋าเยาวราช',
    css: '#ffcf3a', body: 0xd8a012, roof: 0xb01420, seat: 0xb81822, led: 0xffd24a, under: 0xff5a20, trim: 0xffd24a,
    banner: ['#1c0606', '#ffd24a'], art: ['#7a0c12', '#c8161e', '#ffd24a', '#ffe9a0'],
    driver: { seed: 11, female: false, build: 1.16, top: 'polo', shirt: 0xb81822, legs: 'long', pants: 0x20222c, hat: 'none', hair: 0x9a9a9e, style: 'side', skin: 0xc89468, old: true },
    p: { top: 14.2, accel: 5.2, brake: 7.5, gap: 0.62, lc: 9, line: 0.9, latV: 3.6, ram: 0.05, soi: 0.12, err: 0.25, show: 0.5, pill: 0.3, wild: false },
    say: { pass: [['ช้าไปนะ สมชัย!', 'Too slow, Somchai!'], ['เยาวราชถิ่นเฮีย!', 'Yaowarat is MY street!']], passed: [['เดี๋ยวเจอกัน!', "I'll catch you!"], ['โอ๊ย เข่าเฮีย…', 'Ai-ya, my knees…']] },
  },
  {
    id: 'mint', name: 'Nong Mint', th: 'น้องมิ้นท์', nick: 'MINT EXPRESS', nickTh: 'มิ้นท์ด่วนจี๋', tag: 'delivery rider · weaves', tagTh: 'ไรเดอร์สายซิ่ง',
    css: '#5dffc8', body: 0x35d8a8, roof: 0x16a07c, seat: 0xf0f0e8, led: 0xa8ffe4, under: 0x30ffb0, trim: 0xffffff,
    banner: ['#04140f', '#5dffc8'], art: ['#0c7a5c', '#35d8a8', '#ffffff', '#c8fff0'],
    driver: { seed: 23, female: true, build: 0.9, top: 'tee', shirt: 0x22b888, legs: 'long', pants: 0x1c1c22, hat: 'cap', hatColor: 0x1a9c78, hair: 0x16110f, style: 'bun', skin: 0xd8a880 },
    p: { top: 14.0, accel: 6.0, brake: 8.5, gap: 0.42, lc: 2.5, line: 0.35, latV: 4.6, ram: 0.1, soi: 0.4, err: 0.5, show: 1.6, pill: 0.45, wild: false },
    say: { pass: [['ส่งด่วนค่ะ!', 'Express delivery!'], ['ขอทางหน่อยค่า~', 'Coming throoough~']], passed: [['ลุงโกงป่าวเนี่ย!', 'Uncle, are you cheating?!'], ['รอก่อนสิลุง!', 'Wait up, uncle!']] },
  },
  {
    id: 'daeng', name: 'Lung Daeng', th: 'ลุงแดง', nick: 'RED THUNDER', nickTh: 'สายฟ้าแดง', tag: 'rammer · no brakes for friends', tagTh: 'สายชน',
    css: '#ff4638', body: 0xc80c14, roof: 0x6a060c, seat: 0x18181c, led: 0xff5030, under: 0xff2010, trim: 0xff8a00,
    banner: ['#180404', '#ff5a3a'], art: ['#3a0406', '#8a0a10', '#ff8a00', '#ffd0a0'],
    driver: { seed: 37, female: false, build: 1.3, top: 'football', shirt: 0xc81818, legs: 'shorts', pants: 0x1c1c22, hat: 'bald', hair: 0x16110f, skin: 0xb07c54 },
    p: { top: 14.3, accel: 5.6, brake: 7.0, gap: 0.4, lc: 6, line: 0.5, latV: 4.0, ram: 1, soi: 0.15, err: 0.7, show: 0.6, pill: 0.4, wild: false },
    say: { pass: [['หลบไป!', 'Outta my way!'], ['ถนนนี้ของลุง!', 'This road is mine!']], passed: [['กลับมานี่!', 'Get back here!'], ['เดี๋ยวเถอะ!', 'Just you wait!']] },
  },
  {
    id: 'noi', name: 'Jae Noi', th: 'เจ๊น้อย', nick: 'ROSE ROCKET', nickTh: 'จรวดกุหลาบ', tag: 'careful · knows the shortcut', tagTh: 'เจ้าแม่ทางลัด',
    css: '#ff8ac6', body: 0xff6aa8, roof: 0xd83a84, seat: 0xfff0f6, led: 0xffb8e0, under: 0xff5ac0, trim: 0xffffff,
    banner: ['#1a0612', '#ff8ac6'], art: ['#a01c5c', '#ff6aa8', '#ffffff', '#ffe0f0'],
    driver: { seed: 41, female: true, build: 1.12, top: 'floral', shirt: 0xf0c8d8, legs: 'long', pants: 0x4a4038, hat: 'none', hair: 0x1e1612, style: 'bun', skin: 0xc89468 },
    p: { top: 13.7, accel: 4.8, brake: 6.5, gap: 0.8, lc: 12, line: 0.6, latV: 3.2, ram: 0, soi: 0.85, err: 0.12, show: 0.15, pill: 0.2, wild: false },
    say: { pass: [['ขับดี ๆ นะลูก', 'Drive safely, dear'], ['เจ๊รู้ทางลัดจ้ะ', 'Auntie knows a shortcut']], passed: [['ใจเย็น ๆ สิจ๊ะ', 'Easy does it, dear'], ['ระวังรถนะลูก!', 'Mind the traffic!']] },
  },
  {
    id: 'farang', name: 'The Farang', th: 'ฝรั่ง', nick: 'LOST TOURIST', nickTh: 'นักท่องเที่ยวหลงทาง', tag: 'rented it today · chaos', tagTh: 'เช่ามาวันนี้',
    css: '#8fd4ff', body: 0x9ad8ff, roof: 0xf4f6f8, seat: 0xffd83a, led: 0xffffff, under: 0x60b8ff, trim: 0xffe14a,
    banner: ['#fff6c0', '#0a3a8a'], art: ['#3a8ae0', '#9ad8ff', '#ffe14a', '#ffffff'], rent: true,
    driver: { seed: 59, female: false, build: 0.98, top: 'singlet', shirt: 0xff7a3a, legs: 'shorts', pants: 0x8a7a58, hat: 'none', hair: 0xd8b060, style: 'side', skin: 0xf0c0a0 },
    p: { top: 14.8, accel: 5.8, brake: 6.0, gap: 0.3, lc: 4, line: 0.1, latV: 4.2, ram: 0.3, soi: 0.35, err: 3.2, show: 2.2, pill: 0.9, wild: true },
    say: { pass: [['ขอโทษครับ!', 'Sorry! Sorry!'], ['เบรกอยู่ไหน?!', "Where's the brake?!"]], passed: [['สวัสดีครับ!', 'Sawasdee krap!'], ['ไปข้าวสารทางนี้ไหม?', 'Is this the way to Khao San?']] },
  },
];

/** The player, where a list needs all six. */
export const PLAYER = { id: 'you', name: 'Uncle Turbo', th: 'ลุงเทอร์โบ', nick: 'NEON TIGER', nickTh: 'เสือนีออน', tag: 'YOU', tagTh: 'คุณ', css: '#19e3ff' };

/**
 * Difficulty (pause sheet). pace = x every rival's speed; boost = m/s their pill reaches for;
 * rubber-banding, kept small: a rival more than `band[0]` m behind the player gains up to `help` (as a fraction of its speed)
 * by `band[1]` m; one that far ahead eases off by up to `ease`. start = seconds they sleep at the green light (up to).
 */
export const DIFFICULTY = {
  easy: { pace: 0.9, boost: 23, help: 0.05, ease: 0.13, band: [30, 140], start: 0.7, errors: 1.4 },
  normal: { pace: 1.0, boost: 26, help: 0.1, ease: 0.09, band: [35, 150], start: 0.45, errors: 1 },
  hard: { pace: 1.08, boost: 29, help: 0.14, ease: 0.04, band: [40, 160], start: 0.25, errors: 0.7 },
};

/** Points for the finishing position (added to the race score), 1st..6th. */
export const POS_POINTS = [3000, 2000, 1200, 700, 300, 0];
export const ORDINAL = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];
