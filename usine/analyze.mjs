// Analyse l'audio d'une prod : instant du drop, spectre par image, impulsion des basses.
import { spawnSync } from 'child_process';

const SR = 22050, N = 2048;
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
export function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg : ' + r.stderr);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength >> 2);
}
const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
function spectrum(pcm, center) {
  const re = new Float32Array(N), im = new Float32Array(N), s = Math.round(center * SR) - N / 2;
  for (let i = 0; i < N; i++) { const k = s + i; re[i] = (k >= 0 && k < pcm.length ? pcm[k] : 0) * hann[i]; }
  fft(re, im);
  const mag = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  return mag;
}
const bandEnergy = (mag, lo, hi) => { let e = 0; for (let b = Math.round(lo * N / SR); b <= Math.round(hi * N / SR); b++) e += mag[b] * mag[b]; return Math.sqrt(e); };
const lowEnergy = (mag) => bandEnergy(mag, 35, 120);

// Premier instant où les basses s'installent durablement.
export function findOnset(pcm, lo = 35, hi = 120) {
  const lowEnergy = (mag) => bandEnergy(mag, lo, hi);
  const hop = 0.05, n = Math.floor(pcm.length / SR / hop), low = [];
  for (let i = 0; i < n; i++) low.push(lowEnergy(spectrum(pcm, i * hop)));
  const sorted = [...low].sort((a, b) => a - b), ref = sorted[Math.floor(n * 0.9)];
  for (let i = 0; i < n - 80; i++) {
    if (low[i] < ref * 0.45) continue;
    let hits = 0; for (let k = 0; k < 80; k++) if (low[i + k] > ref * 0.45) hits++;
    if (hits >= 12) { // affine au début de l'attaque
      let best = i * hop, bestD = 0;
      for (let t = i * hop - 0.12; t <= i * hop + 0.05; t += 0.005) { const d = lowEnergy(spectrum(pcm, t + 0.02)) - lowEnergy(spectrum(pcm, t - 0.02)); if (d > bestD) { bestD = d; best = t; } }
      return Math.max(0, best);
    }
  }
  return 0;
}
// Drop : arrivée des basses. Si elles sont là dès le début, plus forte montée de volume
// tombant sur une mesure (grille de 2 mesures) ; sinon la prod démarre directement (0).
export function findDrop(pcm, bpm) {
  const low = findOnset(pcm);
  if (low > 1.5 || !bpm) return low;
  const bar = 240 / bpm, rms = (a, b) => { let e = 0, n = 0; for (let i = Math.max(0, Math.round(a * SR)); i < Math.min(pcm.length, Math.round(b * SR)); i++) { e += pcm[i] * pcm[i]; n++; } return Math.sqrt(e / Math.max(1, n)); };
  let best = 0, bestR = 1.45;
  for (let t = 2 * bar; t < Math.min(20, pcm.length / SR - 20); t += 2 * bar) {
    const r = rms(t, t + 2 * bar) / (rms(t - 2 * bar, t) + 1e-6);
    if (r > bestR) { bestR = r; best = t; }
  }
  return best;
}
// Spectre en `bars` bandes et impulsion des basses, une valeur par image.
export function analyze(pcm, { start, duration, fps, bars = 40 }) {
  const frames = Math.round(duration * fps), edges = [];
  for (let i = 0; i <= bars; i++) edges.push(45 * Math.pow(9000 / 45, i / bars));
  const raw = [], kick = [];
  for (let f = 0; f < frames; f++) {
    const mag = spectrum(pcm, start + f / fps), row = [];
    for (let b = 0; b < bars; b++) {
      const a = Math.max(1, Math.floor(edges[b] * N / SR)), z = Math.max(a + 1, Math.ceil(edges[b + 1] * N / SR));
      let m = 0; for (let k = a; k < z; k++) m = Math.max(m, mag[k]);
      row.push(m * Math.pow((edges[b] + edges[b + 1]) / 2 / 45, 0.55)); // compense la pente naturelle du spectre
    }
    raw.push(row); kick.push(lowEnergy(mag));
  }
  const top = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length * 0.995)] || 1; };
  const ref = top(raw.flat()), kref = top(kick);
  const bands = [], prev = new Array(bars).fill(0);
  for (const row of raw) {
    const out = row.map((v, b) => {
      const db = 20 * Math.log10(v / ref + 1e-6), x = Math.min(1, Math.max(0, (db + 42) / 42));
      const y = x > prev[b] ? x : Math.max(x, prev[b] - 0.07); // retombée douce
      prev[b] = y; return Math.round(y * 1000) / 1000;
    });
    bands.push(out);
  }
  let pk = 0;
  const k = kick.map((v) => { const x = Math.min(1, Math.pow(v / kref, 1.3)); pk = x > pk ? x : Math.max(x, pk - 0.09); return Math.round(pk * 1000) / 1000; });
  return { bands, kick: k };
}

// Forme d'onde du morceau entier (n barres, 0 à 1).
export function peaks(pcm, n = 160) {
  const out = [], step = pcm.length / n; let max = 0;
  for (let i = 0; i < n; i++) { let e = 0, c = 0; for (let k = Math.floor(i * step); k < Math.floor((i + 1) * step); k += 8) { e += pcm[k] * pcm[k]; c++; } const v = Math.sqrt(e / Math.max(1, c)); out.push(v); if (v > max) max = v; }
  return out.map((v) => Math.round(v / (max || 1) * 100) / 100);
}
