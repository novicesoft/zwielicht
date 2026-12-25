/* Ton einschalten und am Leben halten. Eigenheiten von iOS stehen hier und nur hier. */
const ZW = globalThis.ZW;
const FILES = ['params', 'dsp', 'voices', 'presets', 'core', 'composer', 'worklet'].map((f) => new URL(`../engine/${f}.js`, import.meta.url).href);

let ctx = null, port = null, wanted = false, lock = null, quiet = null;
const ears = new Set();
export const listen = (fn) => ears.add(fn);
const tell = (m) => ears.forEach((fn) => fn(m));
const waiting = [];
export const send = (m) => { if (port) port(m); else waiting.push(m); };
export const running = () => !!ctx && ctx.state === 'running';
let how = ''; export const mode = () => how;

/* Muss direkt aus einem Fingertipp heraus aufgerufen werden, sonst lässt Safari den Ton stumm. */
export async function start() {
  wanted = true;
  if (ctx) return wake();
  // Mit 'playback' spielt der Ton auch bei stummgeschaltetem iPhone und mit gesperrtem Bildschirm weiter (Safari ab 16.4, Hintergrund ab iOS 17.5).
  // In einem fremden Rahmen (etwa als Artefakt auf claude.ai) lehnt Safari das wortlos ab, ältere Versionen kennen es nicht: dann hilft die stille Schleife.
  let loud = false; try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; loud = navigator.audioSession.type === 'playback'; } } catch (e) { /* nicht schlimm */ }
  if (!loud && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) silentLoop();
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'interactive' });
  const up = ctx.resume();
  ctx.onstatechange = () => tell({ t: 'state', v: ctx.state });
  await build();
  for (const m of waiting.splice(0)) port(m);
  await Promise.race([up, new Promise((r) => setTimeout(r, 800))]).catch(() => {});
  tell({ t: 'state', v: ctx.state });
}

async function build() {
  if (ctx.audioWorklet) {
    for (const load of [plain, blob]) {
      try {
        await load();
        const node = new AudioWorkletNode(ctx, 'zwielicht', { numberOfInputs: 0, outputChannelCount: [2] });
        node.port.onmessage = (e) => tell(e.data); node.onprocessorerror = () => tell({ t: 'broken' });
        node.connect(ctx.destination); port = (m) => node.port.postMessage(m); how = 'worklet'; return;
      } catch (e) { console.warn('Audio-Thread nicht verfügbar:', e && e.message); }
    }
  }
  // Rückfall ohne AudioWorklet, zum Beispiel über http:// im Heimnetz: rechnet im Hauptthread, etwas träger
  const b = new ZW.Bridge(ctx.sampleRate, (m) => setTimeout(() => tell(m), 0)), n = 2048, sp = ctx.createScriptProcessor(n, 0, 2), l = new Float32Array(128), r = new Float32Array(128);
  sp.onaudioprocess = (ev) => { const L = ev.outputBuffer.getChannelData(0), R = ev.outputBuffer.getChannelData(1); for (let i = 0; i < n; i += 128) { b.run(l, r); L.set(l, i); R.set(r, i); } };
  sp.connect(ctx.destination); globalThis.__zw = sp; port = (m) => b.take(m); how = 'hauptthread';
}
async function plain() { for (const f of FILES) await ctx.audioWorklet.addModule(f); }
async function blob() {
  const src = await Promise.all(FILES.map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.text(); })));
  const url = URL.createObjectURL(new Blob([src.join('\n;\n')], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
}

export async function wake() {
  if (!ctx || !wanted) return;
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) { /* nächster Tipp versucht es wieder */ } }
}
/* Nach Anruf, Siri oder App-Wechsel: beim nächsten Tipp oder bei der Rückkehr wieder anschalten */
for (const ev of ['pointerup', 'touchend', 'keydown']) addEventListener(ev, () => { if (ctx && ctx.state !== 'running') wake(); }, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); if (stay) awake(true); } });

/* Eine stille Endlosschleife schaltet die Tonausgabe des iPhones auf Medienwiedergabe um, dann gilt der Stummschalter nicht */
function silentLoop() {
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); b.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); t(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  if (quiet) return; quiet = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); quiet.loop = true; quiet.setAttribute('playsinline', ''); quiet.play().catch(() => {});
}

/* Bildschirm anlassen, solange der Auto-Modus spielt */
let stay = false;
export async function awake(on) {
  stay = on;
  try { if (on && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); } else if (!on && lock) { await lock.release(); lock = null; } } catch (e) { /* ohne geht es auch */ }
}
export function nowPlaying(title, handlers) {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Zwielicht' }); for (const k in handlers) navigator.mediaSession.setActionHandler(k, handlers[k]); } catch (e) { /* egal */ }
}
