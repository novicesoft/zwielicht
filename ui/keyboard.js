/* Tastatur mit polyphonem Druck und Ribbon.
 * Jeder Finger ist ein eigener Ton: Anschlagstärke aus der Höhe auf der Taste, Druck aus dem Hoch- oder
 * Runterschieben, Tonhöhe aus dem Seitwärtsschieben. */
const BLACK = new Set([1, 3, 6, 8, 10]);
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Keys {
  constructor(box, band, o) {
    this.box = box; this.band = band; this.o = o; this.fingers = new Map(); this.w = []; this.s = []; this.el = new Map(); this.base = 48; this.n = 10; this.id = 0; this.scale = null; this.chord = null; this.down = new Map();
    box.addEventListener('pointerdown', (e) => this.press(e)); box.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, (e) => this.lift(e));
    // Safari deutet mehrere Finger sonst als Textgeste
    for (const x of [box, band]) x.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.ribbon(band); new ResizeObserver(() => this.layout()).observe(box);
  }
  set(oct, n) { this.allUp(); this.base = 48 + 12 * oct; this.n = n; this.build(); }
  build() {
    this.box.textContent = ''; this.w = []; this.s = []; this.el.clear(); let k = this.base;
    for (let i = 0; i < this.n; k++) { const b = BLACK.has(mod(k, 12)), d = document.createElement('div'); d.className = b ? 's' : 'w'; if (!b) { this.w.push({ note: k, x: i }); i++; if (mod(k, 12) === 0) { const t = document.createElement('small'); t.textContent = 'C' + (k / 12 - 1); d.append(t); } } else if (i < this.n) this.s.push({ note: k, x: i }); this.el.set(k, d); this.box.append(d); }
    const W = 100 / this.n, off = { 1: -0.62, 3: -0.38, 6: -0.65, 8: -0.5, 10: -0.35 }, bw = 0.62;
    for (const q of this.w) { const d = this.el.get(q.note); d.style.left = q.x * W + '%'; d.style.width = W + '%'; }
    for (const q of this.s) { q.l = q.x + (off[mod(q.note, 12)] - 0.5) * bw + 0; q.l = q.x - bw / 2 + { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 }[mod(q.note, 12)]; const d = this.el.get(q.note); d.style.left = q.l * W + '%'; d.style.width = bw * W + '%'; }
    this.layout(); this.marks();
  }
  layout() { this.rect = this.box.getBoundingClientRect(); this.W = this.rect.width / this.n; this.H = this.rect.height; }
  hit(x, y) {
    const r = this.rect, u = (x - r.left) / this.W, v = y - r.top; if (u < 0 || u >= this.n) return null;
    if (v < this.H * 0.6) for (const q of this.s) if (u >= q.l - 0.03 && u < q.l + 0.65) return { note: q.note, y: clamp(v / (this.H * 0.6), 0, 1) };
    return { note: this.w[Math.min(this.n - 1, Math.floor(u))].note, y: clamp(v / this.H, 0, 1) };
  }
  /* Tonhöhe unter dem Finger; in der Tastenmitte rastet sie ein, dazwischen gleitet sie */
  pitchAt(x) {
    const u = clamp((x - this.rect.left) / this.W - 0.5, -0.5, this.n - 0.5), i = Math.floor(u), f = u - i, a = this.white(i), b = this.white(i + 1), t = clamp((f - 0.22) / 0.56, 0, 1); return a + (b - a) * t * t * (3 - 2 * t);
  }
  white(i) { if (i < 0) return this.base - 1; if (i >= this.n) return this.w[this.n - 1].note + (BLACK.has(mod(this.w[this.n - 1].note + 1, 12)) ? 2 : 1); return this.w[i].note; }
  press(e) {
    if (e.button && e.pointerType === 'mouse') return; e.preventDefault(); this.layout(); const h = this.hit(e.clientX, e.clientY); if (!h) return; try { this.box.setPointerCapture(e.pointerId); } catch (x) { /* ohne geht es auch */ }
    const f = { x: e.clientX, y: e.clientY, key: h.note, v: clamp(0.34 + 0.7 * h.y, 0.3, 1), ids: [], p: 0, b: 0 }; this.fingers.set(e.pointerId, f); this.sound(f, h.note);
  }
  sound(f, key) { f.key = key; f.ids = this.o.notes(key).map((n) => { const k = 'f' + ++this.id; this.o.on(n, f.v, k); return k; }); f.start = key; f.lit = key; this.light(key, 1); }
  move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return; e.preventDefault();
    const dx = e.clientX - f.x, dy = Math.abs(e.clientY - f.y), mode = this.o.slide(); let force = 0; if (e.pointerType === 'touch' && e.pressure > 0.02 && e.pressure < 1 && e.pressure !== 0.5) force = clamp((e.pressure - 0.3) / 0.5, 0, 1);
    const p = Math.max(force, clamp((dy - 7) / Math.max(56, this.H * 0.42), 0, 1)); if (Math.abs(p - f.p) > 0.012 || (p === 0 && f.p)) { f.p = p; for (const k of f.ids) this.o.press(k, p); const d = this.el.get(f.lit); if (d) d.style.setProperty('--p', p.toFixed(3)); }
    if (mode === 'gliss') { const h = this.hit(clamp(e.clientX, this.rect.left, this.rect.right - 1), clamp(e.clientY, this.rect.top, this.rect.bottom - 1)); if (h && h.note !== f.key) { this.quiet(f); this.sound(f, h.note); f.y = e.clientY; f.p = 0; } return; }
    if (mode === 'gleiten') { const a = Math.abs(dx), dead = this.W * 0.38; let b = 0; if (a > dead || f.b) { b = this.pitchAt(e.clientX) - f.start; const k = clamp((a - dead * 0.6) / (this.W * 0.3), 0, 1); b *= k; if (this.o.snap() && this.scale) { let q = Math.round(f.start + b); for (let i = 0; i < 6 && !this.scale.has(mod(q, 12)); i++) q += b > 0 ? 1 : -1; b = q - f.start; } } if (Math.abs(b - f.b) > 0.004) { f.b = b; for (const k of f.ids) this.o.bend(k, b); const n = Math.round(f.start + b); if (n !== f.lit && this.el.has(n)) { this.light(f.lit, -1); this.light(n, 1); f.lit = n; } } }
  }
  quiet(f) { for (const k of f.ids) this.o.off(k); this.light(f.lit, -1); f.ids = []; }
  lift(e) { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); this.quiet(f); }
  allUp() { for (const f of this.fingers.values()) this.quiet(f); this.fingers.clear(); this.down.clear(); }
  light(n, d) { const el = this.el.get(n); if (!el) return; const c = (this.down.get(n) || 0) + d; this.down.set(n, c); el.classList.toggle('an', c > 0); if (c <= 0) el.style.removeProperty('--p'); }
  marks(scale, chord) {
    if (scale !== undefined) { this.scale = scale ? new Set(scale) : null; this.chord = chord ? new Set(chord) : null; }
    this.box.classList.toggle('leiter', !!this.scale); this.box.classList.toggle('zwang', !!this.scale && this.o.snap());
    for (const [n, d] of this.el) { const p = mod(n, 12); d.classList.toggle('t', !!this.scale && this.scale.has(p)); d.classList.toggle('c', !!this.chord && this.chord.has(p)); }
  }
  ribbon(band) {
    const bar = band.querySelector('i'); let id = null, x0 = 0, w = 1, l = 0;
    const draw = (x) => { const a = (x0 - l) / w, b = clamp((x - l) / w, 0, 1); bar.style.transform = `translateX(${Math.min(a, b) * 100}%) scaleX(${Math.max(0.012, Math.abs(b - a))})`; };
    const say = (v) => { this.o.ribbon(v); band.setAttribute('aria-valuenow', Math.round(v * 100)); };
    band.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; try { band.setPointerCapture(id); } catch (x) { /* egal */ } const r = band.getBoundingClientRect(); w = r.width; l = r.left; x0 = e.clientX; draw(x0); e.preventDefault(); });
    band.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; draw(e.clientX); say(clamp((e.clientX - x0) / (w * 0.5), -1, 1)); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; bar.style.transform = 'scaleX(0)'; say(0); }; band.addEventListener('pointerup', end); band.addEventListener('pointercancel', end);
    band.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key]; if (d) { say(d); e.preventDefault(); } }); band.addEventListener('keyup', () => say(0));
  }
}

/* Rechnertastatur: Reihe A–Ä spielt ab dem linken C, für die Arbeit am Rechner */
const PC = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17 };
export function typing(keys) {
  const held = new Map(), free = (e) => e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]');
  addEventListener('keydown', (e) => { const n = PC[e.code]; if (n === undefined || free(e)) return; e.preventDefault(); if (e.repeat || held.has(e.code)) return; const f = { v: e.shiftKey ? 0.95 : 0.7, ids: [], b: 0, p: 0 }; keys.sound(f, keys.base + n); held.set(e.code, f); });
  addEventListener('keyup', (e) => { const f = held.get(e.code); if (f) { held.delete(e.code); keys.quiet(f); } }); addEventListener('blur', () => { for (const f of held.values()) keys.quiet(f); held.clear(); });
}
