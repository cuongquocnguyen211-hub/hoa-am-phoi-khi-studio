import type { ChordSymbol, Mode, Note, Score } from '../core/model';
import { mod12, scalePcs } from '../core/theory';
import { isChordTone, type Phrase } from './form';

// Emotion model. Musical cues -> valence / arousal / tension follow the
// widely replicated cue research summarised by Gabrielsson & Lindström (2010)
// and Juslin & Laukka (2004): mode, tempo, register, loudness, articulation,
// melodic contour/intervals, harmonic dissonance and cadence closure.
// The output separates OBSERVATIONS (measurable evidence) from
// INTERPRETATIONS (possible emotional readings). The app never claims a
// composer's intention unless the file documents it.

export const EMOTIONS = ['joy', 'peace', 'hope', 'longing', 'sadness', 'sorrow', 'reverence', 'awe', 'triumph', 'intimacy', 'tension', 'release'] as const;
export type Emotion = (typeof EMOTIONS)[number];

export interface PhraseEmotion {
  phraseIndex: number;
  start: number;
  end: number;
  label: string;
  valence: number;   // -1..1
  arousal: number;   // 0..1
  tension: number;   // 0..1
  intensity: number; // 0..100 for the journey map
  emotions: { emotion: Emotion; score: number }[];
  observations: string[];
  interpretation: string;
}

export interface EmotionalAnalysis {
  phrases: PhraseEmotion[];
  overall: { emotions: { emotion: Emotion; score: number }[]; summary: string };
  climax: { phraseIndex: number; measure: number; pitch: number } | null;
  composerIntent: string;
  method: string;
}

const DYN_LEVEL: Record<string, number> = { pp: 0.1, p: 0.25, mp: 0.4, mf: 0.55, f: 0.75, ff: 0.95 };

