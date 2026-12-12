// Instalar como app (PWA): Android/Chrome usa el aviso del navegador; iPhone requiere "Añadir a pantalla de inicio".
let deferred = null;

export function initInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Se registra tras la carga para no competir con el arranque del juego.
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
}

export const isStandalone = () =>
  (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

export const canInstall = () => !isStandalone() && (!!deferred || isIOS());

/** Devuelve 'accepted' | 'dismissed' | 'ios' | 'unavailable'. */
export async function install() {
  if (deferred) {
    const d = deferred;
    deferred = null;
    d.prompt();
    try { const r = await d.userChoice; return r.outcome; } catch { return 'dismissed'; }
  }
  return isIOS() ? 'ios' : 'unavailable';
}
