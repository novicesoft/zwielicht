/* Zwielicht – Klangkern
 *
 * Zehn Spuren mit je einem vollständigen Klang teilen sich einen Vorrat an Stimmen. Spur 0 spielst du,
 * die übrigen gehören dem Auto-Modus. Der Kern kennt weder Browser noch Oberfläche: Er läuft im
 * AudioWorklet, als Rückfall im Hauptthread und zum Testen in Node. */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});
  const { BLOCK, CHUNK, OS, PI, RI, PARTS, PART, sin1 } = ZW;
  const POOL = 44;
  const STEP = new Set(ZW.PATCH.filter((p) => p.curve === 'step' || p.curve === 'sw').map((p) => p.i));
  const f32 = () => new Float32Array(BLOCK);

  class Part {
    constructor(fs, i) {
      this.i = i; this.poly = PARTS[i].poly; this.fad = PARTS[i].fad; this.model = 0; this.T = ZW.defaultPatch(); this.P = ZW.defaultPatch(); this.move = 0;
      this.bend = 0; this.bendT = 0; this.lp = 0; this.lfo = 0; this.sh = 0; this.sh2 = 0; this.pwl = [0, 0.37]; this.uniG = 1;
      this.mBri = 0; this.mBriT = 0; this.mLev = 1; this.mLevT = 1; this.gain = 0; this.mute = false; this.solo = false; this.off = false;
      this.hold = false; this.stack = []; this.last = new Float64Array(8).fill(-1); this.li = 0; this.tail = 0; this.peak = 0; this.lastPitch = -1;
      this.bL = new Float32Array(BLOCK * OS); this.bR = new Float32Array(BLOCK * OS); this.oL = f32(); this.oR = f32();
      this.hL = new ZW.Halfband(); this.hR = new ZW.Halfband(); this.ch = new ZW.Chorus(fs); this.fo = new ZW.Formant(fs); this.ri = new ZW.Ring(fs);
    }
  }

  class Engine {
    constructor(fs) {
      this.fs = fs; this.frame = 0; this.stamp = 0; this.maxVoices = 30;
      this.parts = PARTS.map((_, i) => new Part(fs, i));
      this.voices = Array.from({ length: POOL }, () => new ZW.Voice());
      this.hits = Array.from({ length: 12 }, () => new ZW.Hit());
      this.R = ZW.defaultRoom(); this.RT = ZW.defaultRoom();
      this.hall = new ZW.Hall(fs); this.echo = new ZW.Echo(fs); this.air = new ZW.Weather(fs); this.master = new ZW.Master(fs);
      this.sL = f32(); this.sR = f32(); this.dL = f32(); this.dR = f32(); this.wL = f32(); this.wR = f32(); this.mL = f32(); this.mR = f32(); this.pL = f32(); this.pR = f32(); this.aL = f32(); this.aR = f32();
      this.bpm = 60; this.auto = null; this.nActive = 0;
    }

    /* ---------- Klang ---------- */
    setPatch(p, values, model, hard) {
      const part = this.parts[p]; part.model = model | 0; part.T.set(values);
      if (hard) { part.P.set(values); part.move = 0; } else { for (const i of STEP) part.P[i] = values[i]; part.move = 1; }
    }
    setParam(p, i, v) { const part = this.parts[p]; part.T[i] = v; if (STEP.has(i)) part.P[i] = v; else part.move = 1; if (i === PI.vmo) this.silence(p); }
    setRoom(i, v) { this.RT[i] = v; }

    /* ---------- Spielen ---------- */
    noteOn(p, note, vel, key, g) {
      const part = this.parts[p], P = part.P, mode = part.model ? 0 : P[PI.vmo] | 0;
      const idle = !this.voices.some((v) => v.active && v.part === p && v.gate);
      if (idle || mode) part.ri.trig();
      if (mode === 0) { part.uniG = 1; return this.fire(part, note, vel, key, g, 0, false); }
      const n = mode === 2 ? 4 : 1; part.uniG = mode === 2 ? 0.52 : 1;
      part.stack = part.stack.filter((s) => s.key !== key); part.stack.push({ note, vel, key });
      const held = this.voices.filter((v) => v.active && v.part === p && v.gate && !v.kill);
      if (held.length) {
        for (const v of held) { const pr = v.press; v.start(p, part.model, note, vel, true); v.key = key; if (g) this.gest(v, g, true); v.press = pr; }
        return held[0];
      }
      let first = null;
      for (let k = 0; k < n; k++) { const v = this.fire(part, note, vel, key, g, n > 1 ? (k - 1.5) * 7.5 : 0, true); if (v && n > 1) { v.spread = (k - 1.5) / 1.5; v.side = k & 1 ? 1 : -1; } first = first || v; }
      return first;
    }
    fire(part, note, vel, key, g, uni, mono) {
      const vs = this.voices, p = part.i; let free = null, count = 0, live = 0;
      for (const v of vs) {
        if (!v.active) { if (!free) free = v; continue; }
        live++;
        if (v.part === p && !v.kill) { if (v.key === key && !uni) { v.release(); v.kill = !mono; } else count++; }
      }
      const limit = part.i === 0 && part.model === 0 ? 8 : part.poly;
      if (!mono && count >= limit) this.steal((v) => v.part === p);
      if (live >= this.maxVoices) this.steal((v) => v.part !== 0 || v.part === p);
      if (!free) { this.steal(() => true); free = vs.reduce((a, b) => (b.loud < a.loud ? b : a)); }
      const v = free; v.start(p, part.model, note, vel, false); v.key = key; v.born = ++this.stamp; v.uni = uni; v.sus = false;
      const s = this.stamp % 8; v.side = s & 1 ? 1 : -1; v.spread = [0, 0.55, -0.55, 0.25, -0.25, 0.85, -0.85, 0.05][s];
      const from = mono ? part.lastPitch : part.last[(part.li + 1) % 8];
      if (part.P[PI.por] > 0.002 && from > 0) v.pitch = from;
      part.li = (part.li + 1) % 8; part.last[part.li] = note; part.lastPitch = note; part.tail = 0;
      if (g) this.gest(v, g, false);
      return v;
    }
    gest(v, g, legato) {
      v.gs = g.sw || 0; v.gt = g.st || 0.8; v.gv = g.vb || 0; v.gvd = g.vd === undefined ? 0.5 : g.vd; v.fl = g.fl || 0; v.flt = g.ft || 0.5; v.gdur = g.dur || 0;
      v.sc = legato ? 0 : g.sc || 0; v.sct = g.sct || 0.15; if (legato) v.age = 0;
    }
    steal(ok) {
      let best = null, score = Infinity;
      for (const v of this.voices) if (v.active && !v.kill && ok(v)) { const s = (v.gate ? 1e6 : v.loud * 1e3) + v.born * 0.001; if (s < score) { score = s; best = v; } }
      if (best) { best.release(); best.kill = true; }
    }
    noteOff(p, key) {
      const part = this.parts[p], mode = part.model ? 0 : part.P[PI.vmo] | 0;
      if (mode) {
        const top = part.stack.length && part.stack[part.stack.length - 1].key === key;
        part.stack = part.stack.filter((s) => s.key !== key);
        if (part.stack.length) { if (top) { const s = part.stack[part.stack.length - 1]; part.lastPitch = s.note; for (const v of this.voices) if (v.active && v.part === p && v.gate) { v.target = v.note = s.note; v.key = s.key; } } return; }
      }
      for (const v of this.voices) if (v.active && v.part === p && v.key === key && v.gate) { if (part.hold) v.sus = true; else v.release(); }
    }
    hold(p, on) { const part = this.parts[p]; part.hold = on; if (!on) for (const v of this.voices) if (v.active && v.part === p && v.sus) { v.sus = false; v.release(); } }
    press(p, key, x) { for (const v of this.voices) if (v.active && v.part === p && v.key === key) v.pressT = x; }
    bendKey(p, key, x) { for (const v of this.voices) if (v.active && v.part === p && v.key === key) v.bendT = x; }
    silence(p) { for (const v of this.voices) if (v.active && (p === undefined || v.part === p)) { v.release(); v.kill = true; } if (p === undefined) for (const x of this.parts) x.stack = []; else this.parts[p].stack = []; }
    letGo(p) { this.parts[p].stack = []; for (const v of this.voices) if (v.active && v.part === p && v.gate) v.release(); }
    hit(type, vel, note, pan, rise) {
      const def = ZW.HIT[type]; if (!def) return; const P = this.parts[PART.perc].P;
      let h = this.hits.find((x) => !x.on) || this.hits.reduce((a, b) => (b.t > a.t ? b : a));
      h.start(def, note || 0, vel, P[PI.p_pdc], P[PI.p_ptu], P[PI.p_pbr], P[PI['p_' + def.k]] * 0.62, pan || 0, rise || 0, this.fs); h.kick();
      if (this.onhit) this.onhit(type, vel);
    }

    /* ---------- Rechnen ---------- */
    process(outL, outR) {
      const fs = this.fs, n = BLOCK, parts = this.parts, voices = this.voices, dt = CHUNK / fs, R = this.R, RT = this.RT;
      for (let i = 0; i < R.length; i++) R[i] += (RT[i] - R[i]) * 0.06;
      const anySolo = parts.some((p) => p.solo);
      for (const p of parts) {
        if (p.move) { let d = 0; const { P, T } = p; for (let i = 0; i < P.length; i++) { const e = T[i] - P[i]; if (e !== 0) { P[i] += e * 0.12; if (Math.abs(e) < 1e-5 * (Math.abs(T[i]) + 0.01)) P[i] = T[i]; else d = 1; } } p.move = d; }
        if (p.tail < 40) { p.bL.fill(0); p.bR.fill(0); }
      }
      let act = 0;
      for (let c = 0; c < n; c += CHUNK) {
        if (this.auto) this.auto.tick(this.frame + c);
        for (const p of parts) {
          const P = p.P; p.bend += (p.bendT - p.bend) * 0.06; p.mBri += (p.mBriT - p.mBri) * 0.002; p.mLev += (p.mLevT - p.mLev) * 0.002;
          const sp = Math.min(60, P[PI.lfs] * (1 + 2 * P[PI.als] * (p.pr || 0))); p.lp += sp * dt;
          if (p.lp >= 1) { p.lp -= Math.floor(p.lp); this.rs = (Math.imul(this.rs | 0, 1664525) + 1013904223) | 0; p.sh = this.rs * 4.656612873077393e-10; }
          const x = p.lp; const w = P[PI.lfw] | 0;
          p.lfo = w === 0 ? sin1(x) : w === 1 ? 2 * x - 1 : w === 2 ? 1 - 2 * x : w === 3 ? (x < 0.5 ? 1 : -1) : w === 4 ? p.sh : (Math.random() * 2 - 1);
          p.pwl[0] += P[PI.a_pws] * dt; if (p.pwl[0] >= 1) p.pwl[0] -= 1; p.pwl[1] += P[PI.b_pws] * dt; if (p.pwl[1] >= 1) p.pwl[1] -= 1;
        }
        act = 0;
        for (let k = 0; k < voices.length; k++) {
          const v = voices[k]; if (!v.active) continue; act++;
          const p = parts[v.part]; p.tail = 0; if (v.press > (p.prn || 0)) p.prn = v.press;
          if (v.model) ZW.renderFM(v, p, p.P, fs, p.bL, p.bR, c * OS); else ZW.renderDual(v, p, p.P, fs, p.bL, p.bR, c * OS);
        }
        for (const p of parts) { p.pr = p.prn || 0; p.prn = 0; }
      }
      this.nActive = act;
      const { sL, sR, dL, dR, mL, mR } = this; sL.fill(0); sR.fill(0); dL.fill(0); dR.fill(0); mL.fill(0); mR.fill(0);
      for (const p of parts) {
        const P = p.P, open = !p.mute && !p.off && (!anySolo || p.solo) ? 1 : 0; const isPerc = p.i === PART.perc;
        if (isPerc) { let any = false; for (const h of this.hits) if (h.on) any = true; if (any) p.tail = 0; }
        if (p.tail >= 40) { p.peak *= 0.8; p.gain += (open - p.gain) * 0.5; continue; }
        p.tail++;
        const { oL, oR } = p; const g0 = p.gain; p.gain += (open * P[PI.vol] * P[PI.vol] * 1.5 * p.mLev * ZW.fadGain(p.fad) - p.gain) * 0.2; const dg = (p.gain - g0) / n;
        const pan = P[PI.pan], gl = Math.min(1, 1 - pan), gr = Math.min(1, 1 + pan), sr = P[PI.sre] * P[PI.sre] * 1.1, sd = P[PI.sde] * P[PI.sde] * 1.1;
        if (isPerc) {
          const { pL, pR } = this; oL.fill(0); oR.fill(0); pL.fill(0); pR.fill(0);
          for (const h of this.hits) if (h.on) h.run(oL, oR, pL, pR, fs, n);
          let g = g0; for (let i = 0; i < n; i++) { g += dg; const x = oL[i] * g * gl, y = oR[i] * g * gr; mL[i] += x; mR[i] += y; sL[i] += pL[i] * g * sr * 2.6; sR[i] += pR[i] * g * sr * 2.6; dL[i] += x * sd; dR[i] += y * sd; }
        } else {
          p.hL.run(p.bL, oL, n); p.hR.run(p.bR, oR, n);
          if (P[PI.vox] > 0.003 || p.fo.mix > 0.003) p.fo.run(oL, oR, P[PI.vox], P[PI.vow], n);
          if (P[PI.rmo] > 0.003 || p.ri.m > 0.003) p.ri.run(oL, oR, P[PI.rsp], P[PI.rdp], P[PI.rat], P[PI.rde], P[PI.rmo], n);
          if (P[PI.cht] > 0 || p.ch.on > 0) p.ch.run(oL, oR, P[PI.cht] | 0, P[PI.chs], P[PI.chd], n);
          let g = g0 * 0.36; const d2 = dg * 0.36;
          for (let i = 0; i < n; i++) { g += d2; const x = oL[i] * g * gl, y = oR[i] * g * gr; mL[i] += x; mR[i] += y; sL[i] += x * sr; sR[i] += y * sr; dL[i] += x * sd; dR[i] += y * sd; }
        }
        let pk = 0; for (let i = 0; i < n; i += 4) { const x = Math.abs(oL[i]); if (x > pk) pk = x; } pk *= p.gain * (isPerc ? 1 : 0.36); p.peak = pk > p.peak ? pk : p.peak * 0.96;
      }
      const { wL, wR, aL, aR } = this;
      const sync = this.RT[RI.dsy] | 0, beat = 60 / this.bpm, time = sync ? beat * [0, 0.25, 0.5, 0.75, 1, 1.5, 2][sync] : R[RI.dti];
      this.echo.run(dL, dR, wL, wR, time, R[RI.dfb], R[RI.dto], R[RI.dwo], R[RI.dpp], n);
      const dv = R[RI.dlv] * R[RI.dlv] * 1.6, dr = dv * R[RI.dre];
      aL.fill(0); aR.fill(0); this.air.run(aL, aR, R[RI.arg], R[RI.awi], R[RI.ath], R[RI.aci], R[RI.afl], R[RI.alv], n);
      for (let i = 0; i < n; i++) { const u = aL[i] * 2.4, v = aR[i] * 2.4; mL[i] += wL[i] * dv + u; mR[i] += wR[i] * dv + v; sL[i] += wL[i] * dr + u * 0.16; sR[i] += wR[i] * dr + v * 0.16; }
      this.hall.run(sL, sR, wL, wR, R[RI.rti], R[RI.rsz], R[RI.rpd], R[RI.rdm], R[RI.rba], R[RI.rmd], n);
      const rv = R[RI.rlv] * R[RI.rlv] * 5;
      for (let i = 0; i < n; i++) { outL[i] = mL[i] + wL[i] * rv; outR[i] = mR[i] + wR[i] * rv; }
      this.master.run(outL, outR, R[RI.msa], R[RI.mto], R[RI.mwi], R[RI.mvo], n);
      this.frame += n;
    }
  }

  ZW.Engine = Engine;
})();
