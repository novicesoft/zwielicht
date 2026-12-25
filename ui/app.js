/* Zwielicht – Oberfläche. Hält den Zustand (store.js), baut die Ansichten und spricht mit dem Klangkern (audio.js). */
import { S, load, save, partState } from './store.js';
import * as audio from './audio.js';
import { fader, toggle, pull, choice, fmt } from './controls.js';
import { Keys, typing } from './keyboard.js';
import { City } from './city.js';

const ZW = globalThis.ZW, { PATCH, ROOM, PI, RI, PARTS, NOTE, SCALES, MOODS } = ZW;
const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids); return e; };
const mod = (a, n) => ((a % n) + n) % n;
const send = audio.send;
const known = load();
const isPerc = (p) => p === ZW.PART.perc;

let song = null, playing = false, bar = null, started = false, stats = null;

/* ---------- Was auf welcher Seite liegt ---------- */
const SHORT = {
  feet: 'Fuß', saw: 'Säge', sqr: 'Rechteck', pw: 'Weite', pwm: 'PWM', pws: 'Tempo', noi: 'Rausch', hpf: 'HPF', reh: 'Reso', lpf: 'LPF', rel: 'Reso', il: 'IL', al: 'AL', fa: 'A', fd: 'D', fr: 'R', vcf: 'Filter', sin: 'Sinus', a: 'A', d: 'D', s: 'S', r: 'R', lvl: 'Pegel',
  ib: 'Anschlag\nBrillanz', iv: 'Anschlag\nPegel', ab: 'Druck\nBrillanz', av: 'Druck\nPegel', mix: 'Mix I/II', det: 'Verst. II', bri: 'Brillanz', res: 'Resonanz', drv: 'Sättigung', kt: 'Keytrack', kbl: 'Brillanz\ntief', kbh: 'Brillanz\nhoch', kll: 'Pegel\ntief', klh: 'Pegel\nhoch',
  lfw: 'Welle', lfs: 'Tempo', lvo: 'VCO', lvf: 'VCF', lva: 'VCA', tpb: 'Anschlag\nBend', als: 'Druck\nTempo', alv: 'Druck\nVibrato', alf: 'Druck\nWah', por: 'Gleiten', pgl: 'Art', vmo: 'Stimmen', rsp: 'Tempo', rdp: 'Tiefe', rat: 'Attack', rde: 'Decay', rmo: 'Anteil', cht: 'Art', chs: 'Tempo', chd: 'Tiefe', vox: 'Stimme', vow: 'Vokal', age: 'Alterung', wid: 'Breite', oct: 'Oktave', vol: 'Lautst.', pan: 'Pan', sre: 'Hall', sde: 'Echo',
  f_c1: 'Träger', f_m1: 'Modul.', f_i1: 'Biss', f_t1: 'Decay', f_c2: 'Träger', f_m2: 'Modul.', f_i2: 'Biss', f_t2: 'Decay', f_fmx: 'Mix 1/2', f_fat: 'A', f_fde: 'D', f_fsu: 'S', f_fre: 'R', f_fdt: 'Verst.', f_fvi: 'Anschlag', f_fkl: 'Kürzer\noben',
  p_pkt: 'Pauken', p_pkb: 'Beben', p_pkd: 'Trommeln', p_pkh: 'Ticken', p_pkm: 'Metall', p_ptu: 'Stimmung', p_pdc: 'Ausklang', p_pbr: 'Hell',
};
const both = (...ids) => [[{ t: 'I', c: 'eins', ids: ids.map((x) => 'a_' + x) }], [{ t: 'II', c: 'zwei', ids: ids.map((x) => 'b_' + x) }]];
const TAIL = [
  { id: 'mod', name: 'Modulation', rows: [[{ t: 'Sub-Osz.', ids: ['lfw', 'lfs', 'lvo', 'lvf', 'lva'] }, { t: 'Gleiten', ids: ['por', 'pgl', 'vmo'] }], [{ t: 'Ring', ids: ['rsp', 'rdp', 'rat', 'rde', 'rmo'] }, { t: 'Chorus', ids: ['cht', 'chs', 'chd'] }]] },
  { id: 'ges', name: 'Gesamt', rows: [[{ t: 'Klang', ids: ['bri', 'res', 'drv', 'vox', 'vow', 'age', 'wid', 'kt'] }], [{ t: 'Ausgang', ids: ['mix', 'det', 'oct', 'pan', 'sre', 'sde', 'vol'] }]] },
];
const PAGES = [
  { id: 'osz', name: 'Oszillator', rows: both('feet', 'saw', 'sqr', 'pw', 'pwm', 'pws', 'noi') },
  { id: 'filter', name: 'Filter', rows: both('hpf', 'reh', 'lpf', 'rel', 'il', 'al', 'fa', 'fd', 'fr') },
  { id: 'vca', name: 'Verstärker', rows: both('vcf', 'sin', 'a', 'd', 's', 'r', 'lvl') },
  { id: 'touch', name: 'Anschlag', rows: [[{ t: 'I', c: 'eins', ids: ['a_ib', 'a_iv', 'a_ab', 'a_av'] }, { t: 'II', c: 'zwei', ids: ['b_ib', 'b_iv', 'b_ab', 'b_av'] }], [{ t: 'Beide', ids: ['tpb', 'alv', 'alf', 'als'] }, { t: 'Lage', ids: ['kbl', 'kbh', 'kll', 'klh'] }]] }, ...TAIL,
];
const PAGES_FM = [
  { id: 'fm', name: 'Ton', rows: [[{ t: '1', c: 'eins', ids: ['f_c1', 'f_m1', 'f_i1', 'f_t1'] }, { t: '2', c: 'zwei', ids: ['f_c2', 'f_m2', 'f_i2', 'f_t2'] }], [{ t: 'Beide', ids: ['f_fmx', 'f_fat', 'f_fde', 'f_fsu', 'f_fre', 'f_fdt', 'f_fvi', 'f_fkl'] }]] },
  { ...TAIL[0], rows: [[{ t: 'Sub-Osz.', ids: ['lfw', 'lfs', 'lvo', 'lva', 'alv'] }, { t: 'Gleiten', ids: ['por', 'pgl'] }], TAIL[0].rows[1]] }, { ...TAIL[1], rows: [[{ t: 'Klang', ids: ['bri', 'vox', 'vow', 'age', 'wid'] }], [{ t: 'Ausgang', ids: ['oct', 'pan', 'sre', 'sde', 'vol'] }]] },
];
const PAGES_PERC = [{ id: 'schlag', name: 'Schlagwerk', rows: [[{ t: 'Anteile', ids: ['p_pkt', 'p_pkb', 'p_pkd', 'p_pkh', 'p_pkm'] }], [{ t: 'Alle', ids: ['p_ptu', 'p_pdc', 'p_pbr', 'pan', 'sre', 'sde', 'vol'] }]] }];
const pagesOf = (p) => (isPerc(p) ? PAGES_PERC : S.parts[p].fm ? PAGES_FM : PAGES);
const ROOMS = [
  { id: 'hall', name: 'Hall', ids: ['rti', 'rsz', 'rpd', 'rdm', 'rba', 'rmd', 'rlv'] }, { id: 'echo', name: 'Echo', ids: ['dsy', 'dti', 'dfb', 'dto', 'dwo', 'dpp', 'dre', 'dlv'] },
  { id: 'luft', name: 'Wetter', ids: ['arg', 'awi', 'ath', 'aci', 'afl', 'alv'] }, { id: 'aus', name: 'Ausgang', ids: ['msa', 'mto', 'mwi', 'mvo'] },
];
const RSHORT = { rti: 'Nachhall', rsz: 'Größe', rpd: 'Vorlauf', rdm: 'Höhen', rba: 'Tiefen', rmd: 'Bewegung', rlv: 'Pegel', dsy: 'Takt', dti: 'Zeit', dfb: 'Wdh.', dto: 'Klang', dwo: 'Leiern', dpp: 'Links/R.', dre: 'zum Hall', dlv: 'Pegel', arg: 'Regen', awi: 'Wind', ath: 'Donner', aci: 'Stadt', afl: 'Überflug', alv: 'Gesamt', msa: 'Band', mto: 'Farbe', mwi: 'Breite', mvo: 'Lautstärke' };

