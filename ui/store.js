/* Zustand der Oberfläche und sein Gedächtnis im Browser */
const ZW = globalThis.ZW;
const KEY = 'zwielicht.1';

const partState = (id) => { const p = ZW.preset(id); return { id, fm: p.fm, v: Array.from(ZW.presetValues(id)), base: Array.from(ZW.presetValues(id)), edited: false }; };

const fresh = () => ({
  v: 2,
  view: 'stadt', part: 0, page: 'filter', room: 'hall',
  parts: ['blech', 'streicher', 'fanfare', 'dach', 'wasser', 'puls', 'tine', 'kristall', 'geister', 'leer'].map(partState),
  lock: ZW.PARTS.map(() => false), fad: ZW.PARTS.map((p) => p.fad), mute: ZW.PARTS.map(() => false), solo: ZW.PARTS.map(() => false),
  rooms: Array.from(ZW.defaultRoom()),
  auto: { mood: 'blues', key: -1, tempo: 1, dichte: 0.55, kraft: 0.5, melodie: 0.75, laenge: 1, raum: true },
  play: { oct: 0, keys: 0, slide: 'gleiten', ribbon: 12, chord: 0, snap: false, hold: false, root: 2, scale: 'aeolisch' },
  mine: [], favs: [],
});

export const S = fresh();

export function load() {
  let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* kein Speicher, dann eben ohne */ }
  if (!o) return false;
  const f = fresh();
  for (const k in f) {
    if (o[k] === undefined || o[k] === null) continue;
    if (Array.isArray(f[k])) { if (Array.isArray(o[k]) && (k === 'mine' || k === 'favs' || o[k].length === f[k].length)) S[k] = o[k]; } else if (typeof f[k] === 'object') Object.assign(S[k], o[k]); else S[k] = o[k];
  }
  const n = ZW.PATCH.length; S.parts = S.parts.map((p, i) => (p && Array.isArray(p.v) && p.v.length === n && p.v.every(Number.isFinite) ? p : f.parts[i]));
  S.mine = S.mine.filter((p) => p && Array.isArray(p.v) && p.v.length === n); S.play.hold = false;
  // Stand 2: Regenblues und Wetter auf 50 % sind neuer Ausgangspunkt, einmalig auch für gespeicherte Stände; danach gilt wieder die eigene Wahl
  if (!(o.v >= 2)) { S.auto.mood = 'blues'; S.rooms[ZW.RI.alv] = 0.5; S.v = 2; save(); }
  return true;
}
let timer = 0;
const write = () => { timer = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* voll oder gesperrt */ } };
export function save() { if (!timer) timer = setTimeout(write, 600); }
addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); write(); } });
export { partState };
