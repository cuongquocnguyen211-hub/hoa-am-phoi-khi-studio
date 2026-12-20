import type { ChordQuality, ChordSymbol, Mode, Note, Score } from '../core/model';
import { chordPcs, diatonicTriads, mod12 } from '../core/theory';

interface Candidate { root: number; quality: ChordQuality; prior: number; func: string }

/** Candidate harmonies for a key, with simple priors reflecting common-practice/hymn usage frequency. */
export function candidateChords(tonic: number, mode: Mode): Candidate[] {
  const triads = diatonicTriads(tonic, mode);
  const priors = mode === 'major' ? [0.35, 0.05, -0.15, 0.25, 0.3, 0.1, -0.4] : [0.35, -0.2, 0.05, 0.2, 0.3, 0.1, -0.3];
  const funcs = ['T', 'PD', 'T', 'PD', 'D', 'T', 'D'];
  const c: Candidate[] = triads.map((t, i) => ({ ...t, prior: priors[i], func: `${funcs[i]}${i}` }));
  const V = mod12(tonic + 7);
  c.push({ root: V, quality: '7', prior: 0.0, func: 'D4' });
  // secondary dominants: V/V, V/vi (major) or V/iv
  if (mode === 'major') {
    c.push({ root: mod12(tonic + 2), quality: '7', prior: -0.3, func: 'SD' }); // V7/V
    c.push({ root: mod12(tonic + 4), quality: '7', prior: -0.3, func: 'SD' }); // V7/vi
    c.push({ root: mod12(tonic + 0), quality: '7', prior: -0.35, func: 'SD' }); // V7/IV
    c.push({ root: mod12(tonic + 5), quality: 'min', prior: -0.35, func: 'MI' }); // iv (modal interchange)
    c.push({ root: mod12(tonic + 10), quality: 'maj', prior: -0.35, func: 'MI' }); // bVII
    c.push({ root: mod12(tonic + 2), quality: 'min7', prior: -0.05, func: 'PD1' }); // ii7
  } else {
    c.push({ root: mod12(tonic + 10), quality: 'maj', prior: -0.05, func: 'SUB' }); // VII (natural minor)
    c.push({ root: mod12(tonic + 5), quality: 'maj', prior: -0.35, func: 'MI' }); // IV (dorian)
    c.push({ root: mod12(tonic + 0), quality: '7', prior: -0.35, func: 'SD' }); // V/iv
  }
  return c;
}

function fitScore(notes: Note[], from: number, to: number, cand: Candidate, beatLen: number) {
  const pcs = chordPcs(cand);
  let s = 0;
  let total = 0;
  for (const n of notes) {
    if (n.midi === null || n.drum) continue;
    const a = Math.max(n.start, from);
    const b = Math.min(n.start + n.dur, to);
    if (b <= a) continue;
    let w = b - a;
    // notes that begin on the beat carry more harmonic weight than passing notes
    if (Math.abs(n.start - from) < 1e-6) w *= 1.4;
    if (n.start < from - 1e-6) w *= 0.8; // held over (likely suspension or common tone)
    total += w;
    const pc = mod12(n.midi);
    const idx = pcs.indexOf(pc);
    if (idx === 0) s += 1.0 * w;
    else if (idx === 1) s += 1.05 * w;
    else if (idx === 2) s += 0.9 * w;
    else if (idx >= 3) s += 0.55 * w;
    else s -= 0.9 * w;
  }
  return total ? s / Math.max(total, beatLen * 0.5) : 0;
}

/** Transition preference (functional syntax): positive = idiomatic. */
function transition(a: Candidate, b: Candidate, tonic: number) {
  if (a.root === b.root && a.quality === b.quality) return 0;
  const ra = mod12(a.root - tonic);
  const rb = mod12(b.root - tonic);
  let v = 0;
  if (ra === 7 && rb === 0) v += 0.35;           // V -> I
  if (ra === 7 && rb === 9) v += 0.12;           // V -> vi (deceptive)
  if ((ra === 5 || ra === 2) && rb === 7) v += 0.25; // PD -> D
  if (ra === 0) v += 0.05;                       // I -> anything
  if (ra === 7 && (rb === 5 || rb === 2)) v -= 0.25; // retrogression D -> PD
  if (a.quality === '7' && mod12(a.root + 5) === b.root) v += 0.3; // any dominant resolving down a 5th
  if (mod12(b.root - a.root) === 5) v += 0.08;   // root motion by descending 5th
  return v;
}

