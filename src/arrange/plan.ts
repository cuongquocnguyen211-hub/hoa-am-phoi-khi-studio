import type { ChordQuality, ChordSymbol, Measure, Mode, Note, Score } from '../core/model';
import { chordPcs, mod12, parseChordName } from '../core/theory';
import type { Analysis } from '../analysis/analyze';
import type { StyleDef } from './styles';
import { linesForPass, lyricLineInfo, withLines } from '../core/lyrics';

export interface Span {
  id: string;
  kind: 'intro' | 'pass' | 'ending' | 'interlude' | 'bridge' | 'chorus' | 'spontaneous';
  label: string;
  pass: number;          // -1 for intro/ending
  phrase: number;        // phrase index within pass (-1 intro/ending)
  start: number;
  end: number;
  intensity: number;     // 1..5
  isClimax?: boolean;
  firstOfPass?: boolean;
  lastOfPass?: boolean;
  /** modern form: verse / pre-chorus / chorus half of a pass */
  part?: 'verse' | 'pre' | 'chorus';
  /** modern form: repetition number inside a bridge build or spontaneous loop */
  rep?: number;
}

export interface Plan {
  measures: Measure[];
  spans: Span[];
  chords: ChordSymbol[];
  melody: Note[];          // vocal/lead melody over the passes (lyrics kept)
  introMelody: Note[];     // melody material for the instrumental intro
  length: number;
  passes: number;
  passOffsets: number[];
  reharmNotes: string[];
}

const ROMAN_TAG: Record<string, [number, ChordQuality]> = {
  I: [0, 'maj'], i: [0, 'min'], IV: [5, 'maj'], iv: [5, 'min'], V: [7, 'maj'], V7: [7, '7'], bVI: [8, 'maj'], bVII: [10, 'maj'], ii: [2, 'min'], vi: [9, 'min'],
};