/* ---------- Hinweise ---------- */
let hintT = 0; const said = new Set();
function hint(text, once) { if (once) { if (said.has(once)) return; said.add(once); } const h = $('hinweis'); h.textContent = text; h.hidden = false; clearTimeout(hintT); hintT = setTimeout(() => { h.hidden = true; }, 3600); }

/* ---------- Klang ---------- */
function setLock(p, on) { S.lock[p] = on; send({ t: 'lock', p, v: on }); $('fest')?.draw?.(); }
function touchPart(p) { if (p > 0 && !S.lock[p]) { setLock(p, true); hint(`${PARTS[p].name} bleibt jetzt so, auch im nächsten Stück.`, 'lock'); } }
function setPar(p, i, v) { const q = S.parts[p]; q.v[i] = v; if (!q.edited) { q.edited = true; head(); } send({ t: 'par', p, i, v }); touchPart(p); save(); }
function loadSound(p, st) { S.parts[p] = st; send({ t: 'patch', p, v: st.v, m: st.fm ? 1 : 0 }); touchPart(p); head(); if (S.view === 'klang') sound(); save(); }
const soundName = (q) => { const m = S.mine.find((x) => x.id === q.id), pr = ZW.preset(q.id); return (m ? m.name : pr ? pr.name : 'Eigener Klang') + (q.edited ? ', geändert' : ''); };
function head() { const p = S.part; $('kw-spur').textContent = PARTS[p].name; $('kw-name').textContent = isPerc(p) ? 'Pauken und Schlagwerk' : soundName(S.parts[p]); }

