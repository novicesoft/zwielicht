/* Zwielicht – Stimmen
 *
 * Zweikanal-Stimme (Aufbau nach dem Vorbild von 1977): je Kanal ein VCO mit Säge, Rechteck und Rauschen,
 * danach Hochpass und Tiefpass in Reihe (beide 12 dB, beide mit Resonanz), dann der VCA. Der Sinus geht am
 * Filter vorbei direkt in den VCA. Die Filter-Hüllkurve startet unter dem eingestellten Wert (IL), steigt
 * darüber hinaus (AL), fällt auf den Reglerwert und kehrt beim Loslassen zu IL zurück.
 *
 * Dazu zwei Helfer: eine FM-Stimme für Tines, Klavier und Glocken und eine Schlagstimme für Pauken und Metall.
 */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});
  const { sin1, flush, PI, FEET_RATIO } = ZW;
  const OS = (ZW.OS = 2); // Überabtastung der Stimmen
  const CH = (ZW.CHUNK = 16); // so oft (in Samples) werden Hüllkurven und Modulation neu berechnet
  const N = CH * OS;
  const LN2 = Math.LN2;
  const exp2 = (x) => Math.exp(x * LN2);

  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed * 2.3283064365386963e-10 + 0.5; };

  class Layer {
    constructor() {
      this.ph = 0; this.inc = 0;
      this.h1 = 0; this.h2 = 0; this.l1 = 0; this.l2 = 0; // Filterspeicher
      this.gh = 0; this.gl = 0; this.kh = 1; this.kl = 1;
      this.e = 0; this.st = 0; // Lautstärke-Hüllkurve: 1 Attack, 2 Decay/Sustain, 3 Release
      this.f = 0; this.fs = 0; this.f0 = 0;
      this.pw = 0.5; this.amp = 0; this.sv = 0; this.nv = 0;
      this.tune = 0; this.drift = 0; this.cut = 0; this.tim = 1; this.pwp = 0;
    }
  }

  class Voice {
    constructor() {
      this.active = false; this.part = 0; this.model = 0; this.note = 60; this.key = -1; this.vel = 0.7; this.gate = false;
      this.born = 0; this.age = 0; this.dur = 0; this.pitch = 60; this.target = 60;
      this.press = 0; this.pressT = 0; this.bend = 0; this.bendT = 0; this.ib = 0;
      this.fade = 1; this.kill = false; this.side = 1; this.spread = 0; this.loud = 0; this.uni = 0;
      this.L = [new Layer(), new Layer()];
      // Spielgesten des Komponisten: Schwellen, Anschleifen, Abfallen
      this.gs = 0; this.gt = 1; this.gv = 0; this.gvd = 0.5; this.sc = 0; this.sct = 0.15; this.fl = 0; this.flt = 0.5; this.gdur = 0;
      this.vib = 0; this.vibp = 0;
      // FM
      this.p1 = 0; this.p2 = 0; this.p3 = 0; this.p4 = 0; this.ea = 0; this.e1 = 0; this.e2 = 0; this.fst = 0; this.gL = 0; this.gR = 0; this.x1 = 0; this.x2 = 0;
    }

    start(part, model, note, vel, legato) {
      const fresh = !this.active || !legato;
      this.active = true; this.part = part; this.model = model; this.note = note; this.vel = vel; this.gate = true; this.kill = false;
      this.target = note; this.dur = 0;
      if (!fresh) return;
      this.age = 0; this.fade = 1; this.press = 0; this.pressT = 0; this.bend = 0; this.bendT = 0; this.ib = 1; this.pitch = note; this.loud = 1;
      this.gs = 0; this.gv = 0; this.sc = 0; this.fl = 0; this.gdur = 0; this.vib = 0; this.vibp = rnd();
      for (const l of this.L) {
        l.ph = rnd(); l.inc = 0; l.h1 = l.h2 = l.l1 = l.l2 = 0; l.gh = 0; l.gl = 0; l.e = 0; l.st = 1; l.fs = 1; l.f = 0; l.f0 = 1; l.amp = 0; l.sv = 0; l.nv = 0;
        l.tune = rnd() * 2 - 1; l.drift = rnd() * 2 - 1; l.cut = rnd() * 2 - 1; l.tim = rnd() * 2 - 1; l.pwp = rnd() - 0.5;
      }
      this.p1 = this.p2 = this.p3 = this.p4 = 0; this.ea = 0; this.e1 = 1; this.e2 = 1; this.fst = 1; this.gL = this.gR = 0; this.x1 = this.x2 = 0;
    }
    release() { if (!this.gate) return; this.gate = false; for (const l of this.L) { l.st = 3; l.fs = 3; } this.fst = 3; this.dur = 0; }
  }

  /* Tonhöhe, Druck und Gesten: gemeinsam für beide Modelle. Liefert die Tonhöhe in Halbtönen. */
  function pitchOf(v, part, P, dt) {
    v.age += dt; v.dur += dt;
    const por = P[PI.por];
    if (por > 0.002) {
      v.pitch += (v.target - v.pitch) * (1 - Math.exp(-dt / (por * 0.36)));
      if (Math.abs(v.target - v.pitch) < 0.004) v.pitch = v.target;
    } else v.pitch = v.target;
    let p = P[PI.pgl] > 0.5 && v.pitch !== v.target ? Math.round(v.pitch) : v.pitch;
    // Druck: aus Fingerbewegung oder aus der Geste des Komponisten
    let goal = v.pressT;
    if (v.gs > 0) {
      const t = v.age, up = Math.min(1, t / v.gt), s = up * up * (3 - 2 * up);
      const left = v.gdur > 0 ? v.gdur - t : 9, dn = left < 0.8 ? Math.max(0.35, left / 0.8) : 1;
      goal += v.gs * s * (v.gate ? dn : 0.3);
    }
    v.press += (Math.min(1, goal) - v.press) * (1 - Math.exp(-dt / 0.035));
    v.bend += (v.bendT - v.bend) * (1 - Math.exp(-dt / 0.012));
    if (v.sc !== 0) p += v.sc * Math.exp(-v.age / (v.sct * 0.4));
    if (v.fl !== 0 && v.gdur > 0) { const u = (v.age - (v.gdur - v.flt)) / v.flt; if (u > 0) p += v.fl * Math.min(1.6, u) * Math.min(1.6, u); }
    if (v.gv > 0) {
      const on = Math.max(0, Math.min(1, (v.age - v.gvd) / 0.7)); v.vibp += dt * (5.1 + 0.5 * v.L[0].drift); if (v.vibp >= 1) v.vibp -= 1;
      p += v.gv * on * sin1(v.vibp);
    }
    const tp = P[PI.tpb];
    if (tp !== 0 && v.ib > 0.001) { p += tp * Math.abs(tp) * 12 * v.vel * v.ib; v.ib *= Math.exp(-dt / 0.055); }
    return p + v.bend + part.bend + 12 * P[PI.oct];
  }

  /* Eine Zweikanal-Stimme für CH Samples rechnen und auf den Bus der Spur addieren */
  function renderDual(v, part, P, fs, bL, bR, o) {
    const dt = CH / fs, fo = fs * OS, chn = ZW.CHN;
    const p = pitchOf(v, part, P, dt), age = P[PI.age], press = v.press, lfo = part.lfo;
    const vibr = lfo * (12 * P[PI.lvo] + 1.3 * P[PI.alv] * press);
    const base = 440 * exp2((p + vibr - 69) / 12);
    const kd = (v.note - 60) / 24, low = kd < 0 ? -kd : 0, high = kd > 0 ? kd : 0;
    const octAll = 3 * P[PI.bri] + 2.2 * part.mBri + 1.6 * (P[PI.kbl] * low + P[PI.kbh] * high) + lfo * (4 * P[PI.lvf] + 3 * P[PI.alf] * press) + (P[PI.kt] * (p - 60)) / 12;
    const trem = 1 - P[PI.lva] * (0.5 - 0.5 * lfo);
    const kl = exp2(2 * (P[PI.kll] * low + P[PI.klh] * high));
    const mix = P[PI.mix], drv = P[PI.drv], dg = 0.55 + 2.6 * drv * drv + 0.5 * drv, mk = 1 / Math.pow(dg, 0.55);
    const fade0 = v.fade; if (v.kill) { v.fade -= 0.17; if (v.fade <= 0) { v.fade = 0; v.active = false; } }
    let loud = 0;
    for (let c = 0; c < 2; c++) {
      const l = v.L[c], q = c * chn, g = c ? Math.min(1, 2 * mix) : Math.min(1, 2 - 2 * mix);
      const T = 1 + 0.12 * age * l.tim;
      // Lautstärke-Hüllkurve
      const S = P[q + 20];
      if (l.st === 1) { l.e += (1.28 - l.e) * (1 - Math.exp((-dt * 1.52) / (P[q + 18] * T))); if (l.e >= 1) { l.e = 1; l.st = 2; } }
      else if (l.st === 2) l.e += (S - l.e) * (1 - Math.exp((-dt * 3) / (P[q + 19] * T)));
      else l.e *= Math.exp((-dt * 3.4) / (P[q + 21] * T));
      // Filter-Hüllkurve
      const IL = P[q + 11], AL = P[q + 12];
      if (l.f0) { l.f = -IL; l.f0 = 0; }
      if (l.fs === 1) { l.f += (AL + 0.25 * (AL + IL) + 0.02 - l.f) * (1 - Math.exp((-dt * 1.6) / (P[q + 13] * T))); if (l.f >= AL) { l.f = AL; l.fs = 2; } }
      else if (l.fs === 2) l.f += (0 - l.f) * (1 - Math.exp((-dt * 3) / (P[q + 14] * T)));
      else l.f += (-IL - l.f) * (1 - Math.exp((-dt * 3) / (P[q + 15] * T)));
      const amp0 = l.amp * fade0;
      const ve = v.vel, iv = P[q + 24];
      l.amp = l.e * P[q + 22] * (1 - iv + iv * ve * (0.55 + 0.72 * ve)) * (1 + 1.1 * P[q + 26] * press) * trem * kl * g * part.uniG;
      const amp1 = l.amp * v.fade;
      if (amp0 < 1e-5 && amp1 < 1e-5) { if (l.st === 3 || S < 1e-4) { if (l.e > loud) loud = l.e * (l.st === 3 ? 1 : l.e > 1e-4 ? 1 : 0); continue; } }
      const le = l.st === 3 || (l.st === 2 && S < 1e-3) ? amp1 : 1; if (le > loud) loud = le;
      // Tonhöhe des Kanals: Fußlage, Verstimmung, Trimmfehler der Stimme, langsame Drift
      l.drift += (rnd() * 2 - 1) * 0.03 - l.drift * 0.0006;
      const cents = age * (6.5 * l.tune + 3 * l.drift) + (c ? P[PI.det] : 0) + v.uni * (c ? -1 : 1);
      let inc1 = (base * FEET_RATIO[P[q] | 0] * exp2(cents / 1200)) / fo; if (inc1 > 0.45) inc1 = 0.45;
      const inc0 = l.inc || inc1, dinc = (inc1 - inc0) / N; l.inc = inc1;
      // Filter
      const oct = 5 * l.f + octAll + 3.4 * P[q + 23] * (ve - 0.6) + 3.2 * P[q + 25] * press + 0.16 * age * l.cut;
      const res = P[PI.res];
      let fc = P[q + 9] * exp2(oct); fc = fc < 18 ? 18 : fc > 20000 ? 20000 : fc;
      const gl1 = Math.tan((Math.PI * fc) / fo); let rl = P[q + 10] + res; rl = rl < 0 ? 0 : rl > 1 ? 1 : rl;
      const kl1 = 0.12 + 1.55 * (1 - rl) * (1 - 0.35 * rl);
      const useH = P[q + 7] > 17; let gh1 = 0, kh1 = 1;
      if (useH) {
        let fh = P[q + 7] * exp2(oct); fh = fh < 10 ? 10 : fh > 18000 ? 18000 : fh; gh1 = Math.tan((Math.PI * fh) / fo);
        let rh = P[q + 8] + res; rh = rh < 0 ? 0 : rh > 1 ? 1 : rh; kh1 = 0.12 + 1.55 * (1 - rh) * (1 - 0.35 * rh);
      }
      const gl0 = l.gl || gl1, kl0 = l.gl ? l.kl : kl1, gh0 = l.gh || gh1, kh0 = l.gh ? l.kh : kh1; l.gl = gl1; l.kl = kl1; l.gh = gh1; l.kh = kh1;
      let A1 = 1 / (1 + gl0 * (gl0 + kl0)), A2 = gl0 * A1, A3 = gl0 * A2;
      const B1 = 1 / (1 + gl1 * (gl1 + kl1)), B2 = gl1 * B1, B3 = gl1 * B2, dA1 = (B1 - A1) / N, dA2 = (B2 - A2) / N, dA3 = (B3 - A3) / N;
      let H1 = 1, H2 = 0, H3 = 0, dH1 = 0, dH2 = 0, dH3 = 0, KH = kh0; const dKH = (kh1 - kh0) / N;
      if (useH) {
        H1 = 1 / (1 + gh0 * (gh0 + kh0)); H2 = gh0 * H1; H3 = gh0 * H2;
        const J1 = 1 / (1 + gh1 * (gh1 + kh1)), J2 = gh1 * J1, J3 = gh1 * J2; dH1 = (J1 - H1) / N; dH2 = (J2 - H2) / N; dH3 = (J3 - H3) / N;
      }
      // Pulsweite
      const pl = part.pwl[c] + l.pwp * age * 0.6; let pwm = sin1(pl - Math.floor(pl));
      let pw1 = P[q + 3] + 0.44 * P[q + 4] * (0.5 + 0.5 * pwm) * (0.96 - P[q + 3]) * 2.2; pw1 = pw1 > 0.965 ? 0.965 : pw1;
      const pw0 = l.pw; l.pw = pw1; const dpw = v.age <= dt * 1.5 ? 0 : (pw1 - pw0) / N; let pw = dpw === 0 ? pw1 : pw0;
      const saw = P[q + 1] > 0.5 ? 0.62 : 0, sqr = P[q + 2] > 0.5 ? 0.5 : 0, noi = P[q + 6] * 0.75, vcf = P[q + 16] * mk, sinl = P[q + 17] * 0.85;
      // Stereo: Kanal I und II wandern je Stimme in entgegengesetzte Richtungen
      const w = P[PI.wid], pan = 0.5 + 0.5 * Math.max(-1, Math.min(1, v.spread * w * 0.55 + (c ? -v.side : v.side) * w * 0.42)), pL = Math.sqrt(1 - pan) * 1.2, pR = Math.sqrt(pan) * 1.2;

      let ph = l.ph, inc = inc0, h1 = l.h1, h2 = l.h2, s1 = l.l1, s2 = l.l2, amp = amp0; const da = (amp1 - amp0) / N;
      let sd = seed;
      for (let i = o, e = o + N; i < e; i++) {
        inc += dinc; ph += inc; if (ph >= 1) ph -= 1; amp += da;
        let x = 0;
        if (saw !== 0) {
          let y = 2 * ph - 1;
          if (ph < inc) { const t = ph / inc; y -= t + t - t * t - 1; } else if (ph > 1 - inc) { const t = (ph - 1) / inc; y -= t * t + t + t + 1; }
          x = y * saw;
        }
        if (sqr !== 0) {
          pw += dpw; let y = ph < pw ? 1 : -1;
          if (ph < inc) { const t = ph / inc; y += t + t - t * t - 1; } else if (ph > 1 - inc) { const t = (ph - 1) / inc; y += t * t + t + t + 1; }
          let q2 = ph - pw; if (q2 < 0) q2 += 1;
          if (q2 < inc) { const t = q2 / inc; y -= t + t - t * t - 1; } else if (q2 > 1 - inc) { const t = (q2 - 1) / inc; y -= t * t + t + t + 1; }
          x += (y - 2 * pw + 1) * sqr;
        }
        if (noi !== 0) { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; x += sd * 4.656612873077393e-10 * noi; }
        if (useH) {
          H1 += dH1; H2 += dH2; H3 += dH3; KH += dKH;
          const v3 = x - h2, v1 = H1 * h1 + H2 * v3, v2 = h2 + H2 * h1 + H3 * v3; h1 = 2 * v1 - h1; h2 = 2 * v2 - h2;
          x = x - KH * v1 - v2;
        }
        x *= dg; if (x > 3) x = 3; else if (x < -3) x = -3; const xx = x * x; x = (x * (27 + xx)) / (27 + 9 * xx);
        A1 += dA1; A2 += dA2; A3 += dA3;
        const u3 = x - s2, u1 = A1 * s1 + A2 * u3, u2 = s2 + A2 * s1 + A3 * u3; s1 = 2 * u1 - s1; s2 = 2 * u2 - s2;
        x = u2 * vcf;
        if (sinl !== 0) { const z = ph * 2 - 1, y = -4 * z * (1 - (z < 0 ? -z : z)); x += (0.225 * (y * (y < 0 ? -y : y) - y) + y) * sinl; }
        x *= amp; bL[i] += x * pL; bR[i] += x * pR;
      }
      seed = sd;
      l.ph = ph; l.h1 = flush(h1); l.h2 = flush(h2); l.l1 = flush(s1); l.l2 = flush(s2);
    }
    v.loud = loud;
    if (loud < 2.5e-4 && (!v.gate || v.age > 0.3)) v.active = false;
  }

  /* FM: zwei Paare aus Modulator und Träger, jedes mit eigenem Biss-Verlauf */
  function renderFM(v, part, P, fs, bL, bR, o) {
    const dt = CH / fs, fo = fs * OS, press = v.press, lfo = part.lfo;
    const p = pitchOf(v, part, P, dt), base = 440 * exp2((p + lfo * (12 * P[PI.lvo] + 1.3 * P[PI.alv] * press) - 69) / 12);
    const kd = (v.note - 60) / 12, sh = exp2(-Math.max(-2, kd) * P[PI.f_fkl] * 0.75), age = P[PI.age];
    if (v.fst === 1) { v.ea += dt / P[PI.f_fat]; if (v.ea >= 1) { v.ea = 1; v.fst = 2; } }
    else if (v.fst === 2) { const S = P[PI.f_fsu]; v.ea += (S - v.ea) * (1 - Math.exp((-dt * 3.2) / (P[PI.f_fde] * sh))); }
    else v.ea *= Math.exp((-dt * 3.4) / P[PI.f_fre]);
    v.e1 *= Math.exp((-dt * 3) / (P[PI.f_t1] * sh)); v.e2 *= Math.exp((-dt * 3) / (P[PI.f_t2] * sh));
    const vi = P[PI.f_fvi], bite = (1 - vi + vi * v.vel * v.vel * 1.7) * exp2(1.6 * P[PI.bri] + 1.2 * part.mBri) * exp2(-0.55 * Math.max(0, kd));
    const fade = v.kill ? (v.fade -= 0.17) : 1; if (fade <= 0) { v.active = false; v.fade = 0; }
    const a = v.ea * (0.35 + 0.65 * v.vel) * Math.max(0, v.fade) * 0.55 * part.uniG * (1 - P[PI.lva] * (0.5 - 0.5 * lfo));
    const mx = P[PI.f_fmx], g1 = Math.min(1, 2 - 2 * mx), g2 = Math.min(1, 2 * mx);
    const L0 = v.L[0], ct = age * 4 * L0.tune, det = P[PI.f_fdt];
    const f1 = (base * exp2((ct - det * 0.5 + v.uni) / 1200)) / fo, f2 = (base * exp2((ct + det * 0.5 - v.uni) / 1200)) / fo;
    const i1 = Math.min(0.45, f1 * P[PI.f_c1]), im1 = Math.min(0.45, f1 * P[PI.f_m1]), i2 = Math.min(0.45, f2 * P[PI.f_c2]), im2 = Math.min(0.45, f2 * P[PI.f_m2]);
    const x1 = P[PI.f_i1] * 1.5 * bite * v.e1, x2 = P[PI.f_i2] * 1.5 * bite * v.e2;
    const w = P[PI.wid], pan = 0.5 + 0.5 * Math.max(-1, Math.min(1, v.spread * w * 0.8)), GL = a * Math.sqrt(1 - pan) * 1.2, GR = a * Math.sqrt(pan) * 1.2;
    let { p1, p2, p3, p4, gL, gR } = v, X1 = v.x1 || x1, X2 = v.x2 || x2; const dL = (GL - gL) / N, dR = (GR - gR) / N, d1 = (x1 - X1) / N, d2 = (x2 - X2) / N;
    for (let i = o, e = o + N; i < e; i++) {
      gL += dL; gR += dR; X1 += d1; X2 += d2;
      p1 += i1; if (p1 >= 1) p1 -= 1; p2 += im1; if (p2 >= 1) p2 -= 1; p3 += i2; if (p3 >= 1) p3 -= 1; p4 += im2; if (p4 >= 1) p4 -= 1;
      let q = p1 + X1 * sin1(p2); q -= Math.floor(q); let r = p3 + X2 * sin1(p4); r -= Math.floor(r);
      const x = sin1(q) * g1 + sin1(r) * g2; bL[i] += x * gL; bR[i] += x * gR;
    }
    v.p1 = p1; v.p2 = p2; v.p3 = p3; v.p4 = p4; v.gL = GL; v.gR = GR; v.x1 = x1; v.x2 = x2; v.loud = v.ea;
    if (v.ea < 2.5e-4 && v.fst !== 1) v.active = false;
  }

  /* Schlagwerk: ein gleitender Grundton, feste Eigentöne als Resonatoren, gefiltertes Rauschen */
  const HIT = (ZW.HIT = {
    // f Grundton, drop Start-Verhältnis, dt Gleitzeit, dec Ausklang, modes [Verhältnis, Pegel, Ausklang], n Rauschen [Pegel, Ausklang, Hz, Güte, Art 0 tief 1 band 2 hoch]
    timp: { f: 73, drop: 1.09, dt: 0.05, dec: 1.7, a: 0.95, modes: [[1.5, 0.46, 1.1], [1.98, 0.3, 0.8], [2.44, 0.18, 0.55], [2.93, 0.1, 0.4]], n: [0.5, 0.05, 420, 0.8, 0], k: 'pkt', sre: 0.55 },
    boom: { f: 41, drop: 2.6, dt: 0.07, dec: 3.2, a: 1.15, modes: [[1.52, 0.2, 1.1], [2.1, 0.1, 0.5]], n: [0.75, 0.55, 150, 0.7, 0], k: 'pkb', sre: 0.8 },
    drum: { f: 98, drop: 1.9, dt: 0.06, dec: 0.5, a: 0.8, modes: [[1.59, 0.3, 0.25], [2.14, 0.18, 0.16]], n: [0.45, 0.06, 900, 0.7, 1], k: 'pkd', sre: 0.35 },
    hand: { f: 176, drop: 1.25, dt: 0.02, dec: 0.24, a: 1.0, modes: [[1.6, 0.55, 0.16], [2.3, 0.4, 0.1]], n: [0.6, 0.025, 2200, 0.8, 1], k: 'pkd', sre: 0.32 },
    slap: { f: 330, drop: 1.1, dt: 0.01, dec: 0.08, a: 0.6, modes: [[1.52, 0.55, 0.06], [2.7, 0.4, 0.045]], n: [1.25, 0.055, 3100, 1.1, 1], k: 'pkd', sre: 0.32 },
    snare: { f: 182, drop: 1.4, dt: 0.02, dec: 0.14, a: 0.5, modes: [[1.6, 0.25, 0.1]], n: [1.1, 0.22, 1700, 0.45, 1], k: 'pkd', sre: 0.6 },
    tick: { f: 2350, drop: 1, dt: 0.01, dec: 0.02, a: 0.55, modes: [[1.71, 1.2, 0.016]], n: [0.5, 0.009, 5200, 0.9, 1], k: 'pkh', sre: 0.4 },
    hat: { f: 9000, drop: 1, dt: 0.01, dec: 0.01, a: 0, modes: [], n: [0.5, 0.05, 7600, 0.7, 2], k: 'pkh', sre: 0.2 },
    shake: { f: 6000, drop: 1, dt: 0.01, dec: 0.01, a: 0, modes: [], n: [0.55, 0.08, 5200, 0.6, 1], k: 'pkh', sre: 0.3 },
    metal: { f: 214, drop: 1, dt: 0.01, dec: 3.2, a: 0.2, modes: [[1.47, 0.16, 2.6], [2.09, 0.2, 3.1], [2.56, 0.12, 2.0], [3.39, 0.12, 1.5], [4.08, 0.08, 1.1]], n: [0.16, 0.12, 3800, 0.6, 1], k: 'pkm', sre: 0.75 },
    swell: { f: 60, drop: 1, dt: 0.01, dec: 0.01, a: 0, modes: [], n: [0.42, 0.5, 2600, 0.45, 1], k: 'pkm', sre: 0.7, rise: 2.4 },
  });
  class Hit {
    constructor() {
      this.on = false; this.m = new Float64Array(30); this.nm = 0; this.t = 0; this.def = HIT.timp; this.ph = 0; this.vel = 0; this.rise = 0; this.f = 73; this.dec = 1; this.dk = 1;
      this.g = 0; this.e = 0; this.en = 0; this.gl = 1; this.gr = 1; this.n1 = 0; this.n2 = 0; this.br = 1; this.sre = 0;
    }
    start(def, note, vel, dec, tune, bright, gain, pan, rise, fs) {
      this.on = true; this.def = def; this.t = 0; this.ph = 0; this.vel = vel; this.rise = rise || def.rise || 0;
      this.f = (note > 0 ? 440 * exp2((note - 69) / 12) : def.f) * exp2(tune / 12); this.dec = def.dec * dec; this.dk = dec;
      this.g = gain * vel * (0.4 + 0.6 * vel); this.e = 1; this.en = 1; this.gl = Math.sqrt(0.5 - pan * 0.5) * 1.41; this.gr = Math.sqrt(0.5 + pan * 0.5) * 1.41;
      this.n1 = 0; this.n2 = 0; this.br = exp2(1.6 * (bright - 0.5) + 1.3 * (vel - 0.7)); this.nm = def.modes.length; this.sre = def.sre;
      const m = this.m;
      for (let k = 0; k < this.nm; k++) {
        const [ra, am, de] = def.modes[k], w = (2 * Math.PI * Math.min(this.f * ra, fs * 0.45)) / fs, r = Math.exp(-3.2 / (de * dec * fs)), j = k * 5;
        m[j] = 2 * r * Math.cos(w); m[j + 1] = -r * r; m[j + 2] = am * Math.sin(w) * Math.min(1.6, this.br); m[j + 3] = 0; m[j + 4] = 0;
      }
    }
    run(oL, oR, sL, sR, fs, n) {
      const d = this.def, m = this.m, dt = 1 / fs, nm = this.nm;
      const [na, nd, nf, nq, nt] = d.n, g = Math.tan((Math.PI * Math.min(nf * this.br, fs * 0.4)) / fs), a1 = 1 / (1 + g * (g + nq)), a2 = g * a1, a3 = g * a2;
      const kd = Math.exp((-3.2 * dt) / this.dec), kn = Math.exp((-3 * dt) / (nd * (d.rise ? 1 : 0.5 + 0.5 * this.dk)));
      let e = this.e, en = this.en, ph = this.ph, n1 = this.n1, n2 = this.n2, t = this.t, sd = seed;
      const G = this.g, gl = this.gl, gr = this.gr, s = this.sre, bw = d.drop - 1, rise = this.rise, da = d.a, ddt = d.dt, f = this.f;
      for (let i = 0; i < n; i++) {
        t += dt; let x = 0;
        if (da > 0) { ph += f * (1 + bw * Math.exp(-t / ddt)) * dt; if (ph >= 1) ph -= 1; e *= kd; x = sin1(ph) * e * da * (t < 0.0015 ? t / 0.0015 : 1); }
        for (let j = 0; j < nm * 5; j += 5) { const y = m[j] * m[j + 3] + m[j + 1] * m[j + 4]; m[j + 4] = m[j + 3]; m[j + 3] = y; x += y; }
        sd = (Math.imul(sd, 1664525) + 1013904223) | 0; const nz = sd * 4.656612873077393e-10;
        let v = na; if (rise > 0 && t < rise) { const u = t / rise; v *= u * u * u; } else { en *= kn; v *= en; }
        const v3 = nz - n2, v1 = a1 * n1 + a2 * v3, v2 = n2 + a2 * n1 + a3 * v3; n1 = 2 * v1 - n1; n2 = 2 * v2 - n2;
        x += (nt === 0 ? v2 * 1.6 : nt === 1 ? v1 * nq * 1.6 : nz - nq * v1 - v2) * v;
        x *= G; const xl = x * gl, xr = x * gr; oL[i] += xl; oR[i] += xr; sL[i] += xl * s; sR[i] += xr * s;
      }
      this.e = e; this.en = en; this.ph = ph; this.n1 = n1; this.n2 = n2; this.t = t; seed = sd;
      if (t > 0.1 && t > rise && (e < 2e-4 || da === 0) && en < 2e-4) {
        let any = 0; for (let j = 0; j < nm * 5; j += 5) any = Math.max(any, Math.abs(m[j + 3]), Math.abs(m[j + 4]));
        if (any < 1e-4 || t > 14) this.on = false;
      }
    }
    kick() { const m = this.m; for (let j = 0; j < this.nm * 5; j += 5) m[j + 3] = m[j + 2]; } // Eigentöne anstoßen
  }

  Object.assign(ZW, { Voice, renderDual, renderFM, Hit });
})();