export function buildPlan(score: Score, analysis: Analysis, style: StyleDef, passes: number, withIntro: boolean, withEnding: boolean): Plan {
  const sm = score.measures;
  const barLen = (score.beats * 4) / score.beatType;
  const pickup = sm[0]?.implicit ? sm[0].length : 0;
  const songEnd = score.length;
  const tonic = analysis.key.tonic;
  const mode = analysis.key.mode;
  const measures: Measure[] = [];
  const spans: Span[] = [];
  const chords: ChordSymbol[] = [];
  const melody: Note[] = [];
  let introMelody: Note[] = [];
  const reharmNotes: string[] = [];
  const srcMel = analysis.melody.notes;
  const lyricsPart = score.parts[analysis.melody.partIndex];
  // the melody with lyrics from the original part (skyline keeps lyrics of top notes)
  const melSrc = srcMel.map((n) => ({ ...n, staff: 1, voice: 1 }));
  const lyricInfo = lyricsPart ? lyricLineInfo(score, lyricsPart.notes) : [];
  let t = 0;
  let mnum = pickup && !withIntro ? 0 : 1;

  // ---------- intro: the last phrase of the song, played instrumentally ----------
  const phrases = analysis.phrases;
  if (withIntro && phrases.length) {
    const lastP = phrases[phrases.length - 1];
    let from = sm[Math.max(lastP.measureFrom, pickup ? 1 : 0)].start;
    // limit intro to 4 bars
    const maxBars = style.id === 'faithful' ? 2 : 4;
    const fromIdx = Math.max(sm.length - maxBars, pickup ? 1 : 0);
    from = Math.max(from, sm[fromIdx].start);
    const introLen = Math.ceil((songEnd - from) / barLen - 1e-6) * barLen;
    for (let x = 0; x < introLen - 1e-6; x += barLen) measures.push({ number: mnum++, start: t + x, length: barLen });
    for (const c of analysis.chords) {
      const s = Math.max(c.start, from);
      const e = Math.min(c.start + c.dur, songEnd);
      if (e > s + 1e-6) chords.push({ ...c, start: s - from + t, dur: e - s, source: c.source });
    }
    // extend last chord to fill the intro
    if (chords.length) chords[chords.length - 1].dur = introLen - (chords[chords.length - 1].start - t);
    introMelody = melSrc.filter((n) => n.start >= from - 1e-6).map((n) => ({ ...n, start: n.start - from + t, lyric: undefined, lyricSyllabic: undefined, lyricExtend: undefined, moreLyrics: undefined, artic: n.artic?.filter((a) => a !== 'fermata') }));
    // shorten the final intro note so the pickup (if any) can sound
    spans.push({ id: 'intro', kind: 'intro', label: 'Intro', pass: -1, phrase: -1, start: t, end: t + introLen, intensity: introIntensity(style) });
    t += introLen;
  }

  // ---------- passes (verses) ----------
  const passOffsets: number[] = [];
  const arc = style.arcs[Math.min(3, passes)] ?? style.arcs[3];
  const climaxPhrase = analysis.emotion.climax?.phraseIndex ?? -1;
  for (let k = 0; k < passes; k++) {
    const keepPickupMeasure = k === 0 && !withIntro && pickup > 0;
    const offset = keepPickupMeasure ? t : t - pickup; // song time -> arranged time
    passOffsets.push(offset);
    sm.forEach((m, i) => {
      if (i === 0 && pickup && !keepPickupMeasure) return;
      measures.push({ number: mnum++, start: m.start + offset, length: m.length, time: m.time, fifths: m.fifths, implicit: i === 0 && keepPickupMeasure ? true : undefined });
    });
    const passEnd = songEnd + offset;
    // chords
    const passChords = analysis.chords
      .filter((c) => keepPickupMeasure || c.start + c.dur > pickup + 1e-6)
      .map((c) => {
        const s = keepPickupMeasure ? c.start : Math.max(c.start, pickup);
        return { ...c, start: s + offset, dur: c.start + c.dur - s };
      });
    const level = arc[Math.min(k, arc.length - 1)];
    // spans per phrase
    phrases.forEach((p, pi) => {
      const ps = (pi === 0 ? (keepPickupMeasure ? 0 : pickup) : p.start) + offset;
      const pe = p.end + offset;
      const half = pi >= phrases.length / 2 ? 1 : 0;
      let intensity = level[Math.min(level.length - 1, half)];
      const isFinalPass = k === passes - 1;
      const isClimax = pi === climaxPhrase && isFinalPass;
      if (isClimax && intensity < 5 && level.length === 1) intensity += 1;
      // follow the song's own emotional curve a little (keeps the arrangement responsive to the music)
      const em = analysis.emotion.phrases[pi];
      if (em && em.intensity > 75 && intensity < 5 && isFinalPass) intensity += 0;
      if (em && em.intensity < 25 && intensity > 1 && !isFinalPass) intensity -= 1;
      spans.push({
        id: `p${k}-${pi}`, kind: 'pass', label: `${passes > 1 ? `Verse ${k + 1}` : 'Song'} · ${p.label}`, pass: k, phrase: pi, start: ps, end: pe,
        intensity: Math.max(1, Math.min(5, intensity)), isClimax, firstOfPass: pi === 0, lastOfPass: pi === phrases.length - 1,
      });
    });
    // reharmonization for later passes / higher intensity
    const reharmed = reharmonize(passChords, srcMel.map((n) => ({ ...n, start: n.start + offset })), style, k, passes, tonic, mode, reharmNotes);
    // avoid overlapping the previous pass's chords (pickup region keeps previous final chord)
    const lastPrev = chords[chords.length - 1];
    const firstStart = reharmed[0]?.start ?? passEnd;
    if (lastPrev && lastPrev.start + lastPrev.dur > firstStart) lastPrev.dur = firstStart - lastPrev.start;
    chords.push(...reharmed);
    // melody notes for this pass
    // lyrics: the k-th time through sings verse k (both languages when the verse has a Vietnamese and an English line)
    const lines = linesForPass(lyricInfo, k, passes);
    for (const n of melSrc) melody.push(withLines({ ...n, start: n.start + offset }, lines));
    t = passEnd;
  }

  // the climax is the strongest span of the final pass (ties: the phrase with the melodic high point)
  const finalSpans = spans.filter((s) => s.kind === 'pass' && s.pass === passes - 1);
  spans.forEach((s) => (s.isClimax = false));
  const maxI = Math.max(...finalSpans.map((s) => s.intensity));
  const cands = finalSpans.filter((s) => s.intensity === maxI);
  const chosen = cands.find((s) => s.phrase === climaxPhrase) ?? cands[0];
  if (chosen) chosen.isClimax = true;

  // ---------- ending tag ----------
  if (withEnding && style.endingTag.length) {
    const tagStart = t;
    for (const rn of style.endingTag) {
      const [deg, q] = ROMAN_TAG[rn] ?? [0, 'maj'];
      const quality: ChordQuality = mode === 'minor' && rn === 'I' ? 'min' : q;
      measures.push({ number: mnum++, start: t, length: barLen });
      chords.push({ start: t, dur: barLen, root: mod12(tonic + deg), quality, source: 'arranger' });
      t += barLen;
    }
    // the last tag chord is held an extra bar (fermata)
    measures.push({ number: mnum++, start: t, length: barLen });
    chords[chords.length - 1].dur += barLen;
    t += barLen;
    spans.push({ id: 'ending', kind: 'ending', label: 'Ending', pass: -1, phrase: -1, start: tagStart, end: t, intensity: endingIntensity(style) });
    reharmNotes.push(`Ending tag ${style.endingTag.join('–')} added for a ${style.name} close.`);
  }
  // clean chords
  chords.sort((a, b) => a.start - b.start);
  for (let i = 0; i < chords.length - 1; i++) if (chords[i].start + chords[i].dur > chords[i + 1].start) chords[i].dur = chords[i + 1].start - chords[i].start;
  // melody: truncate overlaps produced by pickups between passes
  melody.sort((a, b) => a.start - b.start);
  for (let i = 0; i < melody.length - 1; i++) if (melody[i].start + melody[i].dur > melody[i + 1].start + 1e-6) melody[i].dur = Math.max(0.25, melody[i + 1].start - melody[i].start);
  if (introMelody.length) {
    const introEnd = spans[0].end;
    const firstMel = melody[0]?.start ?? introEnd;
    introMelody = introMelody.filter((n) => n.start < firstMel - 1e-6);
    const lastI = introMelody[introMelody.length - 1];
    if (lastI && lastI.start + lastI.dur > firstMel) lastI.dur = firstMel - lastI.start;
  }
  return { measures, spans, chords: chords.filter((c) => c.dur > 1e-6), melody, introMelody, length: t, passes, passOffsets, reharmNotes };
}

