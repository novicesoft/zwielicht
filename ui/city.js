/* Die Stadt: Jeder Turm ist eine Spur, jede Etage eine Tonhöhe, jedes helle Fenster ein klingender Ton. */
const ZW = globalThis.ZW;
const rand = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
const C = { sky: ['#2c070d', '#5b141c', '#a5463f', '#e6a189'], far: '#8e3a38', mid: '#5a1a20', near: '#160407', dark: '#2b0a10', eis: [174, 240, 246], elf: [255, 232, 200], rauch: [240, 170, 150] };
/* Reihenfolge der Türme von links nach rechts, Breite und Höhe im Verhältnis */
const TOWERS = [
  ['bass', 1.15, 0.5, 'flat'], ['pad', 1.2, 0.72, 'step'], ['choir', 0.8, 0.6, 'dome'], ['brass', 1.25, 0.94, 'mast'], ['live', 1.1, 0.8, 'slant'],
  ['lead', 0.72, 1, 'needle'], ['keys', 1.05, 0.66, 'flat'], ['bell', 0.8, 0.86, 'mast'], ['seq', 1.1, 0.56, 'step'], ['perc', 1.05, 0.42, 'flat'],
];

export class City {
  constructor(cv, tap) {
    this.cv = cv; this.g = cv.getContext('2d', { alpha: false }); this.bg = document.createElement('canvas'); this.t = []; this.on = false; this.flash = 0; this.beat = 0; this.rain = 0.35; this.last = 0; this.names = false;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const r = rand(77); this.drops = Array.from({ length: 90 }, () => [r(), r(), 0.5 + r() * 0.5]);
    new ResizeObserver(() => { this.size(); this.draw(0); }).observe(cv);
    cv.addEventListener('click', (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left; let best = null; for (const t of this.t) if (x >= t.x && x <= t.x + t.w) best = t; if (best) tap(best.part); });
  }
  size() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; this.W = w; this.H = h; this.dpr = dpr;
    for (const c of [this.cv, this.bg]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } this.paint();
  }
  /* Unterkante der Stadt: über der Bedienleiste, im Querformat ganz unten */
  floor(px) { if (this.base !== px) { this.base = px; if (this.W) { this.paint(); this.draw(0); } } }
  paint() {
    const g = this.bg.getContext('2d'), { W, H, dpr } = this, r = rand(4242), base = Math.min(H, this.base || H); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = g.createLinearGradient(0, 0, 0, base); s.addColorStop(0, C.sky[0]); s.addColorStop(0.42, C.sky[1]); s.addColorStop(0.8, C.sky[2]); s.addColorStop(1, C.sky[3]); g.fillStyle = s; g.fillRect(0, 0, W, H);
    const span = this.span || W, layer = (col, lo, hi, wmin, wmax) => { g.fillStyle = col; let x = -10; while (x < W) { const w = wmin + r() * (wmax - wmin), h = base * (lo + r() * (hi - lo)); g.fillRect(x, base - h, w, h + 4); if (r() < 0.3) g.fillRect(x + w * 0.45, base - h - 14 * r() - 5, 1.5, 24); if (r() < 0.35) g.fillRect(x + w * 0.2, base - h - 6, w * 0.4, 8); x += w * (0.8 + r() * 0.35); } };
    layer(C.far, 0.2, 0.46, 12, 30); layer(C.mid, 0.14, 0.38, 18, 40);
    const sum = TOWERS.reduce((a, t) => a + t[1], 0), gap = Math.max(2, span * 0.006), pad = Math.max(4, span * 0.012), unit = (span - 2 * pad - gap * (TOWERS.length - 1)) / sum, top = base * (this.sky || 0.7); let x = pad; this.t = [];
    for (const [id, wd, hg, roof] of TOWERS) {
      const w = unit * wd, h = Math.max(41, top * hg), y = base - h; g.fillStyle = C.near; g.fillRect(x, y, w, H - y);
      if (roof === 'step') { g.fillRect(x + w * 0.2, y - 9, w * 0.6, 10); g.fillRect(x + w * 0.36, y - 16, w * 0.28, 8); } else if (roof === 'mast') { g.fillRect(x + w * 0.3, y - 7, w * 0.4, 8); g.fillRect(x + w / 2 - 1, y - 34, 2, 36); } else if (roof === 'needle') { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + w / 2, y - 24); g.lineTo(x + w, y + 1); g.fill(); g.fillRect(x + w / 2 - 0.75, y - 42, 1.5, 24); } else if (roof === 'dome') { g.beginPath(); g.ellipse(x + w / 2, y + 1, w / 2, w * 0.38, 0, Math.PI, 0); g.fill(); } else if (roof === 'slant') { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x, y - w * 0.42); g.lineTo(x + w, y + 1); g.fill(); }
      const cols = Math.max(3, Math.min(7, Math.round(w / 8))), cw = (w - 6) / cols, foot = 24, room = Math.max(6, h - foot - 6), rows = Math.max(1, Math.min(30, Math.floor(room / 9))), rh = room / rows; g.fillStyle = C.dark;
      for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) g.fillRect(x + 3 + b * cw + 1, y + 6 + a * rh + 1, cw - 2, Math.max(2, rh - 3));
      const part = ZW.PART[id]; this.t.push({ id, part, x, w, y, h, cols, cw, rows, rh, lit: new Float32Array(rows * cols) }); g.fillStyle = 'rgb(229,167,151)'; g.font = `600 ${Math.min(14, Math.max(11, w / 2.9))}px 'Sofia Sans Extra Condensed',sans-serif`; g.textAlign = 'center'; g.fillText(ZW.PARTS[part].name, x + w / 2, base - 8, w - 1); x += w + gap;
    }
    this.by = []; for (const t of this.t) this.by[t.part] = t;
  }
  /* vs: [Spur, Ton, Stärke] je klingender Stimme */
  voices(vs) {
    for (let i = 0; i < vs.length; i += 3) { const t = this.by && this.by[vs[i]]; if (!t) continue; const n = vs[i + 1], lo = t.id === 'bass' ? 24 : t.id === 'seq' ? 32 : 43, hi = t.id === 'bass' ? 52 : t.id === 'seq' ? 74 : t.id === 'bell' ? 98 : 90, f = Math.min(0.999, Math.max(0, (n - lo) / (hi - lo))), row = t.rows - 1 - ((f * t.rows) | 0), c = (n * 7 + ((n / 12) | 0) * 3) % t.cols, k = row * t.cols + c, v = Math.min(1, 0.25 + 0.95 * vs[i + 2]); if (v > t.lit[k]) t.lit[k] = v; if (vs[i + 2] > 0.35) { const k2 = row * t.cols + ((c + 1) % t.cols); if (v * 0.8 > t.lit[k2]) t.lit[k2] = v * 0.8; } }
  }
  hit(type, v) { const t = this.by && this.by[ZW.PART.perc]; if (!t) return; const row = { boom: 0.95, timp: 0.75, drum: 0.6, hand: 0.6, slap: 0.45, snare: 0.4, tick: 0.2, hat: 0.1, shake: 0.12, metal: 0.3, swell: 0.05 }[type] || 0.5, a = Math.min(t.rows - 1, (row * t.rows) | 0); for (let c = 0; c < t.cols; c++) t.lit[a * t.cols + c] = Math.max(t.lit[a * t.cols + c], v); if (type === 'boom' || type === 'timp') this.beat = Math.max(this.beat, v * (type === 'boom' ? 0.8 : 0.45)); }
  run(on) { if (on === this.on) return; this.on = on; if (on) { const f = (now) => { if (!this.on) return; requestAnimationFrame(f); if (now - this.last < 31) return; const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.draw(dt); }; requestAnimationFrame(f); } }
  draw(dt) {
    const g = this.g, { W, H, dpr } = this; if (!W) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.bg, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); const base = Math.min(H, this.base || H);
    if (this.beat > 0.01) { const y = base * 0.35, q = g.createLinearGradient(0, y, 0, base); q.addColorStop(0, 'rgba(255,196,170,0)'); q.addColorStop(1, `rgba(255,196,170,${(this.beat * 0.3).toFixed(3)})`); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(0, y, W, base - y); g.globalCompositeOperation = 'source-over'; this.beat *= Math.exp(-dt * 3.2); for (const t of this.t) { g.fillStyle = C.near; } }
    if (this.flash > 0.01 && !this.calm) { g.fillStyle = `rgba(255,226,214,${(this.flash * 0.3).toFixed(3)})`; g.fillRect(0, 0, W, base); this.flash *= Math.exp(-dt * 7); }
    const k = Math.exp(-dt * 5.5);
    for (const t of this.t) { const col = t.id === 'live' ? C.eis : t.id === 'pad' || t.id === 'choir' ? C.rauch : C.elf; if (this.beat > 0.02 || (this.flash > 0.02 && !this.calm)) { g.fillStyle = C.near; g.fillRect(t.x, t.y, t.w, base - t.y); g.drawImage(this.bg, t.x * dpr, t.y * dpr, t.w * dpr, (base - t.y) * dpr, t.x, t.y, t.w, base - t.y); } for (let i = 0; i < t.lit.length; i++) { const v = t.lit[i]; if (v < 0.03) continue; t.lit[i] = v * k; const a = (i / t.cols) | 0, b = i % t.cols; g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${v.toFixed(2)})`; g.fillRect(t.x + 3 + b * t.cw + 0.5, t.y + 6 + a * t.rh + 0.5, t.cw - 1, Math.max(3, t.rh - 2)); } }
    if (this.rain > 0.01 && !this.calm) { const n = Math.min(this.drops.length, (this.rain * 110) | 0); g.strokeStyle = 'rgba(255,226,214,0.2)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < n; i++) { const d = this.drops[i]; d[1] += dt * (1.1 + d[2]); if (d[1] > 1.05) { d[1] = -0.08; d[0] = (d[0] * 7.13 + 0.317) % 1; } const x = d[0] * (W + 30) - d[1] * 12, y = d[1] * H, l = 10 + d[2] * 16; g.moveTo(x, y); g.lineTo(x - l * 0.07, y + l); } g.stroke(); }
  }
}