function show(out) { let t = 0; return (p, v, ch) => { out.textContent = `${ch ? ch + ' ' : ''}${p.name} ${fmt(p, v, true)}`; clearTimeout(t); t = setTimeout(() => { out.textContent = ''; }, 2200); }; }
const showSound = show($('anzeige')), showRoom = show($('anzeige2'));
let regs = [];
function makeBank(b, item) {
  const box = el('div', { className: 'bank ' + (b.c || 'beide') }), h = el('h3', { textContent: b.t }); if (b.t.length > 2) h.className = 'quer'; box.append(h); let sw = null;
  for (const id of b.ids) { const [p, node] = item(id, b); if (p.curve === 'sw') { if (!sw) box.append((sw = el('div', { className: 'schalter' }))); sw.append(node); } else box.append(node); regs.push(node); }
  box.style.flex = `${b.ids.length + 0.5} 1 0`; return box;
}
function sound() {
  const p = S.part, pages = pagesOf(p), page = pages.find((x) => x.id === S.page) || pages[isPerc(p) || S.parts[p].fm ? 0 : 1]; regs = [];
  $('seiten').replaceChildren(...pages.map((x) => { const b = el('button', { type: 'button', textContent: x.name }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(x === page)); b.onclick = () => { S.page = x.id; sound(); save(); }; return b; }));
  for (const b of $('spuren').children) b.setAttribute('aria-checked', String(b._v === p)); const lockB = $('fest'); lockB.hidden = p === 0; lockB.draw();
  const item = (id, b) => {
    const i = PI[id], par = PATCH[i], ch = b.c === 'eins' ? 'Kanal I' : b.c === 'zwei' ? 'Kanal II' : '', key = id.replace(/^[ab]_/, '');
    const o = { get: () => S.parts[p].v[i], set: (v) => setPar(p, i, v), base: () => S.parts[p].base[i], label: SHORT[id] || SHORT[key] || par.name, say: `${ch ? ch + ', ' : ''}${b.c ? '' : b.t + ', '}${par.name}`, show: (q, v) => showSound(q, v, ch) }; return [par, par.curve === 'sw' ? toggle(par, o) : fader(par, o)];
  };
  $('pult').replaceChildren(...page.rows.map((r) => el('div', { className: 'lage' }, ...r.map((b) => makeBank(b, item)))));
}

/* ---------- Raum ---------- */
let rregs = [];
function rooms() {
  const page = ROOMS.find((x) => x.id === S.room) || ROOMS[0]; rregs = [];
  $('raeume').replaceChildren(...ROOMS.map((x) => { const b = el('button', { type: 'button', textContent: x.name }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(x === page)); b.onclick = () => { S.room = x.id; rooms(); save(); }; return b; }));
  const box = el('div', { className: 'bank beide' }), def = ZW.defaultRoom();
  for (const id of page.ids) { const i = RI[id], f = fader(ROOM[i], { get: () => S.rooms[i], set: (v) => { S.rooms[i] = v; send({ t: 'room', i, v }); ownRoom(id); save(); }, base: () => def[i], label: RSHORT[id], say: `${page.name}, ${ROOM[i].name}`, show: showRoom }); box.append(f); rregs.push(f); }
  const kids = [box]; if (page.id === 'luft') { const a = el('button', { type: 'button', className: 'taste', textContent: 'Donner jetzt' }), b = el('button', { type: 'button', className: 'taste', textContent: 'Überflug jetzt' }); a.onclick = () => { send({ t: 'thunder' }); if (S.rooms[RI.ath] < 0.05 || S.rooms[RI.alv] < 0.05) hint('Donner steht auf null. Zieh den Regler hoch, dann ist er zu hören.'); }; b.onclick = () => { send({ t: 'flyby' }); if (S.rooms[RI.afl] < 0.05 || S.rooms[RI.alv] < 0.05) hint('Überflug steht auf null. Zieh den Regler hoch, dann ist er zu hören.'); }; kids.push(el('div', { className: 'reihe' }, a, b)); }
  $('raumpult').replaceChildren(...kids);
}
const LED = new Set(['rti', 'rsz', 'rdm', 'dsy', 'dfb', 'dti', 'arg', 'awi', 'ath', 'aci', 'afl']); // diese Werte setzt sonst der Komponist
function ownRoom(id) { if (S.auto.raum && LED.has(id)) { auto({ raum: false }); if (playing) hint('Der Raum folgt jetzt dir und nicht mehr dem Stück. Ändern unter Einstellungen.', 'raum'); } }

