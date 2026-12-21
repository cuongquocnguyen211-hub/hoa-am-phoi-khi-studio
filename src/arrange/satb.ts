import type { ChordSymbol, Note } from '../core/model';
import { CHORD_INTERVALS, chordPcs, mod12 } from '../core/theory';

// Four-part (SATB) harmonization with the soprano fixed as the melody.
// Implements the standard rules summarised in the project references
// ("Quick-and-dirty summary of strict note-against-note counterpoint in FOUR
// voices"; Open Music Theory, part-writing chapters):
//   - ranges: S C4–G5, A G3–D5, T C3–G4, B E2–C4
//   - spacing: S–A and A–T within an octave, T–B within a 12th
//   - no voice crossing; no parallel 5ths/8ves (or by contrary motion);
//     avoid hidden 5ths/8ves in outer voices with a soprano leap
//   - complete chords (5th may be omitted), double the root, never the leading tone
//   - chordal 7ths resolve down by step; leading tone resolves up in outer voices
//   - minimal motion in inner voices
// Solved with dynamic programming over candidate voicings.

export const SATB_RANGES = { S: [60, 79], A: [55, 74], T: [48, 67], B: [40, 60] } as const;

export interface SATBEvent { start: number; dur: number; chord: ChordSymbol; s: number; lyric?: string; syll?: Note['lyricSyllabic']; nct: boolean; src?: Note }
export interface Voicing { s: number; a: number; t: number; b: number }

interface Cand extends Voicing { cost: number }

function candidates(ev: SATBEvent, leadingTone: number): Cand[] {
  const pcs = chordPcs(ev.chord);
  const ints = CHORD_INTERVALS[ev.chord.quality];
  const triadPcs = pcs.slice(0, 3);
  const third = mod12(ev.chord.root + (ints[1] ?? 4));
  const seventh = ints.length > 3 && ints[3] < 12 ? mod12(ev.chord.root + ints[3]) : undefined;
  const out: Cand[] = [];
  const inRange = (r: readonly [number, number] | readonly number[], pcsAllowed: number[]) => {
    const a: number[] = [];
    for (let m = r[0]; m <= r[1]; m++) if (pcsAllowed.includes(mod12(m))) a.push(m);
    return a;
  };
  const bassPcs = ev.chord.bass !== undefined ? [ev.chord.bass] : [ev.chord.root, third];
  const usable = pcs.filter((p) => mod12(p - ev.chord.root) !== 2 || ev.chord.quality === 'sus2'); // drop 9ths in 4 voices
  for (const b of inRange(SATB_RANGES.B, bassPcs)) {
    for (const t of inRange(SATB_RANGES.T, usable)) {
      if (t < b || t - b > 19) continue;
      for (const a of inRange(SATB_RANGES.A, usable)) {
        if (a < t || a - t > 12 || a > ev.s || ev.s - a > 12) continue;
        const set = [ev.s, a, t, b].map(mod12);
        let cost = 0;
        if (!ev.nct || pcs.includes(mod12(ev.s))) {
          if (!set.includes(third)) cost += 30;
          if (!set.includes(ev.chord.root)) cost += 12;
          if (seventh !== undefined && !set.includes(seventh)) cost += 6;
          if (!set.includes(triadPcs[2])) cost += 2; // omitted 5th is fine
        } else {
          // melody is a non-chord tone: lower voices must still spell the chord
          const lower = [a, t, b].map(mod12);
          if (!lower.includes(third)) cost += 20;
          if (!lower.includes(ev.chord.root)) cost += 10;
        }
        if (set.filter((p) => p === leadingTone).length > 1 && (mod12(ev.chord.root - leadingTone) === 8 || pcs.includes(leadingTone))) cost += 25;
        if (seventh !== undefined && set.filter((p) => p === seventh).length > 1) cost += 15;
        if (set.filter((p) => p === third).length > 1 && ev.chord.quality !== 'min') cost += 4;
        if (mod12(b) !== ev.chord.root && ev.chord.bass === undefined) cost += 3; // prefer root position unless asked
        if (t > 64) cost += (t - 64) * 1.5; // tenor tessitura
        if (a > 70) cost += (a - 70);
        if (b < 43) cost += (43 - b);
        out.push({ s: ev.s, a, t, b, cost });
      }
    }
  }
  return out;
}

const isP = (x: number, y: number, iv: number) => mod12(x - y) === iv;

