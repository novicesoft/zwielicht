/* Ein Stück ohne Browser rendern:  node tools/render.mjs skyline 42 stueck.wav [Sekunden] */
import { ZW, FS, render, wav } from './lib.mjs';
const [, , mood = 'skyline', seed = '1', out = 'stueck.wav', sec] = process.argv;
const e = new ZW.Engine(FS), a = new ZW.Composer(e); e.auto = a; let end = 0; const log = [];
a.say = (m) => { if (m.t === 'song') { log.push(m); const s = a.song; end = 0; console.log(`${m.title} – ${ZW.MOODS[m.mood].name}, ${ZW.NOTE[m.key]} ${m.scale}, ${m.bpm} bpm, ${m.bars} Takte`); } if (m.t === 'gap') a.on = false; };
const rec = []; const on = e.noteOn.bind(e); e.noteOn = (p, n, v, k, g) => { rec.push([e.frame / FS, p, n, v, k, g && g.dur]); return on(p, n, v, k, g); };
e.onhit = (t, v) => rec.push([e.frame / FS, 9, t, v]);
a.start(+seed, mood); const s = await new Promise((ok) => { const l = new Float32Array(128); while (!a.song) e.process(l, l.slice()); ok(a.song); }), total = sec ? +sec : (s.bars * s.beats * 60) / s.bpm * 1.04 + 7;
const t0 = performance.now(); const o = render(e, total); const cpu = (performance.now() - t0) / 10 / total;
wav(out, o); console.log(`${total.toFixed(0)} s gerendert, ${cpu.toFixed(1)} % eines Kerns`);
(await import('node:fs')).writeFileSync(out + '.json', JSON.stringify({ song: { ...log[0], themes: s.themes, prog: { A: s.prog.A.map((c) => ZW.chordName(s.key, c)), B: s.prog.B.map((c) => ZW.chordName(s.key, c)) }, patches: s.patches }, rec }));