/* ---------- Mischung ---------- */
const strips = [];
function mixer() {
  const FAD = { id: 'fad', name: 'Pegel', min: 0, max: 1, def: 0.8, curve: 'lin', unit: '%' }, box = $('mischpult');
  PARTS.forEach((q, p) => {
    const name = el('button', { type: 'button', textContent: q.name }); name.setAttribute('aria-label', `${q.name}: Klang öffnen`); name.onclick = () => { S.part = p; head(); view('klang'); };
    const f = fader(FAD, { get: () => S.fad[p], set: (v) => { S.fad[p] = v; send({ t: 'fad', p, v }); save(); }, base: () => q.fad, say: `${q.name}, Pegel` }), m = el('i', { className: 'pegel' }); f.querySelector('.bahn').prepend(m);
    const mute = el('button', { type: 'button', textContent: 'M' }), solo = el('button', { type: 'button', textContent: 'S', className: 'solo' }); mute.setAttribute('aria-label', `${q.name} stumm`); solo.setAttribute('aria-label', `${q.name} solo`);
    const s = el('div', { className: 'strip' }, name, f, el('div', { className: 'ms' }, mute, solo));
    const draw = () => { mute.setAttribute('aria-pressed', String(S.mute[p])); solo.setAttribute('aria-pressed', String(S.solo[p])); strips.forEach((x, k) => x.box.classList.toggle('aus', S.mute[k] || (S.solo.some(Boolean) && !S.solo[k]))); };
    mute.onclick = () => { S.mute[p] = !S.mute[p]; send({ t: 'mute', p, v: S.mute[p] }); draw(); save(); }; solo.onclick = () => { S.solo[p] = !S.solo[p]; send({ t: 'solo', p, v: S.solo[p] }); draw(); save(); }; strips.push({ box: s, m, draw, f }); box.append(s);
  });
  const i = RI.alv, name = el('button', { type: 'button', textContent: 'Wetter' }); name.setAttribute('aria-label', 'Wetter: Raum öffnen'); name.onclick = () => { S.room = 'luft'; view('raum'); };
  const f = fader({ ...ROOM[i], name: 'Pegel' }, { get: () => S.rooms[i], set: (v) => { S.rooms[i] = v; send({ t: 'room', i, v }); save(); }, base: () => ROOM[i].def, say: 'Wetter, Pegel' }); strips.air = f;
  box.append(el('div', { className: 'strip' }, name, f, el('div', { className: 'ms' }, el('button', { type: 'button', textContent: 'Donner', onclick: () => send({ t: 'thunder' }) })))); strips.forEach((s) => s.draw());
}

