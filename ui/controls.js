/* Bedienelemente: Regler (senkrecht), Zug (waagerecht), Zahlen auf Deutsch */
const ZW = globalThis.ZW;
const num = (x, d) => x.toFixed(d).replace('.', ',');
const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x);

export function fmt(p, v, long) {
  if (p.steps) return p.steps[Math.round(v - p.min)];
  switch (p.unit) {
    case 'Hz': if (p.id.endsWith('hpf') && v <= 17) return 'aus'; return v >= 1000 ? num(v / 1000, v < 9950 ? 1 : 0) + (long ? ' kHz' : ' k') : (v >= 10 ? Math.round(v) : num(v, v < 1 ? 2 : 1)) + (long ? ' Hz' : '');
    case 's': return v < 0.0005 ? '0' : v < 0.995 ? Math.max(1, Math.round(v * 1000)) + (long ? ' ms' : ' ms') : num(v, v < 9.95 ? 1 : 0) + ' s';
    case 'ms': return Math.round(v * 1000) + ' ms';
    case 'ct': return sign(Math.round(v)) + ' ct';
    case 'st': return sign(Math.round(v)) + (long ? ' Halbtöne' : '');
    case '×': return num(v, v < 10 ? 2 : 1) + '×';
    case '±': return sign(Math.round(v * 100));
    case 'mix': { const x = Math.round((v - 0.5) * 200); return x === 0 ? 'gleich' : (x < 0 ? 'I ' : 'II ') + '+' + Math.abs(x); }
    case 'pan': { const x = Math.round(v * 100); return x === 0 ? 'Mitte' : (x < 0 ? 'L ' : 'R ') + Math.abs(x); }
    case 'vokal': return ['u', 'o', 'a', 'e'][Math.round(v * 3)];
    default: return Math.round(v * 100) + (long ? ' %' : '');
  }
}

/* Gemeinsame Zieh-Logik: relativ zum Startpunkt, seitlich weggezogen wird es feiner, Doppeltipp setzt zurück */
function drag(el, axis, len, get, set, reset, onEnd) {
  let id = null, a0 = 0, b0 = 0, n = 0, moved = false, last = 0, acc = 0;
  el.addEventListener('pointerdown', (e) => {
    if (id !== null || (e.button && e.pointerType === 'mouse')) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* synthetische Ereignisse */ }
    a0 = axis === 'y' ? e.clientY : e.clientX; b0 = axis === 'y' ? e.clientX : e.clientY; n = acc = get(); moved = false; el.classList.add('fest'); set(n, true); e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return; const a = axis === 'y' ? e.clientY : e.clientX, b = axis === 'y' ? e.clientX : e.clientY, off = Math.abs(b - b0); if (Math.abs(a - a0) > 3) moved = true;
    const f = axis === 'y' && off > 50 ? 0.2 : 1; acc += (((axis === 'y' ? a0 - a : a - a0) / Math.max(30, len())) * f); a0 = a; acc = Math.max(-0.05, Math.min(1.05, acc)); if (moved) set(Math.max(0, Math.min(1, acc)), true);
  });
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; el.classList.remove('fest'); const now = e.timeStamp;
    if (!moved && e.type === 'pointerup') { if (now - last < 320 && reset) { reset(); last = 0; } else last = now; } if (onEnd) onEnd();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function keys(el, get, set, reset, step) {
  el.addEventListener('keydown', (e) => {
    const s = step || 0.02, d = { ArrowUp: s, ArrowRight: s, ArrowDown: -s, ArrowLeft: -s, PageUp: 0.1, PageDown: -0.1 }[e.key];
    if (d) set(Math.max(0, Math.min(1, get() + d)), true); else if (e.key === 'Home') set(0, true); else if (e.key === 'End') set(1, true); else if (e.key === 'Delete' || e.key === 'Backspace') { if (reset) reset(); } else return;
    e.preventDefault(); e.stopPropagation();
  });
}

/* Senkrechter Regler für einen Parameter */
export function fader(p, o) {
  const el = document.createElement('div'); el.className = 'reg'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', o.say || p.name); el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100');
  el.innerHTML = '<div class="bahn"><u></u><b></b></div><span></span><em></em>'; const [bahn, name, val] = el.children; name.textContent = o.label || p.name; if (name.textContent.includes('\n')) name.className = 'eng';
  const mid = p.min < 0 ? ZW.toNorm(p, 0) : p.unit === 'mix' ? 0.5 : 0; el.style.setProperty('--m', mid);
  const norm = () => ZW.toNorm(p, o.get());
  const draw = () => { const v = o.get(), x = ZW.toNorm(p, v); el.style.setProperty('--x', x.toFixed(4)); val.textContent = fmt(p, v); el.setAttribute('aria-valuenow', Math.round(x * 100)); el.setAttribute('aria-valuetext', fmt(p, v, true)); };
  const set = (x, live) => { if (mid && Math.abs(x - mid) < 0.018) x = mid; const v = ZW.fromNorm(p, x); if (v !== o.get()) o.set(v); draw(); if (live && o.show) o.show(p, o.get()); };
  const reset = o.base && (() => { o.set(o.base()); draw(); if (o.show) o.show(p, o.get()); });
  drag(el, 'y', () => bahn.clientHeight - 18, norm, set, reset, o.done); keys(el, norm, set, reset, p.steps ? 1 / (p.max - p.min) : 0.02); el.draw = draw; draw(); return el;
}

/* Waagerechter Zug */
export function pull(name, o) {
  const el = document.createElement('div'); el.className = 'zug'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', name); el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100');
  el.innerHTML = '<span></span><em></em><i></i>'; el.children[0].textContent = name; const val = el.children[1];
  const draw = () => { const x = o.get(); el.style.setProperty('--x', x.toFixed(4)); val.textContent = o.text(x); el.setAttribute('aria-valuenow', Math.round(x * 100)); el.setAttribute('aria-valuetext', o.text(x)); };
  const set = (x) => { o.set(x); draw(); }; const reset = () => set(o.base);
  drag(el, 'x', () => el.clientWidth - 12, o.get, set, reset); keys(el, o.get, set, reset); el.draw = draw; draw(); return el;
}

export function toggle(p, o) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = o.label || p.name; b.setAttribute('aria-label', o.say || p.name);
  const draw = () => b.setAttribute('aria-pressed', String(o.get() > 0.5)); b.onclick = () => { o.set(o.get() > 0.5 ? 0 : 1); draw(); if (o.show) o.show(p, o.get()); }; b.draw = draw; draw(); return b;
}
/* Auswahl per Tasten; items: [Wert, Text] */
export function choice(items, get, set, cls) {
  const box = document.createElement('div'); box.className = cls || 'wahl'; box.setAttribute('role', 'radiogroup');
  const draw = () => { for (const b of box.children) b.setAttribute('aria-checked', String(b._v === get())); };
  for (const [v, t] of items) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = t; b._v = v; b.onclick = () => { set(v); draw(); }; box.append(b); }
  box.draw = draw; draw(); return box;
}
