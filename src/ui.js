// ui.js — v1.0: the screens around the game that are not the HUD.
//   the HOW TO PLAY card      shown once before the first drive (kept in localStorage), and again from the pause sheet
//   a toast                   one quiet line at the bottom ("coming soon")
//   the error screen          ui.fail(detail): "Couldn't load" + RETRY (index.html has it, and shows it by itself if a module never arrives)
//   menu navigation           arrow keys / d-pad / stick move a cursor over whatever menu is up, Enter / Space / A presses it,
//                             Esc / B goes back. The cursor is the .nav class (not the browser's focus: Enter and Space are
//                             START and DRIFT in the game, a focused button would be "clicked" by them).
//
//   const ui = createUi({ store, click, hooks })
//     hooks.title()    the title screen was tapped          hooks.resume() / .menu() / .back()   what B / Esc mean on each screen
//   ui.showHow() / ui.howOpen / ui.howSeen          hooks.howClosed() when GOT IT (or Esc / B) shuts it
//   ui.toast(text) / ui.fail(detail) / ui.menuOpen() / ui.clearCursor()
const $ = (id) => document.getElementById(id);
const HOW_KEY = 'ut-howto-v1';

export function createUi({ store, click = () => {}, hooks = {} }) {
  const startEl = $('start'), howEl = $('howto'), pauseEl = $('pause'), finEl = $('finish'), errEl = $('err'), toastEl = $('toast');
  const api = { howOpen: false, cursor: null, pad: false };

  // ---- how to play ----
  Object.defineProperty(api, 'howSeen', { get: () => store.get(HOW_KEY) === '1' });
  api.showHow = () => { api.howOpen = true; howEl.classList.add('show'); document.body.classList.add('howto'); };
  const closeHow = () => {
    if (!api.howOpen) return;
    api.howOpen = false; howEl.classList.remove('show'); document.body.classList.remove('howto');
    store.set(HOW_KEY, '1');
    if (hooks.howClosed) hooks.howClosed();
  };
  api.closeHow = closeHow;
  $('btnGot').addEventListener('click', (e) => { e.stopPropagation(); e.currentTarget.blur(); click(); closeHow(); });

  // ---- toast ----
  let toastT = 0;
  api.toast = (text, ms = 1900) => { toastEl.textContent = text; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), ms); };

  // ---- could not load ----
  api.fail = (detail) => { if (window.__utFail) window.__utFail(detail); };

  // ---- menu navigation ----
  /** The menu that is up right now (the one on top), or null while driving. */
  const context = () => {
    if (!errEl.hidden) return { id: 'err', el: errEl, first: '#btnRetry' };
    if (api.howOpen) return { id: 'how', el: howEl, first: '#btnGot', back: closeHow };
    if (pauseEl.classList.contains('show')) return { id: 'pause', el: pauseEl, first: '#btnResume', back: hooks.resume, escElsewhere: true };
    if (finEl.classList.contains('show')) return { id: 'finish', el: finEl, first: '#btnAgain', back: hooks.menu };
    if (!startEl.classList.contains('gone') && startEl.classList.contains('ready')) {
      if (startEl.classList.contains('title')) return { id: 'title', el: startEl, title: true };
      if (startEl.classList.contains('pick')) return { id: 'pick', el: startEl, first: '.card.cur', back: hooks.back };
      return { id: 'menu', el: startEl, first: '#btnRace' };
    }
    return null;
  };
  api.menuOpen = () => !!context();
  const seen = (e) => { if (e.hidden || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
  const items = (c) => [...c.el.querySelectorAll('button, [role=button], input[type=range]')].filter(seen);
  const setCursor = (e) => {
    if (api.cursor === e) return;
    if (api.cursor) api.cursor.classList.remove('nav');
    api.cursor = e;
    if (e) { e.classList.add('nav'); if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  api.clearCursor = () => setCursor(null);
  let lastId = '', since = 0;
  /** dir: 'left' | 'right' | 'up' | 'down' | 'ok' | 'back'. -> true if it did something. */
  const nav = (dir) => {
    const c = context();
    if (!c) { setCursor(null); return false; }
    if (c.title) { if (dir === 'ok' && hooks.title) hooks.title(); return true; }
    const list = items(c);
    if (api.cursor && !list.includes(api.cursor)) setCursor(null);
    if (dir === 'back') { if (c.back) { click(); c.back(); } return true; }
    const first = () => (c.first && list.find((e) => e.matches(c.first))) || list[0] || null;
    if (dir === 'ok') {
      const e = api.cursor || first();
      if (!e) return true;
      setCursor(e);
      if (e.tagName !== 'INPUT') e.click();
      return true;
    }
    if (!api.cursor) { setCursor(first()); return true; }
    const cur = api.cursor;
    if (cur.tagName === 'INPUT' && (dir === 'left' || dir === 'right')) { // a slider: left / right change it
      if (dir === 'left') cur.stepDown(); else cur.stepUp();
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    // the nearest thing in that direction (straight ahead counts more than off to the side)
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bd = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const q = e.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (along < 4) continue;
      const d = along + across * 2.5;
      if (d < bd) { bd = d; best = e; }
    }
    if (best) { setCursor(best); click(); }
    return true;
  };
  api.nav = nav;
  const KEY = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back' };
  window.addEventListener('keydown', (e) => {
    const dir = KEY[e.code];
    if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
    const c = context();
    if (!c) return;
    if (dir === 'ok' && (e.repeat || performance.now() - since < 450)) { e.preventDefault(); return; } // (SPACE held for a drift over the line must not press RACE AGAIN)
    if (dir === 'back' && c.escElsewhere) return; // (the pause sheet: Esc / P is the pause key itself, input.js)
    if (nav(dir)) e.preventDefault();
  });
  // a touch or the mouse takes over: the cursor goes
  window.addEventListener('pointerdown', () => setCursor(null), true);
  // the title: a tap anywhere
  startEl.addEventListener('click', () => { if (startEl.classList.contains('ready') && startEl.classList.contains('title') && hooks.title) hooks.title(); });

  // ---- gamepad: d-pad / left stick move, A presses, B goes back (polled: gamepads have no events for buttons) ----
  let was = 0, rep = 0, held = 0;
  const pollPad = (t) => {
    requestAnimationFrame(pollPad);
    const c = context(), id = c ? c.id : '';
    if (id !== lastId) { lastId = id; since = t; setCursor(null); } // another menu came up (or went): the cursor starts again; `since` = when
    let gp = null;
    try { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected) { gp = g; break; } } catch (e) { gp = null; }
    if (!gp) { was = 0; return; }
    api.pad = true;
    const b = (i) => (gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5) ? 1 : 0), ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const now = (b(14) || ax < -0.6 ? 1 : 0) | (b(15) || ax > 0.6 ? 2 : 0) | (b(12) || ay < -0.6 ? 4 : 0) | (b(13) || ay > 0.6 ? 8 : 0) | (b(0) ? 16 : 0) | (b(1) ? 32 : 0);
    if (!c) { was = now; return; }
    let fire = now & ~was;
    const move = now & 15;
    if (move && move === held) { if (t > rep) { fire |= move; rep = t + 170; } } else { held = move; rep = t + 420; }
    was = now;
    if (t - since < 450) fire &= 15; // (a button still down from the game presses nothing on the sheet that has just come up)
    if (fire & 1) nav('left'); else if (fire & 2) nav('right'); else if (fire & 4) nav('up'); else if (fire & 8) nav('down');
    if (fire & 16) nav('ok'); else if (fire & 32) nav('back');
  };
  requestAnimationFrame(pollPad);
  return api;
}
