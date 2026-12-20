import { barLength, type ChordSymbol, type Mode, type Note, type Score } from '../core/model';
import { chordName, fifthsForTonic, keyName, mod12, romanNumeral, tonicFromFifths, isDiatonicTriad } from '../core/theory';
import { estimateKey } from './key';
import { inferChords } from './chords';
import { detectCadence, extractMelody, phrasesToSections, segmentPhrases, type Phrase } from './form';
import { analyzeEmotion, type EmotionalAnalysis } from './emotion';

export interface HarmonyEvent { start: number; measure: number; beat: number; symbol: string; roman: string; source: ChordSymbol['source']; confidence?: number; note?: string }

export interface Analysis {
  key: { tonic: number; mode: Mode; name: string; fifths: number; confidence: number; alternatives: string[]; evidence: string[] };
  meter: { beats: number; beatType: number; description: string };
  tempo: { bpm: number; description: string };
  melody: { partIndex: number; notes: Note[]; range: [number, number]; rangeText: string; text: string[] };
  chords: ChordSymbol[];
  harmony: HarmonyEvent[];
  harmonyFindings: string[];
  phrases: Phrase[];
  form: string;
  emotion: EmotionalAnalysis;
  uncertainties: string[];
  instrumentation: string[];
}

const TEMPO_WORDS: [number, string][] = [[40, 'Largo'], [60, 'Larghetto'], [66, 'Adagio'], [76, 'Andante'], [108, 'Moderato'], [120, 'Allegretto'], [156, 'Allegro'], [176, 'Vivace'], [999, 'Presto']];

