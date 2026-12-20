import type { ChordSymbol, Mode, Note, Score, Section } from '../core/model';
import { chordPcs, mod12 } from '../core/theory';

/** Pick the melody: a part with lyrics, a vocal/soprano part, else the top line (skyline) of the first part. */
export function extractMelody(score: Score): { partIndex: number; notes: Note[] } {
  let idx = score.parts.findIndex((p) => p.notes.some((n) => n.lyric));
  if (idx < 0) idx = score.parts.findIndex((p) => ['leadVocal', 'soprano', 'violin', 'flute'].includes(p.instrumentId));
  if (idx < 0) idx = 0;
  const part = score.parts[idx];
  if (!part) return { partIndex: -1, notes: [] };
  const staff1 = part.notes.filter((n) => n.midi !== null && (n.staff ?? 1) === 1 && !n.drum);
  // skyline: highest note at each onset, truncated by the next onset
  const byStart = new Map<number, Note>();
  for (const n of staff1) {
    const k = Math.round(n.start * 48) / 48;
    const cur = byStart.get(k);
    if (!cur || (n.midi as number) > (cur.midi as number)) byStart.set(k, n);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  const notes = starts.map((s, i) => {
    const n = { ...byStart.get(s)! };
    const next = starts[i + 1];
    if (next !== undefined && n.start + n.dur > next) n.dur = next - n.start;
    return n;
  });
  return { partIndex: idx, notes };
}

export interface Phrase {
  index: number;
  start: number;
  end: number;
  measureFrom: number;
  measureTo: number;
  label: string;
  similarTo?: number;
  cadence?: Cadence;
}

export interface Cadence { type: 'PAC' | 'IAC' | 'HC' | 'plagal' | 'deceptive' | 'none'; at: number; description: string }

function sampleContour(mel: Note[], from: number, to: number, step = 0.5) {
  const out: number[] = [];
  for (let t = from; t < to - 1e-6; t += step) {
    const n = mel.find((x) => x.start <= t + 1e-6 && x.start + x.dur > t + 1e-6);
    out.push(n ? (n.midi as number) : NaN);
  }
  return out;
}

function similarity(a: number[], b: number[]) {
  const len = Math.min(a.length, b.length);
  if (!len) return 0;
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < len; i++) {
    if (isNaN(a[i]) && isNaN(b[i])) { sum += 1; cnt++; continue; }
    if (isNaN(a[i]) || isNaN(b[i])) { cnt++; continue; }
    const d = Math.abs(a[i] - b[i]);
    sum += d === 0 ? 1 : d <= 2 ? 0.5 : 0;
    cnt++;
  }
  return sum / cnt;
}

