// pwa.js — v1.0: the game as an installable app. The service worker (sw.js: fast repeat loads, offline play), moving to a new
// version cleanly, and the INSTALL button on the menu.
//
//   const pwa = initPwa({ button, tip, canReload })
//     button      shown when the browser offers to install (Chrome / Edge / Samsung on Android, desktop Chrome): a tap opens its prompt
//     tip         one line shown instead where the browser does not offer (iOS Safari, Firefox): how to add it by hand
//     canReload   () => true while it is safe to reload the page for a new version (the title screen: nothing is being played)
//   pwa.register()   start the service worker (called once the first screen is up, so it never slows the first load)
//
// A new deploy: the new worker fetches every file of its version into its own cache while the old one keeps serving. It
// takes over only when canReload() says so (then the page reloads once), or at the next launch: files of two versions are never mixed.
export function initPwa({ button, tip, canReload = () => false }) {
  const api = { installable: false, installed: false, sw: null, error: null, register };
  const mq = (q) => { try { return window.matchMedia(q).matches; } catch (e) { return false; } };
  api.installed = mq('(display-mode: fullscreen)') && !document.fullscreenElement || mq('(display-mode: standalone)') || navigator.standalone === true;
  let offer = null;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (tip) {
    tip.textContent = ios ? 'ติดตั้ง: ปุ่ม Share → “Add to Home Screen” · Install: Share → Add to Home Screen'
      : 'ติดตั้ง: เมนูเบราว์เซอร์ ⋮ → “Add to Home screen” · Install: browser menu ⋮ → Add to Home screen';
    tip.hidden = api.installed;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); offer = e; api.installable = true;
    if (button) button.hidden = false;
    if (tip) tip.hidden = true;
  });
  window.addEventListener('appinstalled', () => { offer = null; api.installable = false; api.installed = true; if (button) button.hidden = true; if (tip) tip.hidden = true; });
  if (button) button.addEventListener('click', async (e) => {
    e.stopPropagation(); button.blur();
    if (!offer) return;
    try { offer.prompt(); const c = await offer.userChoice; if (c && c.outcome === 'accepted') button.hidden = true; } catch (err) { /* dismissed */ }
    offer = null; // (a prompt can be used once; the browser fires the event again if it may be offered again)
  });

  function register() {
    if (!('serviceWorker' in navigator) || new URLSearchParams(location.search).has('nosw')) return Promise.resolve(null);
    const sw = navigator.serviceWorker;
    let had = !!sw.controller, reloading = false;
    sw.addEventListener('controllerchange', () => {
      if (had && !reloading && canReload()) { reloading = true; location.reload(); }
      had = true;
    });
    const take = (w) => { if (w && sw.controller && canReload()) w.postMessage('skip'); };
    return sw.register('./sw.js', { scope: './' }).then((reg) => {
      api.sw = reg;
      take(reg.waiting); // (a version fetched during the last visit: it takes over now, before anything is played)
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed') take(w); });
      });
      return reg;
    }).catch((err) => { api.error = String(err && err.message || err); return null; });
  }
  return api;
}