export function analyzeScore(score: Score): Analysis {
  const uncertainties: string[] = [...score.importWarnings];
  const all = score.parts.flatMap((p) => p.notes);
  const mel = extractMelody(score);
  const finalNote = mel.notes[mel.notes.length - 1];
  const bassFinal = all.filter((n) => n.midi !== null).reduce<Note | undefined>((acc, n) => (!acc || n.start > acc.start || (n.start === acc.start && (n.midi as number) < (acc.midi as number)) ? n : acc), undefined);
  const est = estimateKey(all, { fifths: score.keyFifths, mode: score.mode }, bassFinal?.midi != null ? mod12(bassFinal.midi) : undefined);
  const sigTonic = tonicFromFifths(score.keyFifths, est.mode);
  const keyEvidence: string[] = [];
  keyEvidence.push(`Key signature: ${score.keyFifths === 0 ? 'no sharps or flats' : `${Math.abs(score.keyFifths)} ${score.keyFifths > 0 ? 'sharp(s)' : 'flat(s)'}`}.`);
  keyEvidence.push(`Pitch-class distribution best matches ${keyName(est.tonic, est.mode, score.keyFifths)} (Krumhansl–Kessler correlation r = ${est.rawCorrelation.toFixed(2)}).`);
  if (finalNote) keyEvidence.push(`Melody ends on ${['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][mod12(finalNote.midi as number)]}.`);
  if (sigTonic !== est.tonic) uncertainties.push(`The notes suggest ${keyName(est.tonic, est.mode, score.keyFifths)}, which differs from the key signature's usual tonic. Please confirm the key.`);
  const confidence = Math.max(0.2, Math.min(0.99, (est.correlation - (est.ranking[1]?.r ?? 0)) * 3 + 0.55));
  if (confidence < 0.6) uncertainties.push(`Key estimate is uncertain (alternatives: ${est.ranking.slice(1, 3).map((k) => keyName(k.tonic, k.mode, score.keyFifths)).join(', ')}).`);
  const tonic = est.tonic;
  const mode = est.mode;
  const fifths = sigTonic === tonic ? score.keyFifths : fifthsForTonic(tonic, mode);

  // chords: notated symbols are authoritative; otherwise infer
  let chords: ChordSymbol[];
  const harmonyFindings: string[] = [];
  if (score.chords.length) {
    chords = score.chords.filter((c) => c.dur > 1e-6);
    const fromAudio = score.importWarnings.some((w) => w.startsWith('This score was transcribed automatically from a recording'));
    harmonyFindings.push(fromAudio ? `Using ${chords.length} chords detected in the recording.` : `Using ${chords.length} chord symbols notated in the file.`);
    if (fromAudio) {
      const low = chords.filter((c) => (c.confidence ?? 1) < 0.45).length;
      uncertainties.push(low ? `Chords were detected from the recording; ${low} of them are doubtful (marked "?"). Check them by ear.` : 'Chords were detected from the recording; check them by ear.');
    }
    // Chord symbols that cover only part of the music (common when a page was
    // read by OMR, or when symbols start after an intro) leave the remaining
    // measures without harmony. Fill those gaps with inferred chords, marked
    // as inferred, instead of treating every note there as a non-chord tone.
    const firstNote = Math.min(...all.filter((n) => n.midi !== null && !n.drum).map((n) => n.start), Infinity);
    const gaps: [number, number][] = [];
    let cur = Number.isFinite(firstNote) ? Math.min(firstNote, chords[0]?.start ?? 0) : 0;
    for (const c of chords) { if (c.start > cur + 1e-3) gaps.push([cur, c.start]); cur = Math.max(cur, c.start + c.dur); }
    if (cur < score.length - 1e-3) gaps.push([cur, score.length]);
    const beatLen = 4 / score.beatType;
    const realGaps = gaps.filter(([a, b]) => b - a >= beatLen - 1e-6 && all.some((n) => n.midi !== null && !n.drum && n.start < b - 1e-6 && n.start + n.dur > a + 1e-6));
    if (realGaps.length) {
      const inferred = inferChords(score, tonic, mode);
      const fill: ChordSymbol[] = [];
      for (const [a, b] of realGaps) {
        for (const c of inferred) {
          const s0 = Math.max(a, c.start);
          const e0 = Math.min(b, c.start + c.dur);
          if (e0 - s0 > 1e-6) fill.push({ ...c, start: s0, dur: e0 - s0 });
        }
      }
      if (fill.length) {
        chords = [...chords, ...fill].sort((x, y) => x.start - y.start);
        const bars = realGaps.reduce((n, [a, b]) => n + (b - a), 0) / barLength(score.beats, score.beatType);
        harmonyFindings.push(`Measures without chord symbols (about ${Math.round(bars)}) were harmonized from the notes (${fill.length} inferred chords).`);
      }
    }
    if (score.importWarnings.some((w) => w.startsWith('This score was read automatically'))) uncertainties.push('Chord symbols in this score were read by optical recognition; compare them with the printed page.');
  } else {
    chords = inferChords(score, tonic, mode);
    const low = chords.filter((c) => (c.confidence ?? 1) < 0.45);
    harmonyFindings.push(`No chord symbols in the file: harmony was inferred from the notes (${chords.length} chords).`);
    if (low.length) uncertainties.push(`${low.length} inferred chord(s) have low confidence (marked "?"); the melody alone does not determine them. Review them in the Analysis tab.`);
    if (score.parts.length === 1 && !score.parts[0].notes.some((n) => (n.staff ?? 1) > 1)) uncertainties.push('Only a single melodic line was provided, so the harmony is a reasonable harmonization, not a transcription of an original accompaniment.');
  }
  const measureIdx = (t: number) => { let k = 0; score.measures.forEach((m, i) => { if (m.start <= t + 1e-6) k = i; }); return k; };
  const beatQ = 4 / score.beatType;
  const harmony: HarmonyEvent[] = chords.map((c) => {
    const mi = measureIdx(c.start);
    const m = score.measures[mi];
    const diat = isDiatonicTriad({ root: c.root, quality: ['7', 'maj7', 'min7', 'add9', '9', 'maj9', 'min9', '6', 'min6'].includes(c.quality) ? (['min7', 'min9', 'min6'].includes(c.quality) ? 'min' : 'maj') : c.quality }, tonic, mode);
    let note: string | undefined;
    const rn = romanNumeral(c, tonic, mode);
    if (rn.includes('/')) note = 'Secondary dominant: tonicizes the chord it resolves to.';
    else if (!diat && /^b/.test(rn)) note = 'Borrowed (modal interchange) or chromatic chord.';
    else if (!diat && c.quality !== '7') note = 'Chromatic chord.';
    return { start: c.start, measure: m?.number ?? 0, beat: Math.round(((c.start - (m?.start ?? 0)) / beatQ) * 100) / 100 + 1, symbol: chordName(c, fifths), roman: rn, source: c.source, confidence: c.confidence, note };
  });
  const secondary = harmony.filter((h) => h.roman.includes('/')).length;
  const borrowed = harmony.filter((h) => /^b/.test(h.roman)).length;
  const sevenths = chords.filter((c) => ['7', 'maj7', 'min7', 'm7b5', 'dim7'].includes(c.quality)).length;
  if (secondary) harmonyFindings.push(`${secondary} secondary dominant(s).`);
  if (borrowed) harmonyFindings.push(`${borrowed} borrowed / chromatic chord(s).`);
  if (sevenths) harmonyFindings.push(`${sevenths} seventh chord(s).`);
  const rhythmPerBar = chords.length / Math.max(1, score.measures.length);
  harmonyFindings.push(`Harmonic rhythm: about ${rhythmPerBar.toFixed(1)} chord change(s) per measure.`);

  const phrases = segmentPhrases(score, mel.notes);
  phrases.forEach((p) => (p.cadence = detectCadence(p, chords, mel.notes, tonic, mode)));
  const form = phrases.map((p) => p.label).join(' ');
  if (!score.sections.length) score.sections = phrasesToSections(phrases);

  const emotion = analyzeEmotion(score, mel.notes, phrases, chords, tonic, mode);
  const pitches = mel.notes.map((n) => n.midi as number);
  const range: [number, number] = pitches.length ? [Math.min(...pitches), Math.max(...pitches)] : [60, 60];
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const nm = (m: number) => `${names[mod12(m)]}${Math.floor(m / 12) - 1}`;
  const steps = pitches.slice(1).filter((p, i) => Math.abs(p - pitches[i]) <= 2).length;
  const melText = [
    `Range ${nm(range[0])}–${nm(range[1])} (${range[1] - range[0]} semitones) – ${range[1] - range[0] <= 12 ? 'singable by a congregation' : range[1] - range[0] <= 15 ? 'wide for a congregation; fine for trained singers' : 'very wide; best for soloist or instrument'}.`,
    `${Math.round((steps / Math.max(1, pitches.length - 1)) * 100)}% stepwise motion (${steps / Math.max(1, pitches.length - 1) > 0.6 ? 'smooth, conjunct melody' : 'many leaps'}).`,
  ];
  if (score.measures[0]?.implicit) melText.push('Begins with an anacrusis (pickup).');

  const tw = TEMPO_WORDS.find(([b]) => score.tempo < b)?.[1] ?? 'Presto';
  const compound = score.beatType === 8 && score.beats % 3 === 0;
  return {
    key: { tonic, mode, name: keyName(tonic, mode, fifths), fifths, confidence: Math.round(confidence * 100) / 100, alternatives: est.ranking.slice(1, 3).map((k) => keyName(k.tonic, k.mode, fifths)), evidence: keyEvidence },
    meter: { beats: score.beats, beatType: score.beatType, description: `${score.beats}/${score.beatType} – ${compound ? 'compound' : 'simple'} ${score.beats === 2 || score.beats === 6 ? 'duple' : score.beats === 3 || score.beats === 9 ? 'triple' : 'quadruple'} meter` },
    tempo: { bpm: score.tempo, description: `♩ = ${score.tempo} (${tw})` },
    melody: { partIndex: mel.partIndex, notes: mel.notes, range, rangeText: `${nm(range[0])}–${nm(range[1])}`, text: melText },
    chords,
    harmony,
    harmonyFindings,
    phrases,
    form,
    emotion,
    uncertainties,
    instrumentation: score.parts.map((p) => `${p.name} (${p.notes.length} notes)`),
  };
}
