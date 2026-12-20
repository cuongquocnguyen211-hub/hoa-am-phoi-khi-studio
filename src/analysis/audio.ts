import { estimateKey } from './key';
import { keyName } from '../core/theory';

// Lightweight audio analysis that runs on any device (including iPhone):
// tempo from the onset-strength autocorrelation and key from a chromagram.
// Full transcription (audio -> notes) needs Basic Pitch / Demucs, which run
// server-side in the Phase 3 processing service; results here are labelled
// as estimates.

export interface AudioAnalysis { duration: number; tempo: number; tempoConfidence: number; key: string; keyConfidence: number; loudnessCurve: number[]; notes: string[] }

export async function analyzeAudio(blob: Blob): Promise<AudioAnalysis> {
  const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
  const ctx = new AC();
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  const sr = buf.sampleRate;
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  // downmix + downsample to ~11 kHz for speed
  const step = Math.max(1, Math.floor(sr / 11025));
  const n = Math.floor(ch0.length / step);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (ch0[i * step] + ch1[i * step]) / 2;
  const fs = sr / step;
  const hop = 512;
  const win = 2048;
  const frames = Math.floor((n - win) / hop);
  const chroma = new Array(12).fill(0);
  const flux: number[] = [];
  const loud: number[] = [];
  let prevMag: Float32Array | null = null;
  const re = new Float32Array(win);
  const im = new Float32Array(win);
  const hann = new Float32Array(win).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  const maxFrames = Math.min(frames, 4000); // cap work for long files
  const stride = Math.max(1, Math.floor(frames / maxFrames));
  for (let f = 0; f < frames; f += stride) {
    let e = 0;
    for (let i = 0; i < win; i++) { re[i] = x[f * hop + i] * hann[i]; im[i] = 0; e += re[i] * re[i]; }
    loud.push(Math.sqrt(e / win));
    fft(re, im);
    const mag = new Float32Array(win / 2);
    for (let k = 1; k < win / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    let fl = 0;
    if (prevMag) for (let k = 1; k < win / 2; k++) fl += Math.max(0, mag[k] - prevMag[k]);
    flux.push(fl);
    prevMag = mag;
    for (let k = 3; k < win / 2; k++) {
      const freq = (k * fs) / win;
      if (freq < 55 || freq > 2000) continue;
      const midi = 69 + 12 * Math.log2(freq / 440);
      chroma[((Math.round(midi) % 12) + 12) % 12] += mag[k];
    }
  }
  // tempo
  const frameRate = fs / (hop * stride);
  const mean = flux.reduce((s, v) => s + v, 0) / Math.max(1, flux.length);
  const o = flux.map((v) => Math.max(0, v - mean));
  let best = 0, bestLag = 0;
  const scores: number[] = [];
  for (let bpm = 50; bpm <= 180; bpm++) {
    const lag = (60 / bpm) * frameRate;
    let s = 0;
    for (let i = 0; i + lag < o.length; i++) s += o[i] * o[Math.round(i + lag)];
    // prefer moderate tempi (perceptual weighting around 100 bpm)
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 100), 2));
    scores.push(s);
    if (s > best) { best = s; bestLag = bpm; }
  }
  const sorted = [...scores].sort((a, b) => b - a);
  const tempoConf = sorted[0] ? Math.min(0.95, (sorted[0] - (sorted[5] ?? 0)) / sorted[0] + 0.3) : 0;
  // key from chroma (fake "notes" with chroma weights)
  const fakeNotes = chroma.map((w, pc) => ({ start: 0, dur: w, midi: 60 + pc }));
  const k = estimateKey(fakeNotes);
  const keyConf = Math.max(0.2, Math.min(0.95, (k.correlation - (k.ranking[1]?.r ?? 0)) * 3 + 0.5));
  const curve: number[] = [];
  const bins = 60;
  for (let b = 0; b < bins; b++) {
    const seg = loud.slice(Math.floor((b * loud.length) / bins), Math.floor(((b + 1) * loud.length) / bins));
    curve.push(seg.length ? seg.reduce((s, v) => s + v, 0) / seg.length : 0);
  }
  const mx = Math.max(...curve, 1e-9);
  return {
    duration: buf.duration, tempo: bestLag, tempoConfidence: Math.round(tempoConf * 100) / 100, key: keyName(k.tonic, k.mode, 0), keyConfidence: Math.round(keyConf * 100) / 100,
    loudnessCurve: curve.map((v) => Math.round((v / mx) * 100)),
    notes: [
      'Tempo and key are estimates from the audio signal (not a transcription).',
      'Melody/chord transcription from audio (Basic Pitch) and source separation (Demucs) are planned for the server-side processing service.',
    ],
  };
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}
