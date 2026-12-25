/* Hilfen zum Rendern ohne Browser */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../engine');
for (const f of ['params', 'dsp', 'voices', 'presets', 'core', 'composer']) if (fs.existsSync(`${dir}/${f}.js`)) await import(`${dir}/${f}.js`);
export const ZW = globalThis.ZW;
export const FS = 48000;
export function render(engine, seconds, onBlock) {
  const blocks = Math.ceil((seconds * FS) / 128), L = new Float32Array(blocks * 128), R = new Float32Array(blocks * 128), l = new Float32Array(128), r = new Float32Array(128);
  for (let b = 0; b < blocks; b++) { if (onBlock) onBlock((b * 128) / FS, b); engine.process(l, r); L.set(l, b * 128); R.set(r, b * 128); }
  return [L, R];
}
export function wav(file, [L, R]) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); }
  fs.writeFileSync(file, b);
}
