import type { Mode, Note } from '../core/model';
import { mod12 } from '../core/theory';

// Krumhansl–Kessler key profiles (Krumhansl 1990, "Cognitive Foundations of Musical Pitch").
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]) {
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export function pcHistogram(notes: Note[], from = -Infinity, to = Infinity) {
  const h = new Array(12).fill(0);
  for (const n of notes) {
    if (n.midi === null || n.drum) continue;
    const s = Math.max(n.start, from);
    const e = Math.min(n.start + n.dur, to);
    if (e > s) h[mod12(n.midi)] += e - s;
  }
  return h;
}

export interface KeyEstimate { tonic: number; mode: Mode; correlation: number; rawCorrelation: number; ranking: { tonic: number; mode: Mode; r: number }[] }

export function estimateKey(notes: Note[], hint?: { fifths: number; mode: Mode }, finalPc?: number): KeyEstimate {
  const h = pcHistogram(notes);
  const ranking: { tonic: number; mode: Mode; r: number; raw: number }[] = [];
  for (let t = 0; t < 12; t++) {
    const rot = (p: number[]) => p.map((_, i) => p[mod12(i - t)]);
    ranking.push({ tonic: t, mode: 'major', r: corr(h, rot(KK_MAJOR)), raw: corr(h, rot(KK_MAJOR)) });
    ranking.push({ tonic: t, mode: 'minor', r: corr(h, rot(KK_MINOR)), raw: corr(h, rot(KK_MINOR)) });
  }
  // musical evidence beyond the profile: key signature agreement and final note
  for (const k of ranking) {
    if (hint) {
      const majorOfSig = mod12(hint.fifths * 7);
      const sigTonic = k.mode === 'major' ? majorOfSig : mod12(majorOfSig + 9);
      if (sigTonic === k.tonic) k.r += 0.08;
    }
    if (finalPc !== undefined && finalPc === k.tonic) k.r += 0.06;
  }
  ranking.sort((a, b) => b.r - a.r);
  return { tonic: ranking[0].tonic, mode: ranking[0].mode, correlation: ranking[0].r, rawCorrelation: ranking[0].raw, ranking: ranking.slice(0, 4) };
}
