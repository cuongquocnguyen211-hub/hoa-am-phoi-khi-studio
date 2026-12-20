// Turns the transcription server's answer (seconds + beat grid) into the
// app's Score: notes are placed on the detected beats (so rubato does not
// shift bar lines), rounded to 16th notes, and every doubtful measure is
// recorded as an AudioIssue. Nothing is added that the recording did not contain.

import { uid, type ChordQuality, type ChordSymbol, type Measure, type Note, type Part, type Score } from '../core/model';
import { fifthsForTonic } from '../core/theory';
import type { AudioIssue } from './review';

export interface TxNote { start: number; end: number; pitch: number; conf: number }
export interface TxChord { start: number; end: number; beat: number; beats: number; root: number; quality: string; bass: number | null; conf: number }
export interface Transcription {
  duration: number;
  separated: boolean;
  melodyFrom: 'vocals' | 'instrumental' | 'mix';
  tempo: number;
  steadiness: number;
  unsteadyBeats: number[];
  beats: number[];
  beatsPerBar: number;
  downbeatPhase: number;
  meterConfidence: number;
  key: { tonic: number; mode: 'major' | 'minor'; conf: number };
  melody: TxNote[];
  bass: TxNote[];
  chords: TxChord[];
  notes: string[];
  seconds?: number;
  engine?: string;
}

const QUAL: Record<string, ChordQuality> = { maj: 'maj', min: 'min', '7': '7', maj7: 'maj7', min7: 'min7', dim: 'dim', sus4: 'sus4' };
const Q16 = 0.25;
const round16 = (x: number) => Math.round(x / Q16) * Q16;

/** seconds -> beats (quarter notes), piecewise linear over the beat grid */
export function makeTimeMap(beats: number[]) {
  const b = beats.length >= 2 ? beats : [0, 0.5];
  const first = b[1] - b[0];
  const last = b[b.length - 1] - b[b.length - 2];
  return (t: number) => {
    if (t <= b[0]) return (t - b[0]) / first;
    if (t >= b[b.length - 1]) return b.length - 1 + (t - b[b.length - 1]) / last;
    let lo = 0, hi = b.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (b[mid] <= t) lo = mid; else hi = mid; }
    return lo + (t - b[lo]) / (b[lo + 1] - b[lo]);
  };
}