function transitionCost(p: Voicing, c: Voicing, prevEv: SATBEvent, ev: SATBEvent, leadingTone: number): number {
  let cost = 0;
  const pv = [p.s, p.a, p.t, p.b];
  const cv = [c.s, c.a, c.t, c.b];
  // motion
  cost += Math.abs(c.a - p.a) * 0.8 + Math.abs(c.t - p.t) * 0.8 + Math.abs(c.b - p.b) * 0.25;
  if (Math.abs(c.a - p.a) > 7) cost += 8;
  if (Math.abs(c.t - p.t) > 7) cost += 8;
  if (Math.abs(c.b - p.b) > 12) cost += 10;
  // parallels
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const moved = pv[i] !== cv[i] || pv[j] !== cv[j];
    if (!moved) continue;
    for (const iv of [0, 7]) {
      if (isP(pv[i], pv[j], iv) && isP(cv[i], cv[j], iv) && !(pv[i] === cv[i] && pv[j] === cv[j])) cost += 60;
    }
  }
  // overlap / crossing with previous chord
  if (c.a > p.s || c.t > p.a || c.b > p.t || c.a < p.t || c.t < p.b) cost += 6;
  // hidden 5ths/8ves in outer voices (similar motion into perfect interval with soprano leap)
  const sDir = Math.sign(c.s - p.s);
  const bDir = Math.sign(c.b - p.b);
  if (sDir !== 0 && sDir === bDir && (isP(c.s, c.b, 0) || isP(c.s, c.b, 7)) && Math.abs(c.s - p.s) > 2) cost += 8;
  // tendency tones
  const pSeventh = (() => {
    const ints = CHORD_INTERVALS[prevEv.chord.quality];
    return ints.length > 3 && ints[3] < 12 ? mod12(prevEv.chord.root + ints[3]) : undefined;
  })();
  const chordChanged = prevEv.chord.root !== ev.chord.root || prevEv.chord.quality !== ev.chord.quality;
  for (let i = 1; i < 4; i++) {
    if (!chordChanged) break;
    if (pSeventh !== undefined && mod12(pv[i]) === pSeventh && !(cv[i] < pv[i] && pv[i] - cv[i] <= 2)) cost += 10;
    if (i !== 3 && mod12(pv[i]) === leadingTone && mod12(ev.chord.root) === mod12(leadingTone + 1) && cv[i] !== pv[i] + 1) cost += 4;
  }
  if (mod12(p.b) === leadingTone && mod12(ev.chord.root) === mod12(leadingTone + 1) && c.b !== p.b + 1) cost += 6;
  // common tones held in inner voices are good
  if (c.a === p.a) cost -= 0.5;
  if (c.t === p.t) cost -= 0.5;
  return cost;
}

export function harmonizeSATB(events: SATBEvent[], tonic: number): Voicing[] {
  if (!events.length) return [];
  const leadingTone = mod12(tonic - 1);
  const cands = events.map((e) => {
    const c = candidates(e, leadingTone);
    if (c.length) return c;
    // fallback: relax constraints (very high/low melody)
    const s = e.s;
    return [{ s, a: s - 4, t: s - 9, b: bestBass(e), cost: 50 }];
  });
  const dp: number[][] = [cands[0].map((c) => c.cost)];
  const bp: number[][] = [cands[0].map(() => -1)];
  for (let i = 1; i < events.length; i++) {
    const row: number[] = [];
    const brow: number[] = [];
    for (const c of cands[i]) {
      let best = Infinity;
      let bi = 0;
      cands[i - 1].forEach((p, k) => {
        const v = dp[i - 1][k] + transitionCost(p, c, events[i - 1], events[i], leadingTone);
        if (v < best) { best = v; bi = k; }
      });
      row.push(best + c.cost);
      brow.push(bi);
    }
    dp.push(row);
    bp.push(brow);
  }
  const last = dp.length - 1;
  let k = dp[last].indexOf(Math.min(...dp[last]));
  const res: Voicing[] = [];
  for (let i = last; i >= 0; i--) {
    const c = cands[i][k];
    res.unshift({ s: c.s, a: c.a, t: c.t, b: c.b });
    k = bp[i][k];
  }
  return res;
}

function bestBass(e: SATBEvent) {
  let m = 48 + mod12((e.chord.bass ?? e.chord.root) - 48);
  if (m > 55) m -= 12;
  return m;
}

/** Report voice-leading problems in an SATB realization (used by QC). */
export function checkSATB(v: Voicing[], times: number[]): { at: number; msg: string }[] {
  const out: { at: number; msg: string }[] = [];
  const names = ['S', 'A', 'T', 'B'];
  for (let i = 1; i < v.length; i++) {
    const p = [v[i - 1].s, v[i - 1].a, v[i - 1].t, v[i - 1].b];
    const c = [v[i].s, v[i].a, v[i].t, v[i].b];
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
      if (p[a] === c[a] && p[b] === c[b]) continue;
      if (isP(p[a], p[b], 7) && isP(c[a], c[b], 7)) out.push({ at: times[i], msg: `Parallel 5ths ${names[a]}–${names[b]}` });
      if (isP(p[a], p[b], 0) && isP(c[a], c[b], 0) && p[a] !== p[b]) out.push({ at: times[i], msg: `Parallel octaves ${names[a]}–${names[b]}` });
    }
    if (c[1] > c[0] || c[2] > c[1] || c[3] > c[2]) out.push({ at: times[i], msg: 'Voice crossing' });
    if (c[0] - c[1] > 12 || c[1] - c[2] > 12) out.push({ at: times[i], msg: 'Spacing greater than an octave between upper voices' });
  }
  return out;
}
