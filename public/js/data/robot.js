// Piezas del robot de Misión Secreta y sus requisitos según el número de jugadores.
// Editable: cada entrada dice para qué cantidades de jugadores aplica y qué iconos pide.

export const PART_KEYS = ['head', 'leftArm', 'rightArm', 'legs'];

export const PART_NAMES = {
  head: 'Cabeza',
  leftArm: 'Brazo izquierdo',
  rightArm: 'Brazo derecho',
  legs: 'Piernas',
};

export const ROBOT_REQ = {
  head: [
    { players: [4, 5, 6, 8], need: { gear: 1, plug: 1, bolt: 1 } },
    { players: [7, 9, 10], need: { gear: 2, plug: 1, bolt: 1 } },
  ],
  rightArm: [
    { players: [4, 5, 7, 9], need: { gear: 2, bolt: 1 } },
    { players: [6, 8, 10], need: { gear: 2, plug: 1, bolt: 1 } },
  ],
  leftArm: [
    { players: [4, 5, 6], need: { gear: 1, plug: 1, bolt: 1 } },
    { players: [7, 8, 9], need: { gear: 1, plug: 2 } },
    { players: [10], need: { plug: 2, bolt: 2 } },
  ],
  legs: [
    { players: [4, 5, 6, 8], need: { gear: 1, plug: 2 } },
    { players: [7, 9], need: { gear: 2, plug: 1, bolt: 1 } },
    { players: [10], need: { gear: 3, plug: 1, bolt: 1 } },
  ],
};

export const ICON_ORDER = ['gear', 'plug', 'bolt'];

export function robotFor(n) {
  return PART_KEYS.map((key) => {
    const row = ROBOT_REQ[key].find((r) => r.players.includes(n));
    if (!row) throw new Error(`Sin configuración de ${key} para ${n} jugadores`);
    const need = { gear: 0, plug: 0, bolt: 0, ...row.need };
    const size = need.gear + need.plug + need.bolt;
    return { key, name: PART_NAMES[key], need, size };
  });
}