export function transcriptionToScore(tx: Transcription, title: string): { score: Score; issues: AudioIssue[] } {
  const issues: AudioIssue[] = [{ kind: 'source', detail: tx.melodyFrom }];
  if (tx.notes.some((n) => n.startsWith('separation-failed'))) issues.push({ kind: 'separation-failed' });
  if (tx.notes.includes('no-steady-beat')) issues.push({ kind: 'no-beat' });
  const q = makeTimeMap(tx.beats);
  const m = tx.beatsPerBar === 3 ? 3 : 4;
  const phase = ((tx.downbeatPhase % m) + m) % m;

  let moved = 0, dropped = 0;
  const place = (ns: TxNote[]) => {
    const out: (Note & { conf: number })[] = [];
    for (const n of ns) {
      const s0 = q(n.start), e0 = q(n.end);
      const s = round16(s0);
      let e = round16(e0);
      if (e - s < Q16) {
        if (e0 - s0 < Q16 * 0.6) { dropped++; continue; } // slide / vibrato fragment
        e = s + Q16;
      }
      if (Math.abs(s - s0) > 0.06) moved++;
      const prev = out[out.length - 1];
      if (prev && prev.start + prev.dur > s) {
        if (s <= prev.start) { // two notes on the same 16th: keep the stronger
          if (n.conf > prev.conf) out.pop(); else { dropped++; continue; }
        } else prev.dur = s - prev.start;
      }
      out.push({ start: s, dur: e - s, midi: n.pitch, velocity: Math.round(50 + 60 * Math.min(1, n.conf)), conf: n.conf });
    }
    return out;
  };
  const mel = place(tx.melody);
  const bass = place(tx.bass);

  // bar grid: downbeats at phase + k*m (in beats). Start at the bar holding the first sound;
  // if the music starts a beat or more into that bar, the first bar is a pickup.
  const firstChordBeat = tx.chords.length ? tx.chords[0].beat : Infinity;
  const fq = Math.min(mel[0]?.start ?? Infinity, bass[0]?.start ?? Infinity, firstChordBeat);
  const first = Number.isFinite(fq) ? fq : 0;
  const barStart = phase + Math.floor((first - phase) / m) * m;
  const lead = first - barStart;
  const origin = lead >= 1 ? first : barStart;
  const shift = (x: number) => +(x - origin).toFixed(4);

  const chords: ChordSymbol[] = tx.chords.map((c) => {
    const start = shift(Math.max(c.beat, origin));
    return { start, dur: shift(c.beat + c.beats) - start, root: c.root, quality: QUAL[c.quality] ?? 'maj', bass: c.bass ?? undefined, source: 'inferred' as const, confidence: c.conf };
  }).filter((c) => c.dur > 1e-6);

  const allNotes = [...mel, ...bass].map((n) => ({ ...n, start: shift(n.start) })).filter((n) => n.start >= 0);
  const end = Math.max(4, ...allNotes.map((n) => n.start + n.dur), ...chords.map((c) => c.start + c.dur));
  const measures: Measure[] = [];
  let t = 0, num = 1;
  if (lead >= 1 && barStart + m - origin > 1e-6) {
    measures.push({ number: 0, start: 0, length: barStart + m - origin, implicit: true });
    t = barStart + m - origin;
  }
  while (t < end - 1e-6) { measures.push({ number: num++, start: t, length: m }); t += m; }
  const length = t;

  const toPart = (ns: typeof mel, instrumentId: string, name: string): Part => ({
    id: uid(), instrumentId, name, dynamics: [], hairpins: [], texts: [],
    notes: ns.map((n) => ({ start: shift(n.start), dur: n.dur, midi: n.midi, velocity: n.velocity })).filter((n) => n.start >= 0),
  });
  const parts: Part[] = [];
  if (mel.length) parts.push(toPart(mel, tx.melodyFrom === 'vocals' ? 'leadVocal' : 'piano', 'Melody (from recording)'));
  else issues.push({ kind: 'no-melody' });
  if (bass.length) parts.push(toPart(bass, 'bass', 'Bass line (from recording)'));

  // per-measure doubts
  const barOf = (x: number) => { let k = 0; measures.forEach((ms, i) => { if (ms.start <= x + 1e-6) k = i; }); return measures[k]?.number ?? 1; };
  for (const n of mel) if (n.conf < 0.4) issues.push({ kind: 'melody-low', measure: barOf(shift(n.start)) });
  for (const c of chords) if ((c.confidence ?? 1) < 0.45) issues.push({ kind: 'chord-low', measure: barOf(c.start) });
  for (const b of tx.unsteadyBeats ?? []) { const x = shift(b); if (x >= 0 && x < length) issues.push({ kind: 'tempo', measure: barOf(x) }); }
  if (tx.meterConfidence < 0.5) issues.push({ kind: 'meter', detail: String(Math.round(tx.meterConfidence * 100)) });
  if (tx.key.conf < 0.5) issues.push({ kind: 'key', detail: String(Math.round(tx.key.conf * 100)) });
  if (moved) issues.push({ kind: 'quantized', detail: String(moved) });
  if (dropped) issues.push({ kind: 'short', detail: String(dropped) });

  const seen = new Set<string>();
  const unique = issues.filter((i) => { const k = `${i.kind}|${i.measure}|${i.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });

  const score: Score = {
    title, keyFifths: fifthsForTonic(tx.key.tonic, tx.key.mode), mode: tx.key.mode,
    beats: m, beatType: 4, tempo: Math.round(tx.tempo) || 90, measures, chords, parts, sections: [], length, importWarnings: [],
  };
  return { score, issues: unique };
}
