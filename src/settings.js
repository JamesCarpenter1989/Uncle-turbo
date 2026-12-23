// settings.js — STAGE 4: what the player can change in the PAUSE panel, kept in localStorage (every access in try / catch:
// private mode, a full disk or a blocked store must never stop the game).
//
//   const settings = loadSettings();        { steer, autoGas, sound, music, vibrate, quality, size, opacity, difficulty }
//   settings.set(key, value)                change + save + tell the listeners
//   settings.on(fn)                         fn(key, value, settings) after every change
//   settings.tier                           the quality tier in use (not saved: ?q= or the automatic step-down set it)
//   store.get(key) / store.set(key, value)  the same safe access for best times and scores
const KEY = 'ut-settings-v1';
export const DEFAULTS = {
  steer: 'buttons',   // 'buttons' = the ◀ ▶ pad under the left thumb ; 'halves' = hold the left / right half of the screen
  autoGas: true,      // cruise by itself; GAS is extra speed
  sound: true,
  music: 0.6,         // 0..1
  vibrate: true,
  quality: null,      // 'ultra' | 'high' | 'low' ; null = not chosen yet (start on Ultra, step down if it cannot hold 50 fps)
  size: 1,            // touch button size 0.75..1.35
  opacity: 0.85,      // touch button opacity 0.3..1
  difficulty: 'normal', // STAGE 5: 'easy' | 'normal' | 'hard' (the rivals' pace and rubber-banding, roster.js)
};
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); return true; } catch (e) { return false; } },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function clean(o) {
  const s = { ...DEFAULTS };
  if (!o || typeof o !== 'object') return s;
  if (o.steer === 'buttons' || o.steer === 'halves') s.steer = o.steer;
  for (const k of ['autoGas', 'sound', 'vibrate']) if (typeof o[k] === 'boolean') s[k] = o[k];
  if (Number.isFinite(o.music)) s.music = clamp(o.music, 0, 1);
  if (Number.isFinite(o.size)) s.size = clamp(o.size, 0.75, 1.35);
  if (Number.isFinite(o.opacity)) s.opacity = clamp(o.opacity, 0.3, 1);
  if (o.difficulty === 'easy' || o.difficulty === 'normal' || o.difficulty === 'hard') s.difficulty = o.difficulty;
  if (o.quality === 'ultra' || o.quality === 'high' || o.quality === 'low') s.quality = o.quality;
  return s;
}
export function loadSettings() {
  let raw = null;
  try { raw = JSON.parse(store.get(KEY) || 'null'); } catch (e) { raw = null; }
  const s = clean(raw);
  if (!raw) { // first run of stage 4: carry over what the earlier stages saved
    const a = store.get('ut-auto'); if (a !== null) s.autoGas = a === '1';
    const q = store.get('ut-quality-v2'); if (q === 'ultra' || q === 'high' || q === 'low') s.quality = q;
  }
  s.tier = s.quality || 'ultra'; // the tier in use right now (forced by ?q=, or stepped down by itself): shown, never saved
  const listeners = [];
  const data = () => { const d = {}; for (const k in DEFAULTS) d[k] = s[k]; return d; };
  Object.defineProperties(s, {
    set: { value(k, v, save = true) { const c = clean({ ...data(), [k]: v }); s[k] = c[k]; if (save) s.saved = store.set(KEY, JSON.stringify(data())); for (const f of listeners) f(k, s[k], s); return s[k]; } },
    on: { value(f) { listeners.push(f); } },
    notify: { value(k) { for (const f of listeners) f(k, s[k], s); } },
    saved: { value: true, writable: true },
  });
  return s;
}
