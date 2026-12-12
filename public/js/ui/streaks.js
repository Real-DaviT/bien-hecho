// Rachas de victorias del modo solitario (una por dificultad). Se guardan solo en este navegador.
const KEY = 'bh-streaks';
const LEVELS = ['beginner', 'normal', 'expert', 'madness'];

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}

function save(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin almacenamiento: no pasa nada */ }
}

export function getStreak(level) {
  const e = load()[level] || {};
  return { cur: Math.max(0, +e.cur || 0), best: Math.max(0, +e.best || 0) };
}

/** Registra el resultado de una partida solitaria. Devuelve la racha actualizada y si fue récord. */
export function recordResult(level, won) {
  if (!LEVELS.includes(level)) return null;
  const all = load();
  const prev = getStreak(level);
  const cur = won ? prev.cur + 1 : 0;
  const best = Math.max(prev.best, cur);
  all[level] = { cur, best };
  save(all);
  return { cur, best, record: won && cur > prev.best, prev };
}

export function streakHtml(level) {
  const s = getStreak(level);
  return `<span class="streak" data-streak="${level}">🔥 Racha <b>${s.cur}</b> · Mejor <b>${s.best}</b></span>`;
}