export function segmentPhrases(score: Score, melody: Note[]): Phrase[] {
  const ms = score.measures;
  if (!ms.length) return [];
  const firstFull = ms[0].implicit ? 1 : 0;
  const full = ms.length - firstFull;
  const barLen = (score.beats * 4) / score.beatType;
  // Base phrase length: 4 bars (2 in very short pieces, 8 if bars are very short e.g. fast 2/4 or 6/8 at 1-beat feel)
  let L = full >= 8 ? 4 : 2;
  if (barLen <= 2 && full >= 16) L = 8;
  const boundaries: number[] = [];
  for (let i = firstFull; i < ms.length; ) {
    let len = L;
    // phrase extension: if the melody is still moving across the boundary but a long note/rest ends a bar shortly after, extend
    const endIdx = Math.min(ms.length - 1, i + len - 1);
    const endT = ms[endIdx].start + ms[endIdx].length;
    const lastBar = ms[endIdx];
    const inLast = melody.filter((n) => n.start + n.dur > lastBar.start + 1e-6 && n.start < endT - 1e-6);
    const lastNote = inLast[inLast.length - 1];
    const restAfter = lastNote ? endT - (lastNote.start + lastNote.dur) : barLen;
    const longEnd = !inLast.length || inLast.some((n) => n.dur >= barLen * 0.5) || restAfter > 0.4;
    if (!longEnd && endIdx + 1 < ms.length) {
      // look one or two bars ahead for a cadential long note
      for (let extra = 1; extra <= 2 && endIdx + extra < ms.length; extra++) {
        const m = ms[endIdx + extra];
        const ln = melody.filter((n) => n.start >= m.start - 1e-6 && n.start < m.start + m.length - 1e-6);
        if (ln.some((n) => n.dur >= barLen * 0.5)) { len += extra; break; }
      }
    }
    boundaries.push(i);
    i += len;
  }
  const phrases: Phrase[] = boundaries.map((b, k) => {
    const to = Math.min(ms.length - 1, (boundaries[k + 1] ?? ms.length) - 1);
    const from = k === 0 ? 0 : b; // pickup belongs to first phrase
    return { index: k, start: ms[from].start, end: ms[to].start + ms[to].length, measureFrom: from, measureTo: to, label: '' };
  });
  // merge a too-short final phrase (1 bar) into the previous one
  if (phrases.length > 1) {
    const lastP = phrases[phrases.length - 1];
    if (lastP.measureTo - lastP.measureFrom < 1) {
      const prev = phrases[phrases.length - 2];
      prev.end = lastP.end; prev.measureTo = lastP.measureTo;
      phrases.pop();
    }
  }
  // label by melodic similarity
  const contours = phrases.map((p) => sampleContour(melody, ms[p.measureFrom === 0 && ms[0].implicit && phrases.length > 1 ? 1 : p.measureFrom].start, p.end));
  let next = 0;
  const letters = 'ABCDEFGH';
  phrases.forEach((p, i) => {
    let best = -1;
    let bestSim = 0;
    for (let j = 0; j < i; j++) {
      const s = similarity(contours[i], contours[j]);
      if (s > bestSim) { bestSim = s; best = j; }
    }
    if (best >= 0 && bestSim >= 0.88) { p.label = phrases[best].label.replace(/'+$/, ''); p.similarTo = best; }
    else if (best >= 0 && bestSim >= 0.5) {
      // same opening, different continuation -> prime
      const half = Math.floor(contours[i].length / 2);
      const s1 = similarity(contours[i].slice(0, half), contours[best].slice(0, half));
      if (s1 >= 0.75 || bestSim >= 0.75) { p.label = phrases[best].label.replace(/'+$/, '') + "'"; p.similarTo = best; }
    }
    if (!p.label) p.label = letters[next++ % letters.length];
  });
  return phrases;
}

export function chordAt(chords: ChordSymbol[], t: number) {
  for (let i = chords.length - 1; i >= 0; i--) if (chords[i].start <= t + 1e-6) return chords[i];
  return chords[0];
}

export function detectCadence(phrase: Phrase, chords: ChordSymbol[], melody: Note[], tonic: number, mode: Mode): Cadence {
  const inPhrase = chords.filter((c) => c.start < phrase.end - 1e-6 && c.start + c.dur > phrase.start + 1e-6);
  if (inPhrase.length < 2) return { type: 'none', at: phrase.end, description: 'No clear cadence (harmony static).' };
  const last = inPhrase[inPhrase.length - 1];
  const pen = inPhrase[inPhrase.length - 2];
  const rl = mod12(last.root - tonic);
  const rp = mod12(pen.root - tonic);
  const lastMel = melody.filter((n) => n.start < phrase.end - 1e-6).pop();
  const melPc = lastMel ? mod12(lastMel.midi as number) : -1;
  const dom = rp === 7 || (rp === 11 && (pen.quality === 'dim' || pen.quality === 'dim7'));
  if (dom && rl === 0) {
    const pac = melPc === tonic && (last.bass === undefined || last.bass === last.root) && (pen.bass === undefined || pen.bass === pen.root);
    return pac ? { type: 'PAC', at: last.start, description: 'Perfect authentic cadence (V–I, tonic in the melody): strong closure.' }
      : { type: 'IAC', at: last.start, description: 'Imperfect authentic cadence (V–I, melody not on the tonic or inverted chords): closure, but less final.' };
  }
  if (rl === 7 && (last.quality === 'maj' || last.quality === '7')) return { type: 'HC', at: last.start, description: 'Half cadence (ends on V): open, expectant, the phrase asks to continue.' };
  if (rp === 5 && rl === 0) return { type: 'plagal', at: last.start, description: 'Plagal cadence (IV–I): gentle, "Amen" quality of rest.' };
  if (dom && (rl === 9 || rl === 8)) return { type: 'deceptive', at: last.start, description: 'Deceptive cadence (V–vi): expected resolution is withheld.' };
  if (rl === 0) return { type: 'IAC', at: last.start, description: 'Phrase ends on the tonic chord (weak closure; not approached from V).' };
  return { type: 'none', at: last.start, description: `Phrase ends on a non-tonic, non-dominant chord.` };
}

export function phrasesToSections(phrases: Phrase[]): Section[] {
  return phrases.map((p, i) => ({
    id: `s${i}`, label: `Phrase ${i + 1} (${p.label})`, start: p.start, end: p.end, measureFrom: p.measureFrom, measureTo: p.measureTo,
    rehearsal: String.fromCharCode(65 + i),
  }));
}

export function isChordTone(midi: number, c: ChordSymbol | undefined) {
  return !!c && chordPcs(c).includes(mod12(midi));
}
