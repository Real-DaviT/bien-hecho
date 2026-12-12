// Tema claro / oscuro / automático. La preferencia se guarda en este navegador.
const KEY = 'bh-theme';
const MODES = ['auto', 'light', 'dark'];
const META = { light: '#93d1f3', dark: '#10283f' };

export function getTheme() {
  try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : 'auto'; } catch { return 'auto'; }
}

function effective(mode) {
  if (mode !== 'auto') return mode;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(mode = getTheme()) {
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', META[effective(mode)]);
}

export function setTheme(mode) {
  try { localStorage.setItem(KEY, mode); } catch { /* sin almacenamiento */ }
  applyTheme(mode);
}

export function cycleTheme() {
  const next = MODES[(MODES.indexOf(getTheme()) + 1) % MODES.length];
  setTheme(next);
  return next;
}

export const themeLabel = (mode = getTheme()) =>
  ({ auto: '🌗 Tema: automático', light: '☀️ Tema: claro', dark: '🌙 Tema: oscuro' }[mode]);

export function initTheme() {
  applyTheme();
  if (window.matchMedia) {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (getTheme() === 'auto') applyTheme('auto'); };
    if (mq.addEventListener) mq.addEventListener('change', on);
  }
}