/**
 * Infer a chord progression from all sounding notes using a beat grid and a
 * Viterbi search. Returned chords are marked "inferred" with a confidence.
 */
export function inferChords(score: Score, tonic: number, mode: Mode): ChordSymbol[] {
  const notes = score.parts.flatMap((p) => p.notes);
  const compound = score.beatType === 8 && score.beats % 3 === 0;
  const beatLen = compound ? 1.5 : 4 / score.beatType;
  const cands = candidateChords(tonic, mode);
  // grid positions: beats of each measure
  const grid: { start: number; end: number; strength: number; measure: number }[] = [];
  score.measures.forEach((m, mi) => {
    for (let t = m.start, b = 0; t < m.start + m.length - 1e-6; t += beatLen, b++) {
      const end = Math.min(t + beatLen, m.start + m.length);
      const half = score.beats === 4 && b === 2 && !compound;
      grid.push({ start: t, end, strength: b === 0 ? 2 : half ? 1 : 0, measure: mi });
    }
  });
  if (!grid.length) return [];
  const last = grid.length - 1;
  // Viterbi
  const N = cands.length;
  let prevScore = cands.map((c, j) => fitScore(notes, grid[0].start, grid[0].end, c, beatLen) + c.prior + (mod12(c.root - tonic) === 0 && j < 7 ? 0.3 : 0));
  const back: number[][] = [];
  for (let i = 1; i < grid.length; i++) {
    const g = grid[i];
    const cur: number[] = new Array(N).fill(-1e9);
    const bp: number[] = new Array(N).fill(0);
    for (let j = 0; j < N; j++) {
      let fit = fitScore(notes, g.start, g.end, cands[j], beatLen);
      if (i === last && mod12(cands[j].root - tonic) === 0 && j < 7) fit += 1.2; // pieces end on tonic
      for (let k = 0; k < N; k++) {
        const same = j === k;
        const changeCost = same ? 0 : g.strength === 2 ? 0.25 : g.strength === 1 ? 0.55 : 0.95;
        const v = prevScore[k] + fit + (same ? 0 : cands[j].prior) - changeCost + transition(cands[k], cands[j], tonic);
        if (v > cur[j]) { cur[j] = v; bp[j] = k; }
      }
    }
    back.push(bp);
    prevScore = cur;
  }
  let j = prevScore.indexOf(Math.max(...prevScore));
  const path: number[] = [j];
  for (let i = back.length - 1; i >= 0; i--) { j = back[i][j]; path.unshift(j); }

  // merge and compute confidence
  const out: ChordSymbol[] = [];
  path.forEach((ci, i) => {
    const g = grid[i];
    const prev = out[out.length - 1];
    if (prev && prev.root === cands[ci].root && prev.quality === cands[ci].quality) { prev.dur = g.end - prev.start; return; }
    out.push({ start: g.start, dur: g.end - g.start, root: cands[ci].root, quality: cands[ci].quality, source: 'inferred' });
  });
  for (const c of out) {
    const fits = cands.map((cd) => fitScore(notes, c.start, c.start + c.dur, cd, beatLen)).sort((a, b) => b - a);
    const mine = fitScore(notes, c.start, c.start + c.dur, { ...c, prior: 0, func: '' }, beatLen);
    const margin = mine - (fits[1] ?? 0);
    const hasNotes = notes.some((n) => n.midi !== null && n.start < c.start + c.dur && n.start + n.dur > c.start);
    c.confidence = hasNotes ? Math.max(0.1, Math.min(0.95, 0.5 + margin * 0.6 + (mine > 0.8 ? 0.15 : 0))) : 0.1;
  }
  detectBass(score, out);
  return out;
}

/** If the texture has a real bass voice, record inversions (slash chords). */
export function detectBass(score: Score, chords: ChordSymbol[]) {
  const multi = score.parts.length > 1 || score.parts.some((p) => p.notes.some((n) => (n.staff ?? 1) > 1));
  if (!multi) return;
  const notes = score.parts.flatMap((p) => p.notes).filter((n) => n.midi !== null && !n.drum);
  for (const c of chords) {
    const at = notes.filter((n) => n.start <= c.start + 1e-6 && n.start + n.dur > c.start + 1e-6);
    if (at.length < 2) continue;
    const low = at.reduce((a, b) => ((a.midi as number) < (b.midi as number) ? a : b));
    const pc = mod12(low.midi as number);
    if (pc !== c.root && chordPcs(c).includes(pc)) c.bass = pc;
  }
}
