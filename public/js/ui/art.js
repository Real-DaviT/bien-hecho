// Arte 100% original en SVG/HTML: iconos, cartas, mascota "Bip", planos del robot, identidades.
// Los colores salen de variables CSS (ver styles.css), así que todo escala y se anima sin imágenes.

import { COLOR_ICON } from '../data/constants.js';

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- iconos
function gearPath(cx, cy, rOut, rIn, teeth, hole) {
  const step = (Math.PI * 2) / teeth;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    pts.push([a - step * 0.3, rIn], [a - step * 0.15, rOut], [a + step * 0.15, rOut], [a + step * 0.3, rIn]);
  }
  const outer = 'M' + pts.map(([a, r]) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`).join(' L') + ' Z';
  const h = `M${cx + hole} ${cy} A${hole} ${hole} 0 1 0 ${cx - hole} ${cy} A${hole} ${hole} 0 1 0 ${cx + hole} ${cy} Z`;
  return `<path fill-rule="evenodd" d="${outer} ${h}"/>`;
}

const ICONS = {
  gear: gearPath(32, 32, 29, 21, 8, 8.5),
  bolt: '<path d="M38 3 L13 37 H28 L22 61 L51 24 H35 Z" stroke-linejoin="round"/>',
  x: '<path d="M16 16 L48 48 M48 16 L16 48" stroke="currentColor" stroke-width="13" stroke-linecap="round" fill="none"/>',
  plug:
    '<rect x="18" y="26" width="28" height="20" rx="6"/><rect x="23" y="8" width="6" height="21" rx="3"/><rect x="35" y="8" width="6" height="21" rx="3"/>' +
    '<path d="M32 46 V52 Q32 58 38 58 H53" stroke="currentColor" stroke-width="5.5" fill="none" stroke-linecap="round"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// Cuadradito de color con icono (las "casillas" de requisitos del robot).
export function slotIcon(name, extra = '') {
  const color = { gear: 'green', plug: 'blue', bolt: 'orange', x: 'red' }[name];
  return `<span class="slot k-${color} ${extra}">${icon(name)}</span>`;
}

// ---------------------------------------------------------------- mascota Bip
export function mascot({ mood = 'happy', cls = '' } = {}) {
  let eyes;
  switch (mood) {
    case 'wink':
      eyes = '<circle cx="39" cy="50" r="5.2" class="m-eye"/><path d="M55 50 H66" class="m-stroke" stroke-width="4.5" stroke-linecap="round"/>';
      break;
    case 'meh':
      eyes = '<rect x="33" y="48" width="12" height="4.6" rx="2.3" class="m-eye"/><rect x="55" y="48" width="12" height="4.6" rx="2.3" class="m-eye"/>';
      break;
    case 'angry':
      eyes =
        '<circle cx="40" cy="51" r="4.6" class="m-eye"/><circle cx="60" cy="51" r="4.6" class="m-eye"/>' +
        '<path d="M32 41 L46 46 M68 41 L54 46" class="m-stroke" stroke-width="3.6" stroke-linecap="round"/>';
      break;
    case 'sad':
      eyes = '<circle cx="40" cy="50" r="4.6" class="m-eye"/><circle cx="60" cy="50" r="4.6" class="m-eye"/>';
      break;
    default:
      eyes = '<circle cx="40" cy="49" r="5.2" class="m-eye"/><circle cx="60" cy="49" r="5.2" class="m-eye"/>';
  }
  const mouth =
    mood === 'sad' || mood === 'angry'
      ? '<path d="M41 70 Q50 64 59 70" class="m-stroke" fill="none" stroke-width="3.4" stroke-linecap="round"/>'
      : mood === 'meh'
        ? '<path d="M43 68 H57" class="m-stroke" fill="none" stroke-width="3.4" stroke-linecap="round"/>'
        : '<path d="M41 66 Q50 74 59 66" class="m-stroke" fill="none" stroke-width="3.4" stroke-linecap="round"/>';
  return `<svg class="mascot ${cls}" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M50 28 V17" class="m-head-s" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="12" r="6" class="m-head"/>
    <rect x="11" y="44" width="11" height="22" rx="5" class="m-head"/><rect x="78" y="44" width="11" height="22" rx="5" class="m-head"/>
    <rect x="21" y="27" width="58" height="52" rx="16" class="m-head"/>
    <rect x="28" y="38" width="44" height="26" rx="13" class="m-visor"/>
    ${eyes}${mouth}
    <rect x="30" y="82" width="40" height="15" rx="7" class="m-head"/>
  </svg>`;
}

// ---------------------------------------------------------------- reverso de carta
export function cardBack(label = 'BIEN HECHO', sub = '') {
  return `<div class="cback"><div class="cback-grid"></div>${mascot({ cls: 'cback-bip' })}<div class="cback-title">${label}</div>${sub ? `<div class="cback-sub">${sub}</div>` : ''}</div>`;
}

// ---------------------------------------------------------------- Misión Cumplida
export function numberCard(card, extra = '') {
  const ic = icon(COLOR_ICON[card.c]);
  return `<div class="ncard c-${card.c} ${extra}" data-id="${card.id}" data-c="${card.c}" data-n="${card.n}">
    <span class="corner tl"><b>${card.n}</b>${ic}</span>
    <span class="big">${card.n}</span>
    <span class="corner br"><b>${card.n}</b>${ic}</span>
  </div>`;
}

const chip = (color, label = '') => `<span class="chip k-${color}">${label}</span>`;
const sep = (t) => `<i class="csep">${t}</i>`;

function chipsFor(m) {
  switch (m.type) {
    case 'sumColor': return chip(m.color, m.value);
    case 'sumAll': return chip('white', 'Σ') + chip('white', m.value);
    case 'ratio2': return chip(m.a, '×2') + chip(m.b);
    case 'eq': return chip(m.a) + sep('=') + chip(m.b);
    case 'allGt': return chip('white', '&gt;' + m.value);
    case 'allLt': return chip('white', '&lt;' + m.value);
    case 'allOdd': return [1, 3, 5, 7].map((n) => chip('white', n)).join('');
    case 'allEven': return [2, 4, 6].map((n) => chip('white', n)).join('');
    case 'colorsIn': return m.colors.map((c) => chip(c)).join(sep('/'));
    case 'count': return Array.from({ length: m.value }, () => chip(m.color)).join('');
    case 'adj': return chip(m.color) + chip(m.color);
    case 'nonAdj': return chip(m.color) + sep('···') + chip(m.color);
    case 'alt': return chip(m.color) + chip('ghost') + chip(m.color);
    case 'altParity': return ['P', 'I', 'P', 'I'].map((t) => chip('white', t)).join('');
    case 'distinctAll': return chip('blue', 1) + chip('red', 2) + chip('green', 3) + chip('orange', 4);
    case 'distinctNums': return chip('white', '≠') + chip('white', '#');
    case 'distinctColors': return ['blue', 'red', 'green', 'orange'].map((c) => chip(c)).join('');
    case 'run3': return [3, 4, 5].map((n) => chip('white', n)).join('');
    case 'run4any': return [4, 2, 5, 3].map((n) => chip('white', n)).join('');
    default: return '';
  }
}

const WORD_CLASS = [
  [/^naranjas?$/i, 'orange'], [/^roj[oa]s?$/i, 'red'], [/^azul(es)?$/i, 'blue'], [/^verdes?$/i, 'green'],
];
export function highlight(text) {
  return esc(text).replace(/\b(naranjas?|roj[oa]s?|azul(?:es)?|verdes?)\b/gi, (w) => {
    const k = WORD_CLASS.find(([re]) => re.test(w))[1];
    return `<span class="w w-${k}">${w}</span>`;
  });
}

export function missionCard(m, extra = '') {
  const moods = ['meh', 'happy', 'wink'];
  return `<div class="mcard ${extra}" data-mission="${m.id}">
    <div class="mlabel">MISIÓN:</div>
    <div class="bubble"><p>${highlight(m.text)}</p></div>
    <div class="mbase">${mascot({ mood: moods[m.id % 3], cls: 'mbase-bip' })}<div class="chips">${chipsFor(m)}</div></div>
  </div>`;
}

export function missionBack() {
  return `<div class="mcard mback"><svg viewBox="0 0 100 100" class="target"><circle cx="50" cy="50" r="36" fill="none" stroke="#fff" stroke-width="12"/><circle cx="50" cy="50" r="14" fill="none" stroke="#fff" stroke-width="10"/></svg><b>MISIÓN</b></div>`;
}

// ---------------------------------------------------------------- Misión Secreta
export function iconCard(name, extra = '', id = '') {
  const color = { gear: 'green', plug: 'blue', bolt: 'orange', x: 'red' }[name];
  return `<div class="icard c-${color} ${extra}" data-icon="${name}" data-id="${id}">
    <span class="corner tl">${icon(name)}</span><span class="big">${icon(name)}</span><span class="corner br">${icon(name)}</span>
  </div>`;
}

export function iconBack(extra = '') {
  return `<div class="icard iback ${extra}">${cardBack('MISIÓN', 'SECRETA')}</div>`;
}

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function barcode(seed, glitch) {
  let h = hash(seed);
  let x = 0;
  let out = '';
  for (let i = 0; i < 34; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const w = 1 + (h % 3);
    if (i % 2 === 0) out += `<rect x="${x}" y="${glitch && h % 5 === 0 ? 2 : 0}" width="${w}" height="${glitch && h % 4 === 0 ? 16 : 20}"/>`;
    x += w + (glitch ? (h >>> 3) % 2 : 0);
  }
  return `<svg class="barcode" viewBox="0 0 ${Math.max(x, 60)} 20" preserveAspectRatio="none">${out}</svg>`;
}

export function identityFace(role, seed = 'x') {
  const good = role === 'engineer';
  const id = String(hash(seed) % 90000 + 10000);
  return `<div class="idcard ${good ? 'good' : 'bad'}">
    <div class="id-mark">${good
      ? '<svg viewBox="0 0 64 64"><path d="M12 34 L26 48 L52 16" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 64 64"><path d="M14 14 L50 50 M50 14 L14 50" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/></svg>'}</div>
    ${mascot({ mood: good ? 'happy' : 'angry', cls: 'id-bip' })}
    <div class="id-title">${good ? 'INGENIERO' : 'SABOTEADOR'}</div>
    <div class="id-code">ID ${good ? id : '**~#@¬'}</div>
    ${barcode(seed, !good)}
  </div>`;
}

export function identityBack() {
  const arcs = [8, 14, 20, 26, 32, 38]
    .map((r, i) => `<circle cx="50" cy="52" r="${r}" stroke-dasharray="${Math.round(r * 3.1)} ${Math.round(r * 0.95)}" transform="rotate(${i * 41} 50 52)"/>`)
    .join('');
  return `<div class="idcard idback"><div class="cback-grid"></div>
    <svg viewBox="0 0 100 100" class="finger" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round">${arcs}</svg>
    <div class="id-title">IDENTIDAD<br>SECRETA</div></div>`;
}

// ---------------------------------------------------------------- planos del robot (estilo blueprint)
const L = 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';

function deco(x, y) {
  let s = `<g opacity=".28" fill="currentColor">`;
  for (let i = 0; i < 5; i++) s += `<rect x="${x}" y="${y + i * 6}" width="${24 + ((i * 7) % 20)}" height="2.2" rx="1"/>`;
  return s + '</g>';
}

function armDrawing(module) {
  const mod =
    module === 'radar'
      ? `<circle cx="228" cy="96" r="42"/><circle cx="228" cy="96" r="27"/><circle cx="228" cy="96" r="11"/>
         <path d="M228 96 L258 68"/><path d="M184 96 H272 M228 52 V140" stroke-dasharray="2 5"/>`
      : `<rect x="196" y="52" width="62" height="86" rx="8"/><path d="M206 70 H248 M206 120 H248"/>
         <path d="M212 70 l10 8 l-10 8 l10 8 l-10 8 l10 8 l-10 8 l10 8" stroke-width="2.2"/>
         <rect x="214" y="30" width="26" height="22" rx="4"/><circle cx="227" cy="150" r="10"/>`;
  return `<g ${L}>
    <circle cx="100" cy="42" r="16"/><circle cx="100" cy="42" r="5" fill="currentColor"/>
    <g transform="rotate(-28 100 42)"><rect x="88" y="42" width="24" height="70" rx="8"/><path d="M88 64 H112 M88 84 H112"/></g>
    <circle cx="133" cy="104" r="13"/><circle cx="133" cy="104" r="4" fill="currentColor"/>
    <g transform="translate(133 104) rotate(32)"><rect x="-11" y="0" width="22" height="58" rx="7"/><path d="M-11 20 H11"/></g>
    <path d="M102 152 q-16 6 -12 26"/><path d="M102 152 q16 6 12 26"/><circle cx="102" cy="152" r="5"/>
    <path d="M146 104 H${module === 'radar' ? 186 : 196}" stroke-dasharray="5 4"/>
    ${mod}
  </g>`;
}

export function partArt(key) {
  let body = '';
  if (key === 'head') {
    body = `<g ${L}>
      <circle cx="125" cy="26" r="7"/><path d="M125 33 V50"/><path d="M109 16 Q125 2 141 16" stroke-dasharray="3 4"/>
      <path d="M62 150 V72 Q62 50 84 50 H166 Q188 50 188 72 V150 Q188 160 178 160 H72 Q62 160 62 150 Z"/>
      <rect x="44" y="88" width="18" height="38" rx="5"/><rect x="188" y="88" width="18" height="38" rx="5"/>
      <rect x="80" y="70" width="90" height="46" rx="23"/>
      <circle cx="105" cy="93" r="10"/><circle cx="145" cy="93" r="10"/>
      <circle cx="105" cy="93" r="3.6" fill="currentColor"/><circle cx="145" cy="93" r="3.6" fill="currentColor"/>
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${88 + i * 13}" y="128" width="7" height="20" rx="2"/>`).join('')}
      <circle cx="74" cy="60" r="3"/><circle cx="176" cy="60" r="3"/>
      <path d="M62 176 H188 M62 171 V181 M188 171 V181" stroke-width="1.8"/>
    </g>${deco(14, 24)}`;
  } else if (key === 'leftArm') {
    body = `<g transform="translate(0 0)">${armDrawing('radar')}</g>${deco(14, 150)}`;
  } else if (key === 'rightArm') {
    body = `<g transform="translate(300 0) scale(-1 1)">${armDrawing('piston')}</g>${deco(14, 150)}`;
  } else {
    const leg = (x) => `
      <circle cx="${x}" cy="26" r="11"/><circle cx="${x}" cy="26" r="3.6" fill="currentColor"/>
      <rect x="${x - 13}" y="38" width="26" height="52" rx="6"/><path d="M${x - 13} 42 L${x + 13} 86 M${x + 13} 42 L${x - 13} 86" stroke-width="1.6"/>
      <circle cx="${x}" cy="98" r="11"/>
      <rect x="${x - 10}" y="109" width="20" height="38" rx="5"/>
      <path d="M${x - 26} 162 L${x - 15} 147 H${x + 15} L${x + 26} 162 Z"/>`;
    body = `<g ${L}>${leg(62)}${leg(148)}
      <path d="M105 26 V162 M100 26 H110 M100 162 H110" stroke-width="1.8"/>
      <path d="M30 176 H190" stroke-dasharray="6 4" stroke-width="1.8"/>
    </g>${deco(14, 20)}`;
  }
  return `<svg class="partart" viewBox="0 0 300 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
}
