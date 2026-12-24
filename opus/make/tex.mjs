// node tex.mjs <set...> : png layers -> ktx2, one file per set (a small index + the files, end to end)
import fs from 'node:fs'; import { createRequire } from 'node:module'; const require = createRequire('/home/claude/scratch/opus/npm/x.js');
const sharp = require('sharp'); const { encodeToKTX2 } = await import('/home/claude/scratch/opus/npm/node_modules/ktx2-encoder/dist/node/index.js');
const T = '/home/claude/scratch/opus/tex/', OUT = '/home/claude/uncle-turbo/opus/data/'; fs.mkdirSync(OUT, { recursive: true });
const NW = JSON.parse(fs.readFileSync(T + 'world_layers.json')).names.length;
const NS = fs.readdirSync(T).filter(f => /^sign\d\.png$/.test(f)).length;
const SETS = { // dir, layers, size of colour, size of normal, quality of colour. The _hd sets are fetched once the street is already on screen
  world: ['w', NW, 512, 512, 128], world_hd: ['w', NW, 1024, 1024, 200], props: ['p', fs.readdirSync(T + 'p').filter(f => f.endsWith('_a.png')).length, 512, 256, 140], people: ['h', 19, 512, 256, 150], people_hd: ['h', 19, 2048, 1024, 170], somchai: ['h', [30], 1024, 512, 180], somchai_hd: ['h', [30], 2048, 1024], signs: ['s', NS, 2048, 0, 190], signs_hd: ['s', NS, 2048, 0],
};
const enc = async (buf, opt) => encodeToKTX2(new Uint8Array(buf), { generateMipmap: true, enableDebug: false, imageDecoder: async (b) => { const { data, info } = await sharp(Buffer.from(b)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; }, ...opt });
for (const s of process.argv.slice(2)) {
  const [dir, n, ca, cn, cq] = SETS[s]; const ids = Array.isArray(n) ? n : [...Array(n).keys()]; const files = []; let t = Date.now();
  for (const kind of cn ? ['a', 'n'] : ['a']) for (const i of ids) {
    const f = dir === 's' ? `${T}sign${i}.png` : `${T}${dir}/${String(i).padStart(2, '0')}_${kind}.png`; const sz = kind === 'a' ? ca : cn;
    let im = sharp(fs.realpathSync(f)); const meta = await im.metadata(); const alpha = s.startsWith('people') || s.startsWith('somchai'); if (!(alpha && kind === 'a')) im = im.removeAlpha(); if (meta.width !== sz) im = im.resize(sz, sz, { kernel: 'lanczos3' }); const png = await im.png({ compressionLevel: 1 }).toBuffer();
    // colour: ETC1S (small), except people and signs, whose faces and letters need the better UASTC; normals: UASTC
    const u = s === 'signs_hd' || s === 'somchai_hd'; const o = u ? { isUASTC: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: s === 'signs_hd' ? 2.0 : 1.4, needSupercompression: true } : { isUASTC: false, qualityLevel: kind === 'n' ? 235 : cq, compressionLevel: 2 };
    const r = await enc(png, { ...o, isPerceptual: kind === 'a', isSetKTX2SRGBTransferFunc: kind === 'a' }); files.push([kind, i, Buffer.from(r)]);
  }
  const head = Buffer.from(JSON.stringify(files.map(([k, i, b]) => [k, i, b.length]))); const len = Buffer.alloc(4); len.writeUInt32LE(head.length); fs.writeFileSync(OUT + s + '.tex', Buffer.concat([len, head, ...files.map(f => f[2])]));
  const sum = (k) => (files.filter(f => f[0] === k).reduce((a, f) => a + f[2].length, 0) / 1e6).toFixed(2); console.log(s, files.length, 'colour MB', sum('a'), 'normal MB', sum('n'), ((Date.now() - t) / 1000).toFixed(0) + 's');
}
