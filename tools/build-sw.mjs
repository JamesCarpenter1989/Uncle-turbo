#!/usr/bin/env node
// tools/build-sw.mjs — writes the version and the list of files to keep into sw.js (between its build:begin / build:end lines).
//   node tools/build-sw.mjs [version]
// The version is the argument, or $GITHUB_SHA (the Pages workflow), or a hash of the files' contents: so the same files
// always give the same version, and any change gives a new one. The list is every file the game can ask for.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEEP = /\.(html|js|json|png|jpg|webp|svg|woff2|css)$/, SKIP = /^(opus|tools|node_modules|\.git|\.github)(\/|$)|^sw\.js$|^package(-lock)?\.json$/;
const files = [];
const walk = (dir) => { for (const n of fs.readdirSync(path.join(ROOT, dir)).sort()) {
  const rel = dir ? dir + '/' + n : n; if (SKIP.test(rel) || n.startsWith('.')) continue;
  if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel); else if (KEEP.test(n)) files.push(rel);
} };
walk('');
const h = crypto.createHash('sha1'); for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(ROOT, f))); }
const version = (process.argv[2] || process.env.GITHUB_SHA || h.digest('hex')).slice(0, 12);
const sw = path.join(ROOT, 'sw.js'), src = fs.readFileSync(sw, 'utf8');
const out = src.replace(/\/\* build:begin \*\/[\s\S]*?\/\* build:end \*\//, `/* build:begin */\nconst VERSION = '${version}';\nconst FILES = ${JSON.stringify(['./', ...files])};\n/* build:end */`);
if (out === src && !src.includes(`'${version}'`)) { console.error('sw.js: build markers not found'); process.exit(1); }
fs.writeFileSync(sw, out);
console.log(`sw.js: version ${version}, ${files.length + 1} files`);
