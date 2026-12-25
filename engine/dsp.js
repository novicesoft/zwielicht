/* Zwielicht – Bausteine der Klangerzeugung: Rauschen, Halbband-Filter, Chorus, Stimmformung,
 * Ringmodulator, Echo, Hall, Atmosphäre, Ausgang. Alles arbeitet in Blöcken zu 128 Samples
 * und legt im Betrieb keine Objekte an, damit der Audio-Thread nie auf den Garbage Collector wartet. */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});
  const BLOCK = (ZW.BLOCK = 128);
  const TAU = Math.PI * 2;

  /* Schnelle Sinusnäherung für x in [0,1), Fehler unter 0,1 % */
  const sin1 = (ZW.sin1 = (x) => {
    x = x * 2 - 1;
    let y = -4 * x * (1 - (x < 0 ? -x : x));
    return 0.225 * (y * (y < 0 ? -y : y) - y) + y;
  });

  /* Kleiner reproduzierbarer Zufall für den Komponisten */
  ZW.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  ZW.hash = (...xs) => {
    let h = 2166136261;
    for (const x of xs) {
      const s = String(x);
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 124; h = Math.imul(h, 16777619);
    }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return h >>> 0;
  };

  const flush = (x) => (x < 1e-18 && x > -1e-18 ? 0 : x);

  /* Halbband-Dezimierer: zwei Ketten aus je drei Allpässen, rund 70 dB Sperrdämpfung */
  class Halfband {
    constructor() { this.s = new Float64Array(12); }
    run(src, dst, n) {
      const s = this.s;
      const a0 = 0.1271414136264853, a1 = 0.6528245886369117, a2 = 0.9176942834328115;
      const b0 = 0.40056789819445626, b1 = 0.8204163891923343, b2 = 0.9763114515836773;
      let x0 = s[0], y0 = s[1], y1 = s[2], y2 = s[3], u0 = s[4], v0 = s[5], v1 = s[6], v2 = s[7];
      for (let i = 0, j = 0; i < n; i++, j += 2) {
        const e = src[j], o = src[j + 1];
        const p0 = x0 + a0 * (o - y0); x0 = o;
        const p1 = y0 + a1 * (p0 - y1); y0 = p0;
        const p2 = y1 + a2 * (p1 - y2); y1 = p1; y2 = p2;
        const q0 = u0 + b0 * (e - v0); u0 = e;
        const q1 = v0 + b1 * (q0 - v1); v0 = q0;
        const q2 = v1 + b2 * (q1 - v2); v1 = q1; v2 = q2;
        dst[i] = 0.5 * (p2 + q2);
      }
      s[0] = flush(x0); s[1] = flush(y0); s[2] = flush(y1); s[3] = flush(y2);
      s[4] = flush(u0); s[5] = flush(v0); s[6] = flush(v1); s[7] = flush(v2);
    }
  }

  /* Chorus / Ensemble / Tremolo, dem Eimerkettenspeicher nachempfunden */
  class Chorus {
    constructor(fs) {
      this.fs = fs; this.n = 4096; this.mask = 4095; this.buf = new Float32Array(4096); this.w = 0;
      this.p = 0; this.p2 = 0; this.lp = 0; this.on = 0;
    }
    run(L, R, type, speed, depth, n) {
      const buf = this.buf, mask = this.mask, fs = this.fs;
      let w = this.w, p = this.p, p2 = this.p2, lp = this.lp;
      const target = type > 0 ? 1 : 0;
      let on = this.on; const dOn = (target - on) / n;
      const t = type || this.last || 1; if (type) this.last = type;
      const inc = speed / fs;
      if (t === 3) {
        for (let i = 0; i < n; i++) {
          on += dOn; p += inc; if (p >= 1) p -= 1;
          let q = p + 0.35; if (q >= 1) q -= 1;
          const d = depth * 0.5 * on;
          L[i] *= 1 - d + d * sin1(p); R[i] *= 1 - d + d * sin1(q);
        }
      } else {
        const ens = t === 2;
        const base = (ens ? 0.0105 : 0.0068) * fs, m1 = (ens ? 0.0015 : 0.0034) * depth * fs, m2 = ens ? 0.00018 * depth * fs : 0;
        const inc2 = (ens ? speed * 9.3 : 0) / fs, k = Math.min(0.9, (7800 / fs) * 3.2);
        for (let i = 0; i < n; i++) {
          on += dOn;
          lp += k * ((L[i] + R[i]) * 0.5 - lp); buf[w] = lp;
          p += inc; if (p >= 1) p -= 1;
          p2 += inc2; if (p2 >= 1) p2 -= 1;
          let q = p + 0.3333; if (q >= 1) q -= 1;
          let r = p + 0.6667; if (r >= 1) r -= 1;
          let q2 = p2 + 0.3333; if (q2 >= 1) q2 -= 1;
          let r2 = p2 + 0.6667; if (r2 >= 1) r2 -= 1;
          let d = base + m1 * sin1(p) + m2 * sin1(p2), di = d | 0, f = d - di;
          const a = buf[(w - di) & mask] * (1 - f) + buf[(w - di - 1) & mask] * f;
          d = base * (ens ? 1.37 : 1) + m1 * sin1(q) + m2 * sin1(q2); di = d | 0; f = d - di;
          const b = buf[(w - di) & mask] * (1 - f) + buf[(w - di - 1) & mask] * f;
          d = base * (ens ? 1.71 : 1) + m1 * sin1(r) + m2 * sin1(r2); di = d | 0; f = d - di;
          const c = buf[(w - di) & mask] * (1 - f) + buf[(w - di - 1) & mask] * f;
          const wetL = ens ? 0.6 * a + 0.38 * b : 0.85 * a;
          const wetR = ens ? 0.6 * c + 0.38 * b : 0.85 * c;
          const dry = ens ? 0.42 : 0.78, g = 1 + (dry - 1) * on;
          L[i] = L[i] * g + wetL * on; R[i] = R[i] * g + wetR * on;
          w = (w + 1) & mask;
        }
      }
      this.on = target; this.w = w; this.p = p; this.p2 = p2; this.lp = flush(lp);
    }
  }

  /* Vier Formanten hinter einer Stimme machen aus Sägezähnen einen Chor. Vokal: u – o – a – e */
  const VOW = [
    [325, 700, 2530, 3300, 1, 0.32, 0.05, 0.03],
    [430, 820, 2650, 3400, 1, 0.5, 0.09, 0.05],
    [720, 1180, 2750, 3700, 1, 0.62, 0.2, 0.1],
    [420, 1850, 2700, 3500, 1, 0.42, 0.3, 0.14],
  ];
  class Formant {
    constructor(fs) { this.fs = fs; this.z = new Float64Array(16); this.mix = 0; this.v = 0.5; }
    run(L, R, amt, vowel, n) {
      const z = this.z; this.v += (vowel - this.v) * 0.05;
      const pos = Math.min(2.999, Math.max(0, this.v * 3)), i0 = pos | 0, fr = pos - i0, A = VOW[i0], B = VOW[i0 + 1];
      const m0 = this.mix, dm = (amt - m0) / n; this.mix = amt;
      const tl = (ZW._fl = ZW._fl || new Float32Array(BLOCK)), tr = (ZW._fr = ZW._fr || new Float32Array(BLOCK));
      tl.fill(0); tr.fill(0);
      for (let k = 0; k < 4; k++) {
        const f = A[k] + (B[k] - A[k]) * fr, gain = (A[k + 4] + (B[k + 4] - A[k + 4]) * fr) * 2.6;
        const g = Math.tan((Math.PI * f) / this.fs), q = (k === 0 ? 170 : 130 + 70 * k) / f;
        const a1 = 1 / (1 + g * (g + q)), a2 = g * a1, a3 = g * a2, o = k * 4, kg = gain * q * 1.35;
        let s1 = z[o], s2 = z[o + 1], t1 = z[o + 2], t2 = z[o + 3];
        for (let i = 0; i < n; i++) {
          let v3 = L[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
          s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; tl[i] += v1 * kg;
          v3 = R[i] - t2; v1 = a1 * t1 + a2 * v3; v2 = t2 + a2 * t1 + a3 * v3;
          t1 = 2 * v1 - t1; t2 = 2 * v2 - t2; tr[i] += v1 * kg;
        }
        z[o] = flush(s1); z[o + 1] = flush(s2); z[o + 2] = flush(t1); z[o + 3] = flush(t2);
      }
      let m = m0;
      for (let i = 0; i < n; i++) { m += dm; L[i] += (tl[i] - L[i]) * m; R[i] += (tr[i] - R[i]) * m; }
    }
  }

  /* Ringmodulator mit eigener Hüllkurve auf dem Tempo, wie beim Vorbild einmal für alle Stimmen */
  class Ring {
    constructor(fs) { this.fs = fs; this.p = 0; this.e = 0; this.up = false; this.m = 0; }
    trig() { this.e = 0; this.up = true; }
    run(L, R, speed, depth, att, dec, amt, n) {
      const dt = n / this.fs;
      if (this.up) { this.e += dt / Math.max(att, 0.002); if (this.e >= 1) { this.e = 1; this.up = false; } }
      else this.e *= Math.exp(-dt / (dec * 0.4));
      const inc = Math.min(0.45, (speed * Math.pow(2, 5 * depth * this.e)) / this.fs);
      let p = this.p, m = this.m; const dm = (amt - m) / n;
      for (let i = 0; i < n; i++) {
        p += inc; if (p >= 1) p -= 1; m += dm;
        const g = 1 - m + m * 1.35 * sin1(p); L[i] *= g; R[i] *= g;
      }
      this.p = p; this.m = amt;
    }
  }

  /* Bandecho: Zeitwechsel gleiten wie bei einer Bandmaschine, die Schleife sättigt und wird dunkler */
  class Echo {
    constructor(fs) {
      this.fs = fs; const size = 1 << Math.ceil(Math.log2(fs * 2.3)); this.mask = size - 1;
      this.l = new Float32Array(size); this.r = new Float32Array(size); this.w = 0; this.d = 0.4 * fs;
      this.z = new Float64Array(6); this.p = 0; this.p2 = 0;
    }
    run(inL, inR, outL, outR, time, fb, tone, wow, pp, n) {
      const { l, r, mask, z, fs } = this; let w = this.w, d = this.d, p = this.p, p2 = this.p2;
      const target = Math.min(time, 2.1) * fs, kl = 1 - Math.exp((-TAU * tone) / fs), kh = 1 - Math.exp((-TAU * 130) / fs);
      let a = z[0], b = z[1], c = z[2], e = z[3];
      const cross = pp, stay = 1 - pp;
      for (let i = 0; i < n; i++) {
        d += (target - d) * 0.00012;
        p += 0.63 / fs; if (p >= 1) p -= 1; p2 += 5.7 / fs; if (p2 >= 1) p2 -= 1;
        const x = d + wow * fs * (0.0011 * sin1(p) + 0.00006 * sin1(p2)) + 2, xi = x | 0, f = x - xi;
        const tl = l[(w - xi) & mask] * (1 - f) + l[(w - xi - 1) & mask] * f;
        const tr = r[(w - xi) & mask] * (1 - f) + r[(w - xi - 1) & mask] * f;
        a += kl * (tl - a); b += kl * (tr - b); c += kh * (a - c); e += kh * (b - e);
        const yl = a - c, yr = b - e;
        const fl = (yl * stay + yr * cross) * fb, fr = (yr * stay + yl * cross) * fb;
        const mono = (inL[i] + inR[i]) * 0.5;
        const xl = inL[i] * stay + mono * cross + fl, xr = inR[i] * stay + fr;
        l[w] = xl / (1 + 0.18 * xl * xl) + 1e-20; r[w] = xr / (1 + 0.18 * xr * xr) + 1e-20;
        outL[i] = yl; outR[i] = yr;
        w = (w + 1) & mask;
      }
      this.w = w; this.d = d; this.p = p; this.p2 = p2;
      z[0] = flush(a); z[1] = flush(b); z[2] = flush(c); z[3] = flush(e);
    }
  }

  /* Großer Hall: Vorverzögerung, vier Diffusoren je Seite, sechzehn modulierte Laufzeiten mit Allpass in der
   * Schleife, Hadamard-Mischung. Nachhallzeit getrennt für Tiefen, Mitten und Höhen. Die Modulation
   * löst die Eigenresonanzen auf – das ist der Schimmer, den man von den frühen Digitalhallgeräten kennt. */
  const NL = 16;
  const LINES = [43.7, 47.9, 53.3, 58.1, 61.7, 67.3, 71.9, 76.3, 81.1, 86.9, 91.7, 97.3, 103.1, 109.3, 116.9, 124.7];
  const LOOPAP = [17.3, 9.7, 21.1, 13.1, 25.7, 11.3, 19.1, 15.7, 23.3, 10.3, 18.1, 14.3, 27.1, 12.1, 20.3, 16.1];
  const DIFL = [4.77, 3.59, 12.73, 9.31], DIFR = [5.03, 3.83, 11.9, 8.89];
  const APG = 0.42;
  class Hall {
    constructor(fs) {
      this.fs = fs;
      const buf = (ms) => new Float32Array(1 << Math.ceil(Math.log2((ms * fs) / 1000 + 200)));
      this.pre = [buf(220), buf(220)]; this.pw = 0;
      this.df = [DIFL.map((m) => buf(m * 1.7)), DIFR.map((m) => buf(m * 1.7))];
      this.ln = LINES.map((m) => buf(m * 1.7)); this.ap = LOOPAP.map((m) => buf(m * 1.7)); this.w = 0;
      this.t = LINES.map(() => new Float32Array(BLOCK)); this.x = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
      this.lo = new Float64Array(NL); this.hi = new Float64Array(NL); this.in = new Float64Array(4);
      this.ph = Float64Array.from(LINES, (_, i) => (i * 0.381966) % 1);
      this.rate = LINES.map((_, i) => 0.23 + 0.034 * ((i * 7) % 16));
      this.del = new Float64Array(NL).fill(-1); this.size = 1.1;
    }
    run(inL, inR, outL, outR, rt, size, predelay, high, bass, mod, n) {
      const fs = this.fs, ms = fs / 1000; this.size += (size - this.size) * 0.01; const sz = this.size;
      const kIn = 1 - Math.exp((-TAU * 9500) / fs), kHp = 1 - Math.exp((-TAU * 45) / fs);
      const pd = Math.max(1, Math.round(predelay * fs));
      for (let c = 0; c < 2; c++) {
        const src = c ? inR : inL, x = this.x[c], pre = this.pre[c], pm = pre.length - 1; let w = this.w, lp = this.in[c], hp = this.in[c + 2];
        for (let i = 0; i < n; i++) {
          pre[w & pm] = src[i]; lp += kIn * (pre[(w - pd) & pm] - lp); hp += kHp * (lp - hp); x[i] = lp - hp + 1e-20; w++;
        }
        this.in[c] = flush(lp); this.in[c + 2] = flush(hp);
        const D = c ? DIFR : DIFL;
        for (let k = 0; k < 4; k++) {
          const b = this.df[c][k], m = b.length - 1, d = Math.round(D[k] * ms * (0.6 + 0.4 * sz)), g = k < 2 ? 0.72 : 0.62; let q = this.w;
          for (let i = 0; i < n; i++) { const y = b[(q - d) & m], v = x[i] - g * y; b[q & m] = v; x[i] = y + g * v; q++; }
        }
      }
      const kLo = 1 - Math.exp((-TAU * 260) / fs), cosH = Math.cos((TAU * Math.min(high, fs * 0.42)) / fs);
      for (let k = 0; k < NL; k++) {
        const t = this.t[k], b = this.ln[k], m = b.length - 1;
        let p = this.ph[k] + (this.rate[k] * n) / fs; if (p >= 1) p -= 1; this.ph[k] = p;
        const goal = LINES[k] * ms * sz + sin1(p) * mod * 0.42 * ms;
        if (this.del[k] < 0) this.del[k] = goal;
        let d = this.del[k]; const dd = (goal - d) / n; this.del[k] = goal;
        const loop = (LINES[k] + LOOPAP[k]) * sz * 0.001;
        const gm = Math.pow(10, (-3 * loop) / rt), dl = Math.pow(10, (-3 * loop) / (rt * bass)) - gm;
        const G2 = gm * gm, A = 1 - G2, B = 1 - G2 * cosH, pole = A < 1e-6 ? 0 : (B - Math.sqrt(Math.max(0, B * B - A * A))) / A;
        let lo = this.lo[k], hi = this.hi[k], w = this.w;
        for (let i = 0; i < n; i++) {
          d += dd; const di = d | 0, f = d - di;
          const y0 = b[(w - di + 1) & m], y1 = b[(w - di) & m], y2 = b[(w - di - 1) & m], y3 = b[(w - di - 2) & m];
          const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
          const x = ((c3 * f + c2) * f + c1) * f + y1;
          lo += kLo * (x - lo);
          const y = x * gm + lo * dl; hi = y + pole * (hi - y);
          t[i] = hi; w++;
        }
        this.lo[k] = flush(lo); this.hi[k] = flush(hi);
        const ab = this.ap[k], am = ab.length - 1, ad = Math.round(LOOPAP[k] * ms * sz); w = this.w;
        for (let i = 0; i < n; i++) { const y = ab[(w - ad) & am], v = t[i] - APG * y; ab[w & am] = v; t[i] = y + APG * v; w++; }
      }
      const xl = this.x[0], xr = this.x[1];
      for (let i = 0; i < n; i++) { outL[i] = xl[i] * 0.1; outR[i] = xr[i] * 0.1; }
      for (let k = 0; k < NL; k++) {
        const t = this.t[k], a = k & 1 ? -0.3 : 0.3, b = k & 2 ? -0.3 : 0.3;
        for (let i = 0; i < n; i++) { outL[i] += t[i] * a; outR[i] += t[i] * b; }
      }
      for (let h = 1; h < NL; h <<= 1) for (let j = 0; j < NL; j += h << 1) for (let k = j; k < j + h; k++) {
        const u = this.t[k], v = this.t[k + h];
        for (let i = 0; i < n; i++) { const a = u[i], b = v[i]; u[i] = a + b; v[i] = a - b; }
      }
      for (let k = 0; k < NL; k++) {
        const t = this.t[k], b = this.ln[k], m = b.length - 1, x = k & 1 ? xr : xl, g = k & 4 ? -0.36 : 0.36; let w = this.w;
        for (let i = 0; i < n; i++) { b[w & m] = t[i] * 0.25 + x[i] * g; w++; }
      }
      this.w = (this.w + n) & 0xffffff;
    }
  }

  /* Regen, Wind, Donner, Stadtbrummen, Überflüge – alles synthetisch */
  class Weather {
    constructor(fs) {
      this.fs = fs; this.s = 7919; this.z = new Float64Array(40); this.lv = new Float64Array(5);
      this.drop = Array.from({ length: 10 }, () => ({ a: 0, p: 0, i: 0, k: 0, l: 0, r: 0 })); this.dn = 0;
      this.wa = 0; this.wt = 0.5; this.wn = 0; this.wf = 500;
      this.th = 0; this.te = 0; this.tg = 0; this.tn = fs * 14; this.tp = 0;
      this.fl = -1; this.fT = 9; this.fn = fs * 25; this.fp = 0; this.fq = 0; this.fdir = 1; this.fbase = 70;
      this.c = new Float64Array([0.1, 0.4, 0.7, 0.2]); this.flash = 0;
    }
    rnd() { this.s = (Math.imul(this.s, 1664525) + 1013904223) | 0; return this.s * 2.3283064365386963e-10 + 0.5; }
    thunder(g) { this.te = 1; this.th = 0; this.tg = 0.5 + 0.5 * (g === undefined ? this.rnd() : g); this.tp = this.rnd() * 0.8 - 0.4; this.flash = this.tg; }
    flyby() { this.fl = 0; this.fT = 7 + this.rnd() * 6; this.fdir = this.rnd() < 0.5 ? -1 : 1; this.fbase = 48 + this.rnd() * 55; }
    run(outL, outR, rain, wind, thunder, city, fly, vol, n) {
      const fs = this.fs, z = this.z, lv = this.lv, goal = this._g || (this._g = new Float64Array(5));
      goal[0] = rain * vol; goal[1] = wind * vol; goal[2] = thunder * vol; goal[3] = city * vol; goal[4] = fly * vol;
      for (let k = 0; k < 5; k++) lv[k] += (goal[k] - lv[k]) * 0.02;
      let s = this.s;
      if (lv[0] > 1e-4) {
        const g = lv[0] * lv[0], kh = 1 - Math.exp((-TAU * (520 + 500 * (1 - lv[0]))) / fs), kl = 1 - Math.exp((-TAU * (3600 + 4200 * lv[0])) / fs);
        let a = z[0], b = z[1], c = z[2], d = z[3], e = z[4], f = z[5];
        for (let i = 0; i < n; i++) {
          s = (Math.imul(s, 1664525) + 1013904223) | 0; const x = s * 4.656612873077393e-10;
          s = (Math.imul(s, 1664525) + 1013904223) | 0; const y = s * 4.656612873077393e-10;
          a += kl * (x + 0.45 * y - a); b += kl * (y - 0.45 * x - b); e += kl * (a - e); f += kl * (b - f); c += kh * (e - c); d += kh * (f - d);
          outL[i] += (e - c) * g * 0.085; outR[i] += (f - d) * g * 0.085;
        }
        z[0] = a; z[1] = b; z[2] = c; z[3] = d; z[4] = e; z[5] = f;
        this.s = s; this.dn -= n;
        while (this.dn <= 0) {
          const o = this.drop[(this.rnd() * 10) | 0], u = this.rnd();
          this.dn += (fs / (4 + 60 * lv[0])) * (0.2 + 1.6 * this.rnd());
          o.a = (0.02 + 0.09 * u * u * u) * lv[0]; o.i = (900 + 4200 * this.rnd() * this.rnd()) / fs; o.k = Math.exp(-1 / (fs * (0.0015 + 0.011 * this.rnd()))); o.p = 0;
          const pn = this.rnd(); o.l = Math.sqrt(1 - pn); o.r = Math.sqrt(pn);
        }
        for (const o of this.drop) if (o.a > 1e-5) {
          let a2 = o.a, p = o.p; const { i: inc, k, l, r } = o;
          for (let i = 0; i < n; i++) { p += inc; if (p >= 1) p -= 1; const y = sin1(p) * a2; a2 *= k; outL[i] += y * l; outR[i] += y * r; }
          o.a = a2; o.p = p;
        }
        s = this.s;
      }
      if (lv[1] > 1e-4) {
        if ((this.wn -= n) <= 0) { this.s = s; this.wn = fs * (1.5 + 3.5 * this.rnd()); this.wt = this.rnd(); s = this.s; }
        this.wa += (this.wt - this.wa) * 0.0016; this.wf = 240 + 620 * this.wa;
        const g = Math.tan((Math.PI * this.wf) / fs), q = 0.5, a1 = 1 / (1 + g * (g + q)), a2 = g * a1, a3 = g * a2, lev = lv[1] * lv[1] * (0.25 + 0.75 * this.wa) * 0.24;
        let s1 = z[8], s2 = z[9], t1 = z[10], t2 = z[11];
        for (let i = 0; i < n; i++) {
          s = (Math.imul(s, 1664525) + 1013904223) | 0; const x = s * 4.656612873077393e-10;
          s = (Math.imul(s, 1664525) + 1013904223) | 0; const y = s * 4.656612873077393e-10;
          let v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; outL[i] += v1 * lev;
          v3 = y - t2; v1 = a1 * t1 + a2 * v3; v2 = t2 + a2 * t1 + a3 * v3; t1 = 2 * v1 - t1; t2 = 2 * v2 - t2; outR[i] += v1 * lev;
        }
        z[8] = flush(s1); z[9] = flush(s2); z[10] = flush(t1); z[11] = flush(t2);
      }
      this.s = s;
      if (lv[2] > 1e-4) {
        if ((this.tn -= n) <= 0) { this.tn = fs * (22 + 60 * this.rnd()); this.thunder(); }
        if (this.te > 1e-4) {
          this.th += n / fs; const t = this.th;
          const env = this.te * (t < 0.05 ? t / 0.05 : 1); this.te *= Math.exp(-n / fs / 2.1);
          if (this.rnd() < 0.012 && t < 4) this.te = Math.min(1.1, this.te + 0.3 * this.rnd());
          const kl = 1 - Math.exp((-TAU * (70 + 520 * Math.exp(-t * 2.2) + 60 * this.te)) / fs), g = env * lv[2] * this.tg * 2.6;
          let a = z[12], b = z[13], c = z[14], d = z[15]; s = this.s; const pl = 1 - Math.max(0, this.tp), pr = 1 + Math.min(0, this.tp);
          for (let i = 0; i < n; i++) {
            s = (Math.imul(s, 1664525) + 1013904223) | 0; const x = s * 4.656612873077393e-10;
            s = (Math.imul(s, 1664525) + 1013904223) | 0; const y = s * 4.656612873077393e-10;
            a += kl * (x - a); b += kl * (a - b); c += kl * (x * 0.5 + y * 0.8 - c); d += kl * (c - d);
            outL[i] += b * g * pl; outR[i] += d * g * pr;
          }
          z[12] = a; z[13] = b; z[14] = c; z[15] = d; this.s = s;
        }
      }
      if (lv[3] > 1e-4) {
        const g = lv[3] * lv[3] * 0.1, kl = 1 - Math.exp((-TAU * 150) / fs), kn = 1 - Math.exp((-TAU * 330) / fs), c = this.c;
        let a = z[16], b = z[17], e = z[18], f = z[19], p0 = c[0], p1 = c[1], p2 = c[2], p3 = c[3]; s = this.s;
        for (let i = 0; i < n; i++) {
          p0 += 49.2 / fs; if (p0 >= 1) p0 -= 1; p1 += 49.55 / fs; if (p1 >= 1) p1 -= 1; p2 += 98.9 / fs; if (p2 >= 1) p2 -= 1; p3 += 0.071 / fs; if (p3 >= 1) p3 -= 1;
          s = (Math.imul(s, 1664525) + 1013904223) | 0; const x = s * 4.656612873077393e-10;
          a += kl * (p0 + 0.6 * p2 - 0.8 - a); b += kl * (p1 + 0.6 * p2 - 0.8 - b); e += kn * (x - e); f += kn * (e - f);
          const am = 0.75 + 0.25 * sin1(p3), nz = f * 5 * am; outL[i] += (a * 1.1 + nz) * g; outR[i] += (b * 1.1 + nz * 0.8 + e * 0.5) * g;
        }
        z[16] = a; z[17] = b; z[18] = e; z[19] = f; c[0] = p0; c[1] = p1; c[2] = p2; c[3] = p3; this.s = s;
      }
      if (lv[4] > 1e-4) {
        if (this.fl < 0 && (this.fn -= n) <= 0) { this.fn = fs * (28 + 60 * this.rnd()); this.flyby(); }
        if (this.fl >= 0) {
          const x = (this.fl += n / fs / this.fT) * 2 - 1;
          if (x >= 1) this.fl = -1;
          else {
            const dist = 1 / (1 + 14 * x * x), env = dist * (1 - x * x), dop = 1 - 0.16 * (x / Math.sqrt(0.05 + x * x));
            const f0 = (this.fbase * dop) / fs, kl = 1 - Math.exp((-TAU * (240 + 1500 * dist)) / fs), pan = 0.5 + 0.45 * this.fdir * x, gl = Math.sqrt(1 - pan) * env * lv[4] * 0.2, gr = Math.sqrt(pan) * env * lv[4] * 0.2;
            let p = this.fp, q = this.fq, a = z[20], b = z[21]; s = this.s;
            for (let i = 0; i < n; i++) {
              p += f0; if (p >= 1) p -= 1; q += f0 * 1.503; if (q >= 1) q -= 1;
              s = (Math.imul(s, 1664525) + 1013904223) | 0;
              a += kl * (p + q - 1 + s * 4.656612873077393e-10 * 0.7 - a); b += kl * (a - b); outL[i] += b * gl; outR[i] += b * gr;
            }
            this.fp = p; this.fq = q; z[20] = flush(a); z[21] = flush(b); this.s = s;
          }
        }
      }
    }
  }

  /* Ausgang: Tiefenschnitt, Klangwaage, Bandsättigung, Breite, Begrenzer mit kurzer Vorausschau */
  class Master {
    constructor(fs) {
      this.fs = fs; this.z = new Float64Array(12); this.g = 1; this.n = 32; this.v = 0;
      this.dl = new Float32Array(BLOCK + 32); this.dr = new Float32Array(BLOCK + 32); this.red = 0; this.peak = 0;
    }
    run(L, R, sat, tone, width, vol, n) {
      const fs = this.fs, z = this.z, kh = 1 - Math.exp((-TAU * 26) / fs), kt = 1 - Math.exp((-TAU * 900) / fs);
      const hiG = Math.pow(10, (tone * 7) / 20), loG = Math.pow(10, (-tone * 5) / 20), dr = 1 + sat * 1.6, mk = 1 / Math.pow(dr, 0.72), c = 0.1 + 0.25 * sat;
      let a = z[0], b = z[1], e = z[2], f = z[3], v = this.v; const vt = vol * vol * 1.65, wS = width;
      for (let i = 0; i < n; i++) {
        v += (vt - v) * 0.002;
        let x = L[i], y = R[i];
        a += kh * (x - a); b += kh * (y - b); x -= a; y -= b;
        e += kt * (x - e); f += kt * (y - f); x = e * loG + (x - e) * hiG; y = f * loG + (y - f) * hiG;
        const m = (x + y) * 0.5, s = (x - y) * 0.5 * wS; x = (m + s) * dr; y = (m - s) * dr;
        x = x / Math.sqrt(1 + c * x * x); y = y / Math.sqrt(1 + c * y * y);
        L[i] = x * mk * v; R[i] = y * mk * v;
      }
      z[0] = flush(a); z[1] = flush(b); z[2] = flush(e); z[3] = flush(f); this.v = v;
      const S = this.n, dl = this.dl, dR = this.dr, thr = 0.89; dl.set(L, S); dR.set(R, S);
      let g = this.g, pk = 0;
      const rel = 1 - Math.exp(-S / (fs * 0.16));
      for (let o = 0; o < n; o += S) {
        let p0 = 0, p1 = 0;
        for (let i = 0; i < S; i++) {
          const u = Math.max(Math.abs(dl[o + i]), Math.abs(dR[o + i])), w = Math.max(Math.abs(dl[o + S + i]), Math.abs(dR[o + S + i]));
          if (u > p0) p0 = u; if (w > p1) p1 = w;
        }
        let goal = g + (1 - g) * rel; if (p0 * goal > thr) goal = thr / p0; if (p1 * goal > thr) goal = thr / p1;
        const dg = (goal - g) / S;
        for (let i = 0; i < S; i++) { g += dg; const x = dl[o + i] * g, y = dR[o + i] * g; L[o + i] = x; R[o + i] = y; const q = Math.abs(x); if (q > pk) pk = q; }
        g = goal;
      }
      dl.copyWithin(0, n, n + S); dR.copyWithin(0, n, n + S);
      this.g = g; if (1 - g > this.red) this.red = 1 - g; if (pk > this.peak) this.peak = pk;
    }
  }

  Object.assign(ZW, { Halfband, Chorus, Formant, Ring, Echo, Hall, Weather, Master, flush });
})();
