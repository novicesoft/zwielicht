/* Zwielicht – Brücke zwischen Oberfläche und Klangkern. Dieselbe Klasse bedient das AudioWorklet und den Rückfall im Hauptthread. */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});

  class Bridge {
    constructor(fs, post) {
      this.e = new ZW.Engine(fs); this.a = this.e.auto = new ZW.Composer(this.e); this.post = post; this.a.say = (m) => post(m);
      this.hits = []; this.e.onhit = (type, v) => { this.hits.push(type, v); }; this.count = 0; this.every = Math.round(fs / 30 / ZW.BLOCK); this.fs = fs; this.busy = 0; this.done = 0; this.load = 0;
    }
    take(m) {
      const e = this.e, a = this.a;
      switch (m.t) {
        case 'on': e.noteOn(0, m.n, m.v, m.k); break;
        case 'off': e.noteOff(0, m.k); break;
        case 'press': e.press(0, m.k, m.v); break;
        case 'slide': e.bendKey(0, m.k, m.v); break;
        case 'bend': e.parts[0].bendT = m.v; break;
        case 'hold': e.hold(0, m.v); break;
        case 'patch': e.setPatch(m.p, m.v, m.m, m.hard); break;
        case 'par': e.setParam(m.p, m.i, m.v); break;
        case 'room': e.setRoom(m.i, m.v); break;
        case 'rooms': for (let i = 0; i < m.v.length; i++) e.setRoom(i, m.v[i]); break;
        case 'fad': e.parts[m.p].fad = m.v; break;
        case 'mute': e.parts[m.p].mute = m.v; break;
        case 'solo': e.parts[m.p].solo = m.v; break;
        case 'lock': a.lock[m.p] = m.v; break;
        case 'set': Object.assign(a.set, m.v); break;
        case 'start': a.start(m.seed, m.mood); break;
        case 'stop': a.stop(); break;
        case 'skip': a.skip(m.mood); break;
        case 'thunder': e.air.thunder(1); break;
        case 'flyby': e.air.flyby(); break;
        case 'panic': e.silence(); break;
      }
    }
    run(l, r) {
      const e = this.e, t0 = Date.now(); e.process(l, r); this.busy += Date.now() - t0;
      // Rechenlast über je eine Sekunde (die grobe Uhr mittelt sich heraus); wird es eng, spielen weniger Stimmen zugleich
      if ((this.done += ZW.BLOCK) >= this.fs) { this.load = this.busy / ((1000 * this.done) / this.fs); this.busy = this.done = 0; if (this.load > 0.72) e.maxVoices = Math.max(12, e.maxVoices - 5); else if (this.load < 0.45 && e.maxVoices < 30) e.maxVoices++; }
      if (++this.count < this.every) return; this.count = 0;
      let n = 0; for (const v of e.voices) if (v.active) n++;
      const vs = new Float32Array(n * 3); let i = 0;
      for (const v of e.voices) if (v.active) { vs[i++] = v.part; vs[i++] = v.note; vs[i++] = Math.min(1, v.loud * (0.35 + 0.65 * v.vel)); }
      const lv = new Float32Array(e.parts.length + 1); for (let k = 0; k < e.parts.length; k++) lv[k] = e.parts[k].peak; lv[e.parts.length] = e.master.peak; e.master.peak = 0;
      const m = { t: 'm', vs, lv, red: e.master.red, flash: e.air.flash, load: this.load, max: e.maxVoices }; e.master.red = 0; e.air.flash = 0; if (this.hits.length) { m.hits = this.hits; this.hits = []; }
      this.post(m);
    }
  }
  ZW.Bridge = Bridge;

  if (typeof AudioWorkletProcessor !== 'undefined' && typeof registerProcessor === 'function') {
    const N = ZW.BLOCK;
    registerProcessor('zwielicht', class extends AudioWorkletProcessor {
      constructor() { super(); this.b = new Bridge(sampleRate, (m) => this.port.postMessage(m)); this.port.onmessage = (ev) => this.b.take(ev.data); this.l = new Float32Array(N); this.r = new Float32Array(N); }
      process(_, out) {
        const o = out[0], n = o[0].length;
        if (n === N) { this.b.run(o[0], o[1] || this.r); return true; }
        for (let k = 0; k < n; k += N) { this.b.run(this.l, this.r); o[0].set(this.l.subarray(0, Math.min(N, n - k)), k); if (o[1]) o[1].set(this.r.subarray(0, Math.min(N, n - k)), k); }
        return true;
      }
    });
  }
})();