export function analyzeEmotion(score: Score, melody: Note[], phrases: Phrase[], chords: ChordSymbol[], tonic: number, mode: Mode): EmotionalAnalysis {
  const allPitches = melody.map((n) => n.midi as number);
  const globalMean = allPitches.reduce((s, x) => s + x, 0) / Math.max(1, allPitches.length);
  const globalMax = Math.max(...allPitches);
  const globalMin = Math.min(...allPitches);
  const scale = scalePcs(tonic, mode);
  const dyns = score.parts.flatMap((p) => p.dynamics).sort((a, b) => a.start - b.start);
  const tempo = score.tempo;
  const beatQ = 4 / score.beatType;

  let climax: EmotionalAnalysis['climax'] = null;
  const res: PhraseEmotion[] = phrases.map((p) => {
    const mel = melody.filter((n) => n.start >= p.start - 1e-6 && n.start < p.end - 1e-6);
    const ch = chords.filter((c) => c.start < p.end - 1e-6 && c.start + c.dur > p.start + 1e-6);
    const obs: string[] = [];
    const pitches = mel.map((n) => n.midi as number);
    const mean = pitches.reduce((s, x) => s + x, 0) / Math.max(1, pitches.length);
    const hi = Math.max(...pitches);
    const lo = Math.min(...pitches);
    const durBeats = (p.end - p.start) / beatQ;
    const density = mel.length / Math.max(1, durBeats); // notes per beat
    const intervals = pitches.slice(1).map((x, i) => x - pitches[i]);
    const leapsUp = intervals.filter((d) => d >= 5).length;
    const bigLeaps = intervals.filter((d) => Math.abs(d) >= 5).length;
    const contour = pitches.length > 1 ? (pitches[pitches.length - 1] - pitches[0]) : 0;
    const firstHalf = pitches.slice(0, Math.ceil(pitches.length / 2));
    const peakIdx = pitches.indexOf(hi);
    const minorChords = ch.filter((c) => ['min', 'min7', 'min9', 'min6'].includes(c.quality)).reduce((s, c) => s + c.dur, 0);
    const chordTime = ch.reduce((s, c) => s + c.dur, 0) || 1;
    const minorShare = minorChords / chordTime;
    const domTension = ch.filter((c) => ['7', 'dim', 'dim7', 'm7b5', 'aug', '9'].includes(c.quality) || mod12(c.root - tonic) === 7).reduce((s, c) => s + c.dur, 0) / chordTime;
    const chromatic = mel.filter((n) => !scale.includes(mod12(n.midi as number))).length / Math.max(1, mel.length);
    const nct = !ch.length ? 0 : mel.filter((n) => !isChordTone(n.midi as number, ch.find((c) => c.start <= n.start + 1e-6 && c.start + c.dur > n.start + 1e-6))).length / Math.max(1, mel.length);
    const borrowed = ch.filter((c) => c.source !== 'notated' ? false : true).length;
    const dynHere = dyns.filter((d) => d.start <= p.end).pop();
    const loud = dynHere ? DYN_LEVEL[dynHere.mark] : 0.5;

    // ---------- observations (measurable) ----------
    obs.push(`Melody range ${noteSpan(lo, hi)} (${hi - lo} semitones), average pitch ${mean > globalMean + 1.5 ? 'higher than' : mean < globalMean - 1.5 ? 'lower than' : 'close to'} the song's average.`);
    obs.push(`Rhythmic activity: ${density.toFixed(2)} melody notes per beat at ♩=${tempo} (${density < 0.8 ? 'sustained, unhurried' : density > 1.5 ? 'busy, energetic' : 'moderate'}).`);
    if (contour > 2) obs.push(`Overall contour rises ${contour} semitones from start to end of the phrase.`);
    else if (contour < -2) obs.push(`Overall contour descends ${-contour} semitones.`);
    else obs.push('Contour returns close to where it began (arch or level shape).');
    if (leapsUp) obs.push(`${leapsUp} ascending leap(s) of a 4th or more.`);
    if (hi === globalMax) obs.push(`Contains the highest melody note of the song (${noteSpan(hi, hi)}).`);
    if (!ch.length) obs.push('Harmony: no chords could be determined for this phrase, so non-chord tones were not counted.');
    else obs.push(`Harmony: ${ch.length} chord(s); ${Math.round(minorShare * 100)}% minor-quality, ${Math.round(domTension * 100)}% dominant/diminished (tension) time.`);
    if (chromatic > 0) obs.push(`${Math.round(chromatic * 100)}% of melody notes are chromatic (outside the key).`);
    if (nct > 0.3) obs.push(`${Math.round(nct * 100)}% of melody notes are non-chord tones (suspensions/passing/appoggiaturas create expressive friction).`);
    if (p.cadence) obs.push(`Cadence: ${p.cadence.description}`);
    if (dynHere) obs.push(`Notated dynamic: ${dynHere.mark}.`);

    // ---------- dimensions ----------
    const modeV = mode === 'major' ? 0.45 : -0.45;
    let valence = modeV - minorShare * 0.5 + (mode === 'minor' ? minorShare * 0.25 : 0) - chromatic * 0.6 + (contour > 2 ? 0.1 : contour < -4 ? -0.1 : 0);
    if (p.cadence?.type === 'PAC' || p.cadence?.type === 'plagal') valence += 0.1;
    if (p.cadence?.type === 'deceptive') valence -= 0.1;
    valence = clamp(valence, -1, 1);
    const tempoA = clamp((tempo - 50) / 100, 0, 1);
    const regA = clamp(0.5 + (mean - globalMean) / 12, 0, 1);
    const densA = clamp(density / 2.5, 0, 1);
    const arousal = clamp(0.35 * tempoA + 0.25 * densA + 0.2 * regA + 0.2 * loud + bigLeaps * 0.02, 0, 1);
    const cadenceOpen = p.cadence?.type === 'HC' || p.cadence?.type === 'deceptive' || p.cadence?.type === 'none' ? 0.2 : 0;
    const tension = clamp(domTension * 0.45 + chromatic * 0.8 + nct * 0.4 + cadenceOpen, 0, 1);

    // ---------- emotion scores ----------
    const sc: Record<Emotion, number> = {
      joy: pos(valence) * 0.6 + arousal * 0.6 - tension * 0.3,
      peace: pos(valence) * 0.5 + (1 - arousal) * 0.6 - tension * 0.5,
      hope: pos(valence) * 0.4 + (contour > 2 ? 0.35 : 0) + (leapsUp ? 0.15 : 0) + (0.3 - Math.abs(arousal - 0.5)) * 0.5,
      longing: (leapsUp ? 0.3 : 0) + cadenceOpen * 1.2 + tension * 0.3 + (1 - Math.abs(valence)) * 0.2 + (peakIdx > 0 && peakIdx < pitches.length - 1 ? 0.1 : 0),
      sadness: pos(-valence) * 0.8 + (1 - arousal) * 0.4,
      sorrow: pos(-valence) * 0.7 + (contour < -2 ? 0.25 : 0) + chromatic * 0.6 + (1 - arousal) * 0.3,
      reverence: (1 - arousal) * 0.5 + (tempo < 90 ? 0.2 : 0) + (density < 1.1 ? 0.2 : 0) + (valence > -0.2 ? 0.15 : 0) - tension * 0.3 + (p.cadence?.type === 'plagal' ? 0.2 : 0),
      awe: (hi === globalMax ? 0.35 : 0) + ((hi - lo) >= 9 ? 0.2 : 0) + arousal * 0.3 + (tempo < 100 ? 0.1 : 0) + (chromatic > 0 ? 0.1 : 0),
      triumph: pos(valence) * 0.4 + arousal * 0.5 + (hi === globalMax ? 0.25 : 0) + loud * 0.3 + (p.cadence?.type === 'PAC' ? 0.15 : 0) - tension * 0.2,
      intimacy: (1 - arousal) * 0.5 + ((hi - lo) <= 7 ? 0.25 : 0) + (mean < globalMean ? 0.15 : 0) + (1 - loud) * 0.2,
      tension: tension * 1.1 + arousal * 0.15,
      release: (p.cadence?.type === 'PAC' ? 0.45 : p.cadence?.type === 'plagal' ? 0.35 : 0) + (contour < 0 ? 0.1 : 0) + (1 - tension) * 0.2,
    };
    const ranked = (Object.entries(sc) as [Emotion, number][]).sort((a, b) => b[1] - a[1]).map(([emotion, score]) => ({ emotion, score: Math.round(clamp(score, 0, 1.5) / 1.5 * 100) / 100 }));
    const intensity = Math.round(100 * clamp(0.5 * arousal + 0.25 * tension + 0.25 * (hi - globalMin) / Math.max(1, globalMax - globalMin), 0, 1));
    if (hi === globalMax && !climax) climax = { phraseIndex: p.index, measure: score.measures[p.measureFrom + Math.max(0, phraseMeasureOf(score, mel[peakIdx]?.start ?? p.start) - p.measureFrom)]?.number ?? 0, pitch: hi };
    const top = ranked.slice(0, 2).map((r) => r.emotion);
    const interp = [`Possible reading: ${top[0]}${top[1] ? `, with a sense of ${top[1]}` : ''}.`, reason(top[0], { valence, arousal, tension, contour, leapsUp, cadence: p.cadence?.type, isClimax: hi === globalMax })].filter(Boolean).join(' ');
    return { phraseIndex: p.index, start: p.start, end: p.end, label: p.label, valence: r2(valence), arousal: r2(arousal), tension: r2(tension), intensity, emotions: ranked.slice(0, 4), observations: obs, interpretation: interp };
  });

  const agg = new Map<Emotion, number>();
  res.forEach((r) => r.emotions.forEach((e, i) => agg.set(e.emotion, (agg.get(e.emotion) ?? 0) + e.score * (i === 0 ? 1 : 0.5))));
  const overall = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([emotion, s]) => ({ emotion, score: r2(s / res.length) }));
  const arc = res.map((r) => r.intensity);
  const peakAt = arc.indexOf(Math.max(...arc));
  const summary = res.length
    ? `The emotional intensity ${peakAt === 0 ? 'is strongest at the opening' : peakAt === arc.length - 1 ? 'builds to the final phrase' : `rises to a peak in phrase ${peakAt + 1} and then settles`}. ` +
      `Overall character (interpretation): ${overall.map((o) => o.emotion).join(', ')}.`
    : 'No melody found to analyse.';
  return {
    phrases: res,
    overall: { emotions: overall, summary },
    climax,
    composerIntent: score.composer
      ? `No documented statement of ${score.composer}'s intentions is present in this file. Readings below are interpretations of musical evidence only.`
      : 'No documented composer intention is present in this file. Readings below are interpretations of musical evidence only.',
    method: 'Cue-based model (mode, tempo, register, rhythmic density, contour, leaps, harmonic tension, chromaticism, non-chord tones, cadence closure, dynamics) after Gabrielsson & Lindström (2010) and Juslin & Laukka (2004).',
  };
}