function introIntensity(style: StyleDef) {
  return style.id === 'band' || style.id === 'gospel' ? 2 : 1;
}
function endingIntensity(style: StyleDef) {
  return style.id === 'gospel' ? 4 : style.id === 'band' ? 3 : style.simple ? 2 : style.id === 'acoustic' || style.form === 'modern' ? 1 : 2;
}

/** Melody-safe reharmonization according to the style's harmonic language. */
export function reharmonize(chords: ChordSymbol[], melody: Note[], style: StyleDef, pass: number, passes: number, tonic: number, mode: Mode, notes: string[]): ChordSymbol[] {
  if (style.reharm === 'none') return chords;
  const out: ChordSymbol[] = chords.map((c) => ({ ...c }));
  const finalPass = pass === passes - 1;
  if (pass === 0 && passes > 1 && style.reharm !== 'classical') return out; // first verse keeps the original harmony
  const melIn = (c: ChordSymbol) => melody.filter((n) => n.start < c.start + c.dur - 1e-6 && n.start + n.dur > c.start + 1e-6).map((n) => mod12(n.midi as number));
  const fits = (pcsNew: number[], c: ChordSymbol, allowTensions: number[] = []) =>
    melIn(c).every((p) => pcsNew.includes(p) || allowTensions.includes(mod12(p - c.root)) || mod12(p - c.root) === 2);
  let count = 0;
  const rel = (c: ChordSymbol) => mod12(c.root - tonic);
  const result: ChordSymbol[] = [];
  out.forEach((c, i) => {
    const next = out[i + 1];
    if (c.source === 'notated' && style.reharm === 'classical') { result.push(c); return; }
    const r = rel(c);
    let q: ChordQuality = c.quality;
    if (style.reharm === 'gospel') {
      if (c.quality === 'maj' && r === 0 && fits(chordPcs({ root: c.root, quality: '6' }), c)) q = melIn(c).includes(mod12(c.root + 11)) ? 'maj7' : '6';
      else if (c.quality === 'maj' && r === 5 && fits(chordPcs({ root: c.root, quality: 'maj7' }), c)) q = 'maj7';
      else if ((c.quality === 'maj' || c.quality === '7') && r === 7 && fits(chordPcs({ root: c.root, quality: '9' }), c)) q = '9';
      else if (c.quality === 'min' && fits(chordPcs({ root: c.root, quality: 'min7' }), c)) q = 'min7';
      // passing secondary dominant on the last beat before a strong target
      if (next && c.dur >= 2 && rel(next) !== 0 && next.quality !== 'dim') {
        const sd: ChordSymbol = { start: c.start + c.dur - 1, dur: 1, root: mod12(next.root + 7), quality: '7', source: 'arranger' };
        const melAt = melody.filter((n) => n.start < sd.start + 1 - 1e-6 && n.start + n.dur > sd.start + 1e-6).map((n) => mod12(n.midi as number));
        if (melAt.every((p) => chordPcs(sd).includes(p) || mod12(p - sd.root) === 2)) {
          result.push({ ...c, quality: q, dur: c.dur - 1, source: 'arranger' });
          result.push(sd);
          count++;
          return;
        }
      }
    } else if (style.reharm === 'color') {
      if (c.quality === 'maj' && (r === 0 || r === 5) && fits(chordPcs({ root: c.root, quality: 'add9' }), c)) q = 'add9';
      else if (c.quality === 'min' && r === 9 && fits(chordPcs({ root: c.root, quality: 'min7' }), c)) q = 'min7';
      // V sus4 -> V at cadences: split long dominant chords
      if ((c.quality === 'maj' || c.quality === '7') && r === 7 && c.dur >= 2 && finalPass) {
        const first = { ...c, dur: c.dur / 2, quality: 'sus4' as ChordQuality, source: 'arranger' as const };
        if (fits(chordPcs(first), first)) {
          result.push(first, { ...c, start: c.start + c.dur / 2, dur: c.dur / 2, source: 'arranger' });
          count++;
          return;
        }
      }
    } else if (style.reharm === 'classical') {
      if ((c.quality === 'maj') && r === 7 && fits(chordPcs({ root: c.root, quality: '7' }), c)) q = '7';
      if (c.quality === 'maj' && r === 5 && mode === 'major' && fits(chordPcs({ root: mod12(tonic + 2), quality: 'min' }), c) && next && rel(next) === 7) {
        result.push({ ...c, root: mod12(tonic + 2), quality: 'min', bass: c.root, source: 'arranger' }); // ii6 for IV before V
        count++;
        return;
      }
    } else if (style.reharm === 'modern') {
      const m = modernColor(c, next, r, melIn(c), melody, finalPass, fits);
      if (m) { result.push(...m); count++; return; }
    } else if (style.reharm === 'cinematic' && finalPass) {
      // modal interchange: IV -> iv when the melody allows (no major 6th scale degree sounding)
      if (c.quality === 'maj' && r === 5 && mode === 'major' && next && rel(next) === 0 && fits(chordPcs({ root: c.root, quality: 'min' }), c)) q = 'min';
    }
    if (q !== c.quality) { count++; result.push({ ...c, quality: q, source: 'arranger' }); }
    else result.push(c);
  });
  if (count) notes.push(`${style.name}: ${count} melody-safe harmonic change(s) in ${passes > 1 ? `verse ${pass + 1}` : 'the arrangement'} (checked against every melody note).`);
  return result;
}

