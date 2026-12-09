// Constantes compartidas por ambos juegos.

export const COLORS = ['blue', 'orange', 'red', 'green'];

export const COLOR_ES = { blue: 'azul', orange: 'naranja', red: 'rojo', green: 'verde' };

export const COLOR_HEX = {
  blue: '#12A5E3',
  orange: '#F47A1F',
  red: '#E8283A',
  green: '#14A878',
};

// Cada color tiene su icono: ayuda a quien no distingue colores y une ambos juegos.
export const COLOR_ICON = { blue: 'plug', orange: 'bolt', red: 'x', green: 'gear' };
export const ICON_COLOR = { plug: 'blue', bolt: 'orange', x: 'red', gear: 'green' };
export const ICON_ES = { plug: 'enchufe', bolt: 'rayo', x: 'X', gear: 'engranaje' };

// ---------- Misión Cumplida ----------
export const MC_HAND = 4;
export const MC_PILES = 4;

export const DIFFICULTIES = [
  { id: 'beginner', label: 'Principiante' },
  { id: 'normal', label: 'Normal' },
  { id: 'expert', label: 'Experto' },
  { id: 'madness', label: 'Locura' },
];

// Misiones a cumplir según jugadores y dificultad (datos del reglamento).
export const MC_TARGETS = {
  1: { beginner: 12, normal: 15, expert: 18, madness: 21 },
  2: { beginner: 15, normal: 18, expert: 21, madness: 24 },
  3: { beginner: 15, normal: 18, expert: 21, madness: 24 },
  4: { beginner: 12, normal: 15, expert: 18, madness: 21 },
};

// ---------- Misión Secreta ----------
export const MS_HAND = 3;
export const MS_MIN_PLAYERS = 4;
export const MS_MAX_PLAYERS = 10;

// Composición del mazo de iconos.
export const MS_DECK = { gear: 18, plug: 12, bolt: 10, x: 4 };

export function saboteursFor(n) {
  if (n <= 4) return 1;
  if (n <= 7) return 2;
  return 3;
}

// Nombres para los bots.
export const BOT_NAMES = ['Bip', 'Bop', 'Tuerca', 'Chispa', 'Pixel', 'Gizmo', 'Turbo', 'Órbita', 'Zumbi', 'Circuito'];