/* ---------- Auto-Modus ---------- */
function auto(v) { Object.assign(S.auto, v); send({ t: 'set', v }); save(); }
async function power() { if (!started) { started = true; $('start').hidden = true; await audio.start(); push(); } else audio.wake(); }
function push() {
  S.parts.forEach((q, p) => { send({ t: 'patch', p, v: q.v, m: q.fm ? 1 : 0, hard: true }); send({ t: 'lock', p, v: S.lock[p] }); send({ t: 'fad', p, v: S.fad[p] }); send({ t: 'mute', p, v: S.mute[p] }); send({ t: 'solo', p, v: S.solo[p] }); }); send({ t: 'rooms', v: S.rooms }); send({ t: 'set', v: S.auto });
}
async function go(fav) { await power(); playing = true; ui(); audio.awake(true); if (fav) { auto({ ...fav.set }); refresh(); send({ t: 'start', seed: fav.seed, mood: fav.mood }); } else send({ t: 'start' }); }
function halt() { playing = false; send({ t: 'stop' }); audio.awake(false); song = null; bar = null; ui(); marks(); }
const next = () => { if (playing) send({ t: 'skip' }); else go(); };
function ui() {
  document.body.classList.toggle('laeuft', playing); $('spiel').setAttribute('aria-label', playing ? 'Auto-Modus anhalten' : 'Auto-Modus starten'); $('weiter').disabled = !playing; $('merken').disabled = !song;
  if (!playing) { const M = MOODS[S.auto.mood]; $('titel').textContent = M ? M.name : 'Die Stadt ist noch still'; $('zeile').textContent = M ? M.text + '.' : 'Starte ein Stück oder spiel selbst.'; $('form').replaceChildren(); }
}
const bpm = () => Math.round(song.bpm * S.auto.tempo);
function line() { if (song) $('zeile').textContent = `${MOODS[song.mood].name} in ${NOTE[song.key]} ${song.scale}, ${bpm()} bpm${bar ? '. Akkord: ' + bar.chord : ''}`; }
function onSong(m) {
  song = m; bar = null; $('titel').textContent = m.title; line(); $('form').replaceChildren(...m.form.map(([, bars, k]) => { const i = el('i', {}, el('b')); i.style.flex = bars; i.style.height = 15 + 85 * k + '%'; return i; })); kept(S.favs.some((x) => x.seed === m.seed && x.mood === m.mood)); $('merken').disabled = false; audio.nowPlaying(m.title, { play: () => go(), pause: halt, nexttrack: next });
}
function onBar(m) {
  bar = m; line(); let b = m.bar; song?.form.forEach(([, n], i) => { const x = $('form').children[i]; if (x) x.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (b + 1) / n))})`; b -= n; }); marks();
}
const kept = (on) => $('merken').setAttribute('aria-pressed', String(on));
function keep() {
  if (!song) return; const i = S.favs.findIndex((x) => x.seed === song.seed && x.mood === song.mood);
  if (i >= 0) { S.favs.splice(i, 1); kept(false); hint('Aus den gemerkten Stücken entfernt.'); } else { S.favs.unshift({ title: song.title, seed: song.seed, mood: song.mood, key: song.key, bpm: bpm(), set: { ...S.auto } }); kept(true); hint(`„${song.title}“ liegt unter Einstellungen bereit.`); } save();
}
/* Leiter und Akkord auf den Tasten: vom laufenden Stück, sonst nach eigener Wahl */
function scaleNow() { if (bar) return { scale: bar.scale, chord: bar.pcs }; return { scale: SCALES[S.play.scale].map((x) => mod(x + S.play.root, 12)), chord: null }; }
function marks() { const s = scaleNow(), on = bar || S.play.snap || S.play.chord; keys.marks(on ? s.scale : null, on ? s.chord : null); }

/* ---------- Tastatur ---------- */
const CH = ['Akkord aus', 'Dreiklang', 'Septime', 'None'], DEG = [[0], [0, 4, 7, 9], [0, 4, 9, 13], [0, 4, 9, 13, 15]];
function notesFor(k) {
  const { snap, chord } = S.play; if (!snap && !chord) return [k]; const sc = new Set(scaleNow().scale); let n = k; if (snap || chord) for (let i = 0; i < 6 && !sc.has(mod(n, 12)); i++) n--; if (!chord) return [n];
  const up = []; let x = n; for (let i = 0; i <= 15; x++) if (sc.has(mod(x, 12))) { up.push(x); i++; } let v = DEG[chord].map((d) => up[d]); if (n >= 60) v = v.map((q, i) => (i > 1 ? q - 12 : q)); return [...new Set(v)].sort((a, b) => a - b);
}
const keys = new Keys($('tasten'), $('band'), {
  on: (n, v, k) => { if (!started) return; send({ t: 'on', n, v, k }); }, off: (k) => send({ t: 'off', k }), press: (k, v) => send({ t: 'press', k, v }), bend: (k, v) => send({ t: 'slide', k, v }), ribbon: (v) => send({ t: 'bend', v: v * S.play.ribbon }), slide: () => S.play.slide, snap: () => S.play.snap, notes: notesFor,
});
const wide = () => innerWidth > innerHeight;
function manual() { const n = S.play.keys || (innerWidth >= 900 ? 22 : wide() ? 15 : 10); keys.set(S.play.oct, n); $('okt').textContent = 'C' + (3 + S.play.oct); $('akkord').textContent = CH[S.play.chord]; $('akkord').classList.toggle('an', S.play.chord > 0); $('skala').setAttribute('aria-pressed', String(S.play.snap)); $('halten').setAttribute('aria-pressed', String(S.play.hold)); marks(); }

/* ---------- Ansichten ---------- */
let city = null;
function place() { if (!city) return; const L = $('lenken'), v = $('v-stadt'); if (S.view !== 'stadt' || !v.clientHeight) return; const side = L.offsetTop < 10 && L.offsetWidth < v.clientWidth * 0.9; city.span = side ? v.clientWidth - L.offsetWidth : v.clientWidth; const base = side ? v.clientHeight - 2 : v.clientHeight - L.offsetHeight + 6, top = $('stueck').offsetHeight + 26; city.sky = Math.max(0.3, Math.min(0.82, (base - top) / base)); city.base = 0; city.floor(base); }
function view(v) {
  S.view = v; for (const x of ['stadt', 'klang', 'misch', 'raum']) $('v-' + x).hidden = x !== v; for (const b of $('reiter').children) b.setAttribute('aria-selected', String(b.dataset.v === v)); $('app').dataset.view = v;
  if (v === 'klang') sound(); if (v === 'raum') rooms(); if (v === 'misch') { strips.forEach((s) => s.f.draw()); strips.air.draw(); } if (v === 'stadt') requestAnimationFrame(place); city.run(v === 'stadt' && document.visibilityState === 'visible'); save();
}
function pickPart(p) { S.part = p; head(); if (S.view === 'klang') sound(); save(); }
function refresh() { for (const z of $('zuege').children) z.draw(); for (const b of $('stimmung').children) b.setAttribute('aria-checked', String(b._v === S.auto.mood)); if (S.view === 'raum') rooms(); }

/* ---------- Blätter ---------- */
const sheet = $('blatt');
function openSheet(title, ...kids) { const x = el('button', { type: 'button', textContent: 'Schließen', onclick: () => sheet.close() }); $('blatt-inhalt').replaceChildren(el('div', { className: 'blattkopf' }, el('h2', { textContent: title }), x), ...kids); if (!sheet.open) sheet.showModal(); $('blatt-inhalt').scrollTop = 0; }
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
function sounds() {
  const p = S.part, cur = S.parts[p], kids = []; if (isPerc(p)) { S.page = 'schlag'; view('klang'); return; }
  const name = el('input', { id: 'klangname', type: 'text', maxLength: 32, placeholder: 'Name für den eigenen Klang', autocomplete: 'off', enterKeyHint: 'done' }), store = () => { const n = name.value.trim(); if (!n) { name.focus(); return; } const id = 'mein-' + Date.now().toString(36); S.mine.unshift({ id, name: n, fm: cur.fm, v: cur.v.slice() }); S.parts[p] = { id, fm: cur.fm, v: cur.v, base: cur.v.slice(), edited: false }; head(); save(); sounds(); };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') store(); });
  if (S.mine.length) kids.push(el('h3', { textContent: 'Eigene Klänge' }), ...S.mine.map((m) => { const b = el('button', { type: 'button', textContent: m.name, onclick: () => { loadSound(p, { id: m.id, fm: m.fm, v: m.v.slice(), base: m.v.slice(), edited: false }); sheet.close(); } }), x = el('button', { type: 'button', textContent: 'Löschen', onclick: () => { S.mine = S.mine.filter((q) => q !== m); save(); sounds(); } }); x.setAttribute('aria-label', m.name + ' löschen'); return el('div', { className: 'posten' }, b, x); }));
  for (const g of [...new Set(ZW.PRESETS.map((x) => x.group))]) kids.push(el('h3', { textContent: g }), el('div', { className: 'liste' }, ...ZW.PRESETS.filter((x) => x.group === g).map((x) => { const b = el('button', { type: 'button', textContent: x.name, onclick: () => { loadSound(p, partState(x.id)); for (const q of $('blatt-inhalt').querySelectorAll('.liste button')) q.setAttribute('aria-pressed', String(q === b)); } }); b.setAttribute('aria-pressed', String(x.id === cur.id && !cur.edited)); return b; })));
  kids.push(el('h3', { textContent: 'Jetzigen Klang sichern' }), el('div', { className: 'eingabe' }, name, el('button', { type: 'button', textContent: 'Sichern', onclick: store }))); openSheet(p ? `Klang der Spur ${PARTS[p].name}` : 'Dein Klang', ...kids);
}
function settings() {
  const favs = S.favs.length ? S.favs.map((f) => { const b = el('button', { type: 'button', onclick: () => { go(f); sheet.close(); } }, f.title, el('small', { textContent: `${MOODS[f.mood]?.name || ''} in ${NOTE[f.key]}, ${f.bpm} bpm` })), x = el('button', { type: 'button', textContent: 'Löschen', onclick: () => { S.favs = S.favs.filter((q) => q !== f); if (song && song.seed === f.seed) kept(false); save(); settings(); } }); x.setAttribute('aria-label', f.title + ' löschen'); return el('div', { className: 'posten' }, b, x); }) : [el('p', { textContent: 'Noch keins. Tippe auf das Lesezeichen, während ein Stück läuft. Es lässt sich dann jederzeit wieder spielen.' })];
  const h = (t) => el('h3', { textContent: t }), locked = S.lock.map((l, p) => (l ? PARTS[p].name : '')).filter(Boolean);
  openSheet('Einstellungen', h('Gemerkte Stücke'), ...favs,
    h('Tonart der nächsten Stücke'), choice([[-1, 'frei'], ...NOTE.map((n, i) => [i, n])], () => S.auto.key, (v) => auto({ key: v })), h('Länge der Stücke'), choice([[0.6, 'kurz'], [1, 'mittel'], [1.6, 'lang']], () => S.auto.laenge, (v) => auto({ laenge: v })),
    h('Hall und Wetter'), choice([[true, 'folgen dem Stück'], [false, 'bleiben, wie ich sie einstelle']], () => S.auto.raum, (v) => auto({ raum: v })),
    ...(locked.length ? [h('Festgehaltene Klänge'), el('p', { textContent: `${locked.join(', ')}: Der Auto-Modus lässt diese Klänge in Ruhe.` }), el('div', { className: 'reihe' }, el('button', { type: 'button', className: 'taste', textContent: 'Alle freigeben', onclick: () => { S.lock.forEach((_, p) => setLock(p, false)); save(); settings(); } }))] : []),
    h('Finger seitwärts schieben'), choice([['gleiten', 'Ton gleitet mit'], ['gliss', 'nächste Taste klingt'], ['aus', 'nichts']], () => S.play.slide, (v) => { S.play.slide = v; save(); }), h('Umfang des Ribbons'), choice([[2, '2 Halbtöne'], [7, 'Quinte'], [12, 'Oktave'], [24, 'zwei Oktaven']], () => S.play.ribbon, (v) => { S.play.ribbon = v; save(); }),
    h('Weiße Tasten auf dem Schirm'), choice([[0, 'passend'], [8, '8'], [10, '10'], [12, '12'], [15, '15'], [19, '19'], [22, '22']], () => S.play.keys, (v) => { S.play.keys = v; manual(); save(); }),
    h('Leiter, wenn kein Stück läuft'), choice(NOTE.map((n, i) => [i, n]), () => S.play.root, (v) => { S.play.root = v; marks(); save(); }), el('div', { style: 'height:6px' }), choice(Object.keys(SCALES).map((k) => [k, k]), () => S.play.scale, (v) => { S.play.scale = v; marks(); save(); }),
    h('So spielt es sich'), el('p', { textContent: 'Weiter unten auf der Taste klingt der Ton kräftiger. Schieb den Finger nach dem Anschlag hoch oder runter, dann öffnet sich der Klang und das Vibrato setzt ein, für jeden Ton einzeln. Das Ribbon zieht alles, was du hältst, nach oben oder unten.' }), el('p', { textContent: 'Während ein Stück läuft, zeigen Punkte auf den Tasten die passenden Töne: groß die des Akkords, klein die der Leiter. Mit „Skala“ triffst du nur noch passende.' }), el('p', { textContent: 'Regler reagieren auf die Bewegung, nicht auf die Stelle. Wer den Finger dabei seitlich wegzieht, stellt feiner ein; doppelt tippen holt den Ausgangswert zurück.' }),
    h('Alles auf Anfang'), el('div', { className: 'reihe' }, el('button', { type: 'button', className: 'taste', textContent: 'Töne stoppen', onclick: () => { keys.allUp(); send({ t: 'panic' }); } }), el('button', { type: 'button', className: 'taste', textContent: 'Mischung zurücksetzen', onclick: () => { PARTS.forEach((q, p) => { S.fad[p] = q.fad; S.mute[p] = S.solo[p] = false; send({ t: 'fad', p, v: q.fad }); send({ t: 'mute', p, v: false }); send({ t: 'solo', p, v: false }); }); strips.forEach((s) => { s.f.draw(); s.draw(); }); save(); hint('Pegel, Stumm und Solo stehen wieder auf Anfang.'); } })),
    el('p', { style: 'margin-top:16px;color:var(--rauch)', textContent: started && stats ? `Rechenlast ${Math.round(stats.load * 100)} %, bis zu ${stats.max} Stimmen, ${audio.mode() === 'worklet' ? 'eigener Audio-Thread' : 'Rückfall im Hauptthread (ohne https), das kostet Zeit beim Anschlag'}.` : '' }));
}

/* ---------- Aufbau ---------- */
{
  $('spuren').append(...PARTS.map((q, p) => { const b = el('button', { type: 'button', textContent: q.name, onclick: () => pickPart(p) }); b._v = p; b.setAttribute('role', 'radio'); return b; }));
  const fest = el('button', { type: 'button', id: 'fest', textContent: 'Festhalten', onclick: () => { const p = S.part; setLock(p, !S.lock[p]); hint(S.lock[p] ? `${PARTS[p].name} behält diesen Klang, auch im nächsten Stück.` : `Der Auto-Modus wählt für ${PARTS[p].name} wieder selbst.`); save(); } }); fest.draw = () => fest.setAttribute('aria-pressed', String(!!S.lock[S.part])); $('spuren').parentElement.append(fest);
  const moods = [['wechsel', 'Im Wechsel'], ...Object.keys(MOODS).map((k) => [k, MOODS[k].name])]; const row = choice(moods, () => S.auto.mood, (v) => { auto({ mood: v }); if (playing) send({ t: 'skip', mood: v }); ui(); if (playing) line(); }, 'kette'); row.id = 'stimmung'; row.setAttribute('aria-label', 'Stimmung'); $('stimmung').replaceWith(row);
  const pct = (x) => Math.round(x * 100) + ' %', bind = (k, name) => pull(name, { get: () => S.auto[k], set: (x) => auto({ [k]: x }), base: { kraft: 0.5, dichte: 0.55, melodie: 0.75 }[k], text: k === 'melodie' ? (x) => (x < 0.02 ? 'aus' : x >= 0.75 ? 'immer' : pct(x / 0.75)) : pct });
  $('zuege').append(bind('kraft', 'Kraft'), bind('dichte', 'Dichte'), bind('melodie', 'Melodie'), pull('Tempo', { get: () => Math.log(S.auto.tempo / 0.6) / Math.log(1.6 / 0.6), set: (x) => { let v = 0.6 * Math.pow(1.6 / 0.6, x); if (Math.abs(v - 1) < 0.02) v = 1; auto({ tempo: v }); line(); }, base: Math.log(1 / 0.6) / Math.log(1.6 / 0.6), text: () => (song ? bpm() + ' bpm' : S.auto.tempo === 1 ? 'normal' : Math.round(S.auto.tempo * 100) + ' %') }));
  for (const b of $('reiter').children) b.onclick = () => view(b.dataset.v);
  $('spiel').onclick = () => (playing ? halt() : go()); $('weiter').onclick = next; $('merken').onclick = keep; $('mehr').onclick = settings; $('klangwahl').onclick = sounds;
  $('okt-ab').onclick = () => { S.play.oct = Math.max(-2, S.play.oct - 1); manual(); save(); }; $('okt-auf').onclick = () => { S.play.oct = Math.min(3, S.play.oct + 1); manual(); save(); };
  $('halten').onclick = () => { S.play.hold = !S.play.hold; send({ t: 'hold', v: S.play.hold }); manual(); }; $('akkord').onclick = () => { S.play.chord = (S.play.chord + 1) % 4; manual(); save(); }; $('skala').onclick = () => { S.play.snap = !S.play.snap; manual(); save(); };
  $('start-auto').onclick = () => go(); $('start-spiel').onclick = power;
  mixer(); city = new City($('stadt'), (p) => { S.part = p; head(); view('klang'); }); head(); manual(); typing(keys); ui(); view(S.view); let was = wide(); new ResizeObserver(() => { if (was !== wide()) { was = wide(); manual(); } requestAnimationFrame(place); }).observe($('buehne')); document.fonts?.ready.then(place);
  document.addEventListener('visibilitychange', () => city.run(S.view === 'stadt' && document.visibilityState === 'visible')); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if (e.code === 'Space' && !sheet.open && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); if (playing) halt(); else go(); } });
  audio.listen((m) => {
    if (m.t === 'm') { stats = m; if (S.view === 'stadt') { city.voices(m.vs); if (m.hits) for (let i = 0; i < m.hits.length; i += 2) city.hit(m.hits[i], m.hits[i + 1]); if (m.flash) city.flash = Math.max(city.flash, m.flash); city.rain = S.rooms[RI.arg] * S.rooms[RI.alv] * 1.6; } else if (S.view === 'misch') strips.forEach((s, p) => { const x = Math.max(0, Math.min(1, 1 + Math.log10(Math.max(1e-4, m.lv[p] * 1.6)) / 2.2)); s.m.style.transform = `scaleY(${x.toFixed(3)})`; }); return; }
    if (m.t === 'song') onSong(m); else if (m.t === 'bar') onBar(m); else if (m.t === 'gap') { bar = null; marks(); $('zeile').textContent = 'Kurz Luft holen, das nächste Stück kommt gleich.'; }
    else if (m.t === 'patch') { S.parts[m.p] = partState(m.id); if (m.p === S.part) { head(); if (S.view === 'klang') sound(); } save(); } else if (m.t === 'raum') { S.rooms = m.v; if (S.view === 'raum') rooms(); }
    else if (m.t === 'state') { if (started && m.v !== 'running') hint('Der Ton ist unterbrochen. Tippe irgendwo, dann geht es weiter.'); } else if (m.t === 'broken') hint('Die Klangerzeugung ist abgestürzt. Lade die Seite neu.');
  });
  if ('serviceWorker' in navigator && isSecureContext && location.hostname !== '127.0.0.1') navigator.serviceWorker.register('sw.js').catch(() => {});
}
globalThis.zwielicht = { S, audio, city, keys, get song() { return song; }, get bar() { return bar; } };
