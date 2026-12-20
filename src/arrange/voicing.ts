import type { ChordQuality, ChordSymbol } from '../core/model';
import { CHORD_INTERVALS, chordPcs, mod12 } from '../core/theory';

/**
 * Voice a chord for an upper-structure instrument (pad, piano RH, strings) with
 * minimal motion from the previous voicing. Returns ascending midi notes.
 * Rules (common-practice and arranging practice):
 *  - include the 3rd (and the 7th for seventh chords); the 5th may be omitted
 *  - avoid doubling the 3rd; avoid close intervals in the low register
 *  - stay under a ceiling (e.g. below the melody) when given
 */
export function voiceChord(
  chord: Pick<ChordSymbol, 'root' | 'quality'>,
  prev: number[] | null,
  range: [number, number],
  n: number,
  opts: { ceiling?: number; spread?: number; target?: number; includeRoot?: boolean } = {},
): number[] {
  const pcs = chordPcs(chord);
  const ints = CHORD_INTERVALS[chord.quality];
  const third = ints.find((i) => i === 3 || i === 4) !== undefined ? mod12(chord.root + ints.find((i) => i === 3 || i === 4)!) : undefined;
  const seventh = ints.find((i) => i === 10 || i === 11 || i === 9) !== undefined && chord.quality !== '6' && chord.quality !== 'min6'
    ? mod12(chord.root + ints.find((i) => i === 10 || i === 11 || i === 9)!) : undefined;
  const ninth = ints.includes(14) ? mod12(chord.root + 2) : undefined;
  const sixth = chord.quality === '6' || chord.quality === 'min6' ? mod12(chord.root + 9) : undefined;
  const hi = Math.min(range[1], opts.ceiling ?? range[1]);
  const lo = range[0];
  const pool: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.includes(mod12(m))) pool.push(m);
  if (pool.length < n) {
    // too narrow: just stack what exists
    return pool.slice(-n);
  }
  const spread = opts.spread ?? 12;
  const center = opts.target ?? (prev && prev.length ? prev.reduce((s, x) => s + x, 0) / prev.length : (lo + hi) / 2);
  let best: number[] = [];
  let bestCost = Infinity;
  const combo: number[] = [];
  const rec = (start: number) => {
    if (combo.length === n) {
      const span = combo[n - 1] - combo[0];
      if (span > spread) return;
      const set = combo.map(mod12);
      let cost = 0;
      if (third !== undefined && !set.includes(third)) cost += 8;
      if (seventh !== undefined && !set.includes(seventh)) cost += 5;
      if (ninth !== undefined && !set.includes(ninth)) cost += 3;
      if (sixth !== undefined && !set.includes(sixth)) cost += 3;
      if (opts.includeRoot && !set.includes(chord.root)) cost += 4;
      if (third !== undefined && set.filter((p) => p === third).length > 1) cost += 4;
      const distinct = new Set(set).size;
      cost += (Math.min(n, pcs.length) - distinct) * 2;
      for (let i = 1; i < n; i++) {
        const iv = combo[i] - combo[i - 1];
        if (iv === 0) cost += 20;
        if (combo[i - 1] < 52 && iv < 7) cost += (52 - combo[i - 1]) * 0.5; // low-interval limit
        if (iv === 1) cost += 3; // minor 2nd clusters only as color
      }
      if (prev && prev.length === n) {
        for (let i = 0; i < n; i++) cost += Math.abs(combo[i] - prev[i]) * 0.6;
      } else {
        const avg = combo.reduce((s, x) => s + x, 0) / n;
        cost += Math.abs(avg - center) * 0.4;
      }
      if (cost < bestCost) { bestCost = cost; best = [...combo]; }
      return;
    }
    for (let i = start; i < pool.length; i++) {
      if (combo.length && pool[i] - combo[0] > spread) break;
      combo.push(pool[i]);
      rec(i + 1);
      combo.pop();
    }
  };
  rec(0);
  return best.length ? best : pool.slice(-n);
}

/** Bass note for a chord (slash bass honoured), placed nearest to a target within a range. */
export function bassNote(chord: Pick<ChordSymbol, 'root' | 'quality' | 'bass'>, target: number, range: [number, number]) {
  const pc = chord.bass ?? chord.root;
  let best = range[0];
  let d = Infinity;
  for (let m = range[0]; m <= range[1]; m++) if (mod12(m) === pc && Math.abs(m - target) < d) { d = Math.abs(m - target); best = m; }
  return best;
}

/** Guitar barre-shape voicing (E-shape on the 6th string or A-shape on the 5th string), concert pitch. */
export function guitarVoicing(chord: Pick<ChordSymbol, 'root' | 'quality' | 'bass'>): number[] {
  const E: Partial<Record<ChordQuality, number[]>> = {
    maj: [0, 7, 12, 16, 19, 24], min: [0, 7, 12, 15, 19, 24], '7': [0, 7, 10, 16, 19, 24], min7: [0, 7, 10, 15, 19, 24],
    sus4: [0, 7, 12, 17, 19, 24], maj7: [0, 7, 11, 16, 19], add9: [0, 7, 12, 16, 19, 26], '6': [0, 7, 9, 16, 19],
  };
  const A: Partial<Record<ChordQuality, number[]>> = {
    maj: [0, 7, 12, 16, 19], min: [0, 7, 12, 15, 19], '7': [0, 7, 10, 16, 19], min7: [0, 7, 10, 15, 19], maj7: [0, 7, 11, 16, 19],
    sus4: [0, 7, 12, 17, 19], sus2: [0, 7, 12, 14, 19], add9: [0, 7, 14, 16, 19], dim: [0, 6, 12, 15], dim7: [0, 6, 9, 15], m7b5: [0, 6, 10, 15],
    aug: [0, 8, 12, 16], '9': [0, 4, 10, 14, 19], maj9: [0, 4, 11, 14, 19], min9: [0, 3, 10, 14, 19], min6: [0, 7, 9, 15, 19], '7sus4': [0, 7, 10, 17, 19],
  };
  const rE = 40 + mod12(chord.root - 4); // root on low E string, fret 0-11
  const rA = 45 + mod12(chord.root - 9); // root on A string
  const fretE = rE - 40;
  const fretA = rA - 45;
  let shape: number[];
  let root: number;
  if (E[chord.quality] && (fretE <= fretA || !A[chord.quality])) { shape = E[chord.quality]!; root = rE; }
  else { shape = A[chord.quality] ?? [0, 7, 12, 16, 19]; root = rA; }
  let notes = shape.map((i) => root + i);
  if (chord.bass !== undefined && chord.bass !== chord.root) {
    let b = root - 12;
    while (mod12(b) !== chord.bass) b++;
    if (b < 40) b += 12;
    notes = [b, ...notes.filter((x) => x > b)];
  }
  return notes.filter((x) => x <= 84);
}
