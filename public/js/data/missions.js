// Las 54 misiones de Misión Cumplida, como DATOS + una función que las evalúa.
// Para añadir o cambiar misiones: edita la tabla RAW (tipo, parámetros, texto).
//
// Las 4 cartas superiores de los montones forman una fila: posiciones 0 1 2 3.
//   - "adyacentes"  = posiciones vecinas (0-1, 1-2, 2-3)
//   - "no adyacentes" = posiciones que no son vecinas (0-2, 0-3, 1-3)
//   - "alternas"    = una sí, una no (0-2 ó 1-3)
//
// Modo de misiones (solo las misiones de dos cartas de un COLOR: adyacentes, no adyacentes y alternas):
//   - 'leader' (Líder, por defecto): exactamente dos cartas de ese color, en la posición pedida.
//   - 'intern' (Pasante): vale que haya más cartas del color, siempre que exista el par pedido.
//   "Alternas par/impar", "Hay tres cartas" y el resto de misiones no dependen del modo.
//
// Decisiones de interpretación (ajustables aquí):
//   - "suman el doble / igual que": ambos colores deben estar presentes (si no, 0 = 0 se cumpliría solo).
//   - "Hay tres cartas X": exactamente tres. Las de dos cartas de color dependen del modo (ver arriba).
//   - Escalera de tres: tres cartas vecinas con números consecutivos, ascendente o descendente.
//   - Escalera de cuatro: los cuatro números son consecutivos en cualquier orden.

const RAW = [
  ['distinctAll', {}, 'Ningún número ni color está repetido'],
  ['nonAdj', { color: 'orange' }, 'Hay dos cartas naranja no adyacentes'],
  ['sumAll', { value: 18 }, 'Todas las cartas suman 18'],
  ['nonAdj', { color: 'green' }, 'Hay dos cartas verdes no adyacentes'],
  ['altParity', {}, 'Dos cartas alternas son pares y dos impares'],
  ['ratio2', { a: 'red', b: 'green' }, 'Las cartas rojas suman el doble que las verdes'],
  ['sumColor', { color: 'orange', value: 2 }, 'Las cartas naranja suman 2'],
  ['allGt', { value: 4 }, 'Todas las cartas son mayores de 4'],
  ['ratio2', { a: 'red', b: 'orange' }, 'Las cartas rojas suman el doble que las naranja'],
  ['eq', { a: 'blue', b: 'orange' }, 'Las cartas azules suman igual que las naranja'],
  ['sumColor', { color: 'red', value: 10 }, 'Las cartas rojas suman 10'],
  ['sumColor', { color: 'green', value: 7 }, 'Las cartas verdes suman 7'],
  ['count', { color: 'blue', value: 3 }, 'Hay tres cartas azules'],
  ['colorsIn', { colors: ['blue', 'red'] }, 'Todas las cartas son azules y/o rojas'],
  ['ratio2', { a: 'blue', b: 'red' }, 'Las cartas azules suman el doble que las rojas'],
  ['ratio2', { a: 'orange', b: 'blue' }, 'Las cartas naranja suman el doble que las azules'],
  ['ratio2', { a: 'green', b: 'blue' }, 'Las cartas verdes suman el doble que las azules'],
  ['colorsIn', { colors: ['green', 'orange'] }, 'Todas las cartas son verdes y/o naranja'],
  ['alt', { color: 'red' }, 'Dos cartas alternas son de color rojo'],
  ['eq', { a: 'blue', b: 'red' }, 'Las cartas azules suman igual que las rojas'],
  ['allLt', { value: 4 }, 'Todas las cartas son menores de 4'],
  ['eq', { a: 'green', b: 'blue' }, 'Las cartas verdes suman igual que las azules'],
  ['allOdd', {}, 'Todas las cartas son impares'],
  ['sumColor', { color: 'green', value: 6 }, 'Las cartas verdes suman 6'],
  ['distinctNums', {}, 'Ningún número está repetido'],
  ['run3', {}, 'Hay escalera de tres cartas seguidas'],
  ['sumColor', { color: 'orange', value: 11 }, 'Las cartas naranja suman 11'],
  ['nonAdj', { color: 'red' }, 'Hay dos cartas rojas no adyacentes'],
  ['adj', { color: 'orange' }, 'Hay dos cartas naranja adyacentes'],
  ['sumColor', { color: 'red', value: 4 }, 'Las cartas rojas suman 4'],
  ['run4any', {}, 'Hay escalera de cuatro cartas en cualquier orden'],
  ['sumAll', { value: 10 }, 'Todas las cartas suman 10'],
  ['alt', { color: 'orange' }, 'Dos cartas alternas son de color naranja'],
  ['sumColor', { color: 'blue', value: 3 }, 'Las cartas azules suman 3'],
  ['eq', { a: 'green', b: 'red' }, 'Las cartas verdes suman igual que las rojas'],
  ['alt', { color: 'green' }, 'Dos cartas alternas son de color verde'],
  ['eq', { a: 'orange', b: 'green' }, 'Las cartas naranja suman igual que las verdes'],
  ['adj', { color: 'red' }, 'Hay dos cartas rojas adyacentes'],
  ['count', { color: 'green', value: 3 }, 'Hay tres cartas verdes'],
  ['distinctColors', {}, 'Ningún color está repetido'],
  ['count', { color: 'red', value: 3 }, 'Hay tres cartas rojas'],
  ['colorsIn', { colors: ['blue', 'orange'] }, 'Todas las cartas son azules y/o naranjas'],
  ['alt', { color: 'blue' }, 'Dos cartas alternas son de color azul'],
  ['sumAll', { value: 15 }, 'Todas las cartas suman 15'],
  ['sumAll', { value: 20 }, 'Todas las cartas suman 20'],
  ['ratio2', { a: 'orange', b: 'green' }, 'Las cartas naranja suman el doble que las verdes'],
  ['colorsIn', { colors: ['red', 'green'] }, 'Todas las cartas son rojas y/o verdes'],
  ['adj', { color: 'blue' }, 'Hay dos cartas azules adyacentes'],
  ['eq', { a: 'red', b: 'orange' }, 'Las cartas rojas suman igual que las naranja'],
  ['adj', { color: 'green' }, 'Hay dos cartas verdes adyacentes'],
  ['nonAdj', { color: 'blue' }, 'Hay dos cartas azules no adyacentes'],
  ['sumColor', { color: 'blue', value: 9 }, 'Las cartas azules suman 9'],
  ['allEven', {}, 'Todas las cartas son pares'],
  ['count', { color: 'orange', value: 3 }, 'Hay tres cartas naranja'],
];