export function chordAtTime(chords: ChordSymbol[], t: number): ChordSymbol {
  let c = chords[0];
  for (const x of chords) { if (x.start <= t + 1e-6) c = x; else break; }
  return c;
}

export function parseTag(name: string) {
  return parseChordName(name);
}

/**
 * Modern worship colors (melody-checked): I/IV add9 (IV maj7 when the melody
 * sings its 7th), m7 on ii/iii/vi, Vsus4–V at cadences, and a gospel lift:
 * the last beat of a long I before IV becomes I7 (V7/IV).
 */
function modernColor(c: ChordSymbol, next: ChordSymbol | undefined, r: number, mel: number[], melody: Note[], finalPass: boolean, fits: (pcs: number[], c: ChordSymbol, tens?: number[]) => boolean): ChordSymbol[] | null {
  const arr = (x: Partial<ChordSymbol>): ChordSymbol => ({ ...c, ...x, source: 'arranger' });
  let q: ChordQuality = c.quality;
  if (c.quality === 'maj' && r === 5) q = mel.includes(mod12(c.root + 11)) && fits(chordPcs({ root: c.root, quality: 'maj7' }), c) ? 'maj7' : fits(chordPcs({ root: c.root, quality: 'add9' }), c) ? 'add9' : 'maj';
  else if (c.quality === 'maj' && r === 0 && fits(chordPcs({ root: c.root, quality: 'add9' }), c)) q = 'add9';
  else if (c.quality === 'min' && (r === 9 || r === 2 || r === 4) && fits(chordPcs({ root: c.root, quality: 'min7' }), c)) q = 'min7';
  const nextRel = next ? mod12(next.root - (c.root - r)) : -1;
  // gospel lift into IV
  if (c.quality === 'maj' && r === 0 && next && nextRel === 5 && next.quality !== 'min' && c.dur >= 2 - 1e-6) {
    const lift: ChordSymbol = { start: c.start + c.dur - 1, dur: 1, root: c.root, quality: '7', source: 'arranger' };
    const at = melody.filter((n) => n.start < lift.start + 1 - 1e-6 && n.start + n.dur > lift.start + 1e-6).map((n) => mod12(n.midi as number));
    if (at.every((p) => chordPcs(lift).includes(p) || mod12(p - lift.root) === 2)) return [arr({ quality: q, dur: c.dur - 1 }), lift];
  }
  // Vsus4 – V at cadences into I
  if ((c.quality === 'maj' || c.quality === '7') && r === 7 && c.dur >= 2 - 1e-6 && next && nextRel === 0 && (finalPass || c.dur >= 4 - 1e-6)) {
    const first = arr({ dur: c.dur / 2, quality: 'sus4' });
    if (fits(chordPcs(first), first)) return [first, { ...c, start: c.start + c.dur / 2, dur: c.dur / 2, source: 'arranger' }];
  }
  return q !== c.quality ? [arr({ quality: q })] : null;
}
