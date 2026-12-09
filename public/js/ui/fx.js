// Efectos visuales: avisos, confeti, reacciones flotantes, vuelo de cartas, vibración.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastBox = null;
export function toast(text, kind = '') {
  if (!toastBox) {
    toastBox = document.createElement('div');
    toastBox.className = 'toasts';
    document.body.appendChild(toastBox);
  }
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = text;
  toastBox.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

export function haptic(ms = 18) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* noop */ }
}

const CONFETTI_COLORS = ['#12a5e3', '#f7a21b', '#e8283a', '#14a878', '#ffffff', '#ffd54a'];
export function confetti(n = 60) {
  if (reduceMotion()) return;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    c.style.setProperty('--x', (Math.random() - 0.5) * 240 + 'px');
    c.style.setProperty('--r', 360 + Math.random() * 720 + 'deg');
    c.style.setProperty('--d', 1.8 + Math.random() * 1.6 + 's');
    c.style.setProperty('--delay', Math.random() * 0.5 + 's');
    c.style.width = 6 + Math.random() * 8 + 'px';
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4200);
  }
}

export function floatReaction(emoji, name) {
  const el = document.createElement('div');
  el.className = 'float-react';
  el.style.left = 12 + Math.random() * 70 + 'vw';
  el.innerHTML = `${emoji}<small>${String(name || '').replace(/[<>&]/g, '')}</small>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

// Anima un elemento desde un rectángulo de origen hasta donde está ahora (técnica FLIP).
export function flyFrom(fromRect, el, duration = 440) {
  if (!fromRect || !el || !el.animate || reduceMotion()) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  const dx = fromRect.left - to.left;
  const dy = fromRect.top - to.top;
  const s = fromRect.width / to.width;
  el.animate(
    [{ transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(-8deg)`, zIndex: 30 }, { transform: 'translate(0,0) scale(1.08) rotate(2deg)', offset: 0.75 }, { transform: 'none' }],
    { duration, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
}

// Clona un elemento en su posición actual y lo hace desaparecer con animación (misión cumplida).
export function ghostOut(el) {
  if (!el || reduceMotion()) return;
  const r = el.getBoundingClientRect();
  const g = el.cloneNode(true);
  g.classList.add('ghost-out');
  Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0 });
  document.body.appendChild(g);
  setTimeout(() => g.remove(), 1000);
}

export function overlay(html, { cls = '', closeOnClick = false } = {}) {
  const o = document.createElement('div');
  o.className = `overlay ${cls}`;
  o.innerHTML = html;
  document.body.appendChild(o);
  const close = () => o.remove();
  if (closeOnClick) o.addEventListener('click', (e) => { if (e.target === o) close(); });
  return { el: o, close };
}