export const MISSIONS = RAW.map(([type, params, text], i) => ({ id: i + 1, type, ...params, text }));

export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export function evalMission(m, tops, strict = true) {
  const nums = tops.map((t) => t.n);
  const cols = tops.map((t) => t.c);
  const sum = (c) => tops.reduce((s, t) => s + (t.c === c ? t.n : 0), 0);
  const cnt = (c) => cols.filter((x) => x === c).length;
  const at = (c) => cols.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
  const len = tops.length;

  switch (m.type) {
    case 'distinctAll':
      return new Set(nums).size === len && new Set(cols).size === len;
    case 'distinctNums':
      return new Set(nums).size === len;
    case 'distinctColors':
      return new Set(cols).size === len;
    case 'sumAll':
      return nums.reduce((a, b) => a + b, 0) === m.value;
    case 'sumColor':
      return cnt(m.color) > 0 && sum(m.color) === m.value;
    case 'ratio2':
      return sum(m.a) > 0 && sum(m.b) > 0 && sum(m.a) === 2 * sum(m.b);
    case 'eq':
      return sum(m.a) > 0 && sum(m.b) > 0 && sum(m.a) === sum(m.b);
    case 'allGt':
      return nums.every((n) => n > m.value);
    case 'allLt':
      return nums.every((n) => n < m.value);
    case 'allOdd':
      return nums.every((n) => n % 2 === 1);
    case 'allEven':
      return nums.every((n) => n % 2 === 0);
    case 'colorsIn':
      return cols.every((c) => m.colors.includes(c));
    case 'count':
      return cnt(m.color) === m.value;
    case 'adj': {
      const p = at(m.color);
      if (strict) return p.length === 2 && p[1] - p[0] === 1; // exactamente dos y juntas
      return p.length >= 2 && p.some((i) => p.includes(i + 1)); // hay un par junto (puede haber más cartas del color)
    }
    case 'nonAdj': {
      const p = at(m.color);
      if (strict) return p.length === 2 && p[1] - p[0] >= 2;
      return p.some((i) => p.some((j) => j - i >= 2));
    }
    case 'alt': {
      const p = at(m.color);
      if (strict) return p.length === 2 && p[1] - p[0] === 2; // exactamente dos y alternas
      return (p.includes(0) && p.includes(2)) || (p.includes(1) && p.includes(3));
    }
    case 'altParity': {
      const par = nums.map((n) => n % 2);
      return par[0] === par[2] && par[1] === par[3] && par[0] !== par[1];
    }
    case 'run3': {
      for (let i = 0; i + 2 < len; i++) {
        const [a, b, c] = [nums[i], nums[i + 1], nums[i + 2]];
        if ((b === a + 1 && c === b + 1) || (b === a - 1 && c === b - 1)) return true;
      }
      return false;
    }
    case 'run4any': {
      const s = nums.slice().sort((a, b) => a - b);
      return new Set(s).size === len && s[len - 1] - s[0] === len - 1;
    }
    default:
      return false;
  }
}