function phraseMeasureOf(score: Score, t: number) {
  let i = 0;
  score.measures.forEach((m, k) => { if (m.start <= t + 1e-6) i = k; });
  return i;
}

function reason(e: Emotion, f: { valence: number; arousal: number; tension: number; contour: number; leapsUp: number; cadence?: string; isClimax: boolean }) {
  const parts: string[] = [];
  if (f.valence > 0.2) parts.push('major-mode harmony gives a bright, positive colour');
  if (f.valence < -0.2) parts.push('minor or chromatic colour darkens the phrase');
  if (f.arousal < 0.35) parts.push('slow, sustained rhythm keeps energy low');
  if (f.arousal > 0.6) parts.push('higher register and activity raise the energy');
  if (f.tension > 0.45) parts.push('dominant harmony and non-chord tones build tension');
  if (f.contour > 2) parts.push('the line rises, suggesting reaching or aspiration');
  if (f.contour < -2) parts.push('the line descends, suggesting settling or sighing');
  if (f.leapsUp) parts.push('ascending leaps feel like yearning');
  if (f.cadence === 'HC') parts.push('the half cadence leaves the phrase open');
  if (f.cadence === 'PAC') parts.push('the authentic cadence resolves it firmly');
  if (f.isClimax) parts.push('it contains the melodic high point');
  return parts.length ? `Evidence: ${parts.join('; ')}.` : '';
}

function noteSpan(lo: number, hi: number) {
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const n = (m: number) => `${names[mod12(m)]}${Math.floor(m / 12) - 1}`;
  return lo === hi ? n(lo) : `${n(lo)}–${n(hi)}`;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const pos = (x: number) => Math.max(0, x);
const r2 = (x: number) => Math.round(x * 100) / 100;
