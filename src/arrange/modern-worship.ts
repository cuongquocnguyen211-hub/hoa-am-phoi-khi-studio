// Modern Worship style: song form, section roles and idiomatic parts for a
// contemporary worship band (keys, pads, ambient/lead/rhythm guitars, bass,
// acoustic + electronic drums, strings, backing vocals and choir).
//
// The style is a synthesis of common practice in today's international
// worship music, not a copy of any recording:
//  - Contemporary / Anthem: verse–chorus form, a chorus the church can sing,
//    a bridge that repeats one line and builds step by step to a final
//    anthem chorus (four-on-the-floor kick, open guitars, full choir).
//  - Atmospheric: pad "in the key" (tonic and fifth held through the
//    changes), ambient piano motifs high above the voice, guitar volume
//    swells with a dotted-8th delay, shimmer swells into each lift.
//  - Modern gospel: electric piano with 7th/9th colors, a gospel lift (I7)
//    into IV, choir harmony and "ooh" layers.
//  - Spontaneous: a four-chord loop after the final chorus where the leader
//    sings freely and the band follows.
// Every texture choice follows the section intensity (1..5), and the lead
// vocal is never covered: pads and keys stay below the melody or far above
// it, fills happen only where the singer rests or at section ends.

import type { ChordQuality, ChordSymbol, Measure, Note, Part, Score } from '../core/model';
import { chordPcs, mod12 } from '../core/theory';
import type { Analysis } from '../analysis/analyze';
import { INSTRUMENTS, fitRange, type SkillLevel } from './instruments';
import type { StyleDef } from './styles';
import { reharmonize, type Plan, type Span } from './plan';
import { bassNote, voiceChord } from './voicing';
import { lyricFields, lyricLineInfo, linesForPass, withLines, hasLyrics } from '../core/lyrics';
import { harmonizeSATB, SATB_RANGES, type SATBEvent, type Voicing } from './satb';
import {
  barsIn, drumHit, genBackingVocals, genBass, genChoirVoice, genCounter, genElectricGuitar, genGuitar, genMelody, genPad, genPercussion, genPiano,
  melIn, push, segsIn, splitAtBars, type Ctx,
} from './arranger';
import { chordAtTime } from './plan';

const EPS = 1e-6;

// ======================================================================== form

interface Seg { len: number; measures: Measure[]; chords: ChordSymbol[]; melody: Note[]; hook: Note[]; spans: Span[] }

export interface ModernFormOptions { bridge: boolean; spontaneous: boolean }

/**
 * Turn the plan built from the passes into a modern worship form:
 *  Intro · Verse/Pre-Chorus/Chorus 1 · … · Interlude · last pass (breakdown verse)
 *  · Bridge build ×3–4 · Final Chorus (anthem) · Spontaneous ×2 · Ending.
 */
export function extendModernPlan(plan: Plan, score: Score, analysis: Analysis, style: StyleDef, o: ModernFormOptions) {
  const sm = score.measures;
  if (!sm.length) return;
  const phrases = analysis.phrases;
  const n = phrases.length;
  const pickup = sm[0]?.implicit ? sm[0].length : 0;
  const songEnd = score.length;
  const barLen = (score.beats * 4) / score.beatType;
  const tonic = analysis.key.tonic;
  const mode = analysis.key.mode;
  const passes = plan.passes;
  const chorusFrom = n >= 2 ? Math.ceil(n / 2) : n;

  // ---- 1. verse / pre-chorus / chorus labels inside each pass
  for (const s of plan.spans) {
    if (s.kind !== 'pass' || n < 2) continue;
    const l = phrases[s.phrase]?.label ?? '';
    const k = s.pass + 1;
    if (s.phrase >= chorusFrom) { s.part = 'chorus'; s.label = `Chorus ${k} · ${l}`; }
    else if (chorusFrom >= 2 && s.phrase === chorusFrom - 1) { s.part = 'pre'; s.label = `Pre-Chorus ${k} · ${l}`; }
    else { s.part = 'verse'; s.label = `Verse ${k} · ${l}`; }
  }
  for (let k = 0; k < passes; k++) {
    const ps = plan.spans.filter((s) => s.kind === 'pass' && s.pass === k);
    const vI = Math.max(1, ...ps.filter((s) => s.part === 'verse').map((s) => s.intensity));
    const cI = Math.max(1, ...ps.filter((s) => s.part === 'chorus').map((s) => s.intensity));
    for (const s of ps) if (s.part === 'pre' && cI > vI + 1) s.intensity = vI + 1; // the pre-chorus lifts toward the chorus
  }

  const lyricsPart = score.parts[analysis.melody.partIndex];
  const info = lyricsPart ? lyricLineInfo(score, lyricsPart.notes) : [];
  const finalLines = linesForPass(info, passes - 1);
  const srcMel = analysis.melody.notes.map((x) => ({ ...x, staff: 1, voice: 1 }));
  const firstFull = pickup ? 1 : 0;
  const mStartIdx = (mi: number) => Math.max(firstFull, Math.min(sm.length - 1, mi));
  const winEnd = (t: number) => { let e = songEnd; for (const m of sm) if (m.start < t - EPS) e = m.start + m.length; return Math.min(songEnd, e); };

  /** one copy of a song window [ws, we) (bars, chords, melody with the final verse's lyrics) */
  const windowSeg = (ws: number, we: number, withMelody: boolean): Seg => {
    const measures = sm.filter((m) => m.start >= ws - EPS && m.start < we - EPS).map((m) => ({ number: 0, start: m.start - ws, length: Math.min(m.length, we - m.start), time: m.time, fifths: m.fifths }));
    const chords = analysis.chords.filter((c) => c.start < we - EPS && c.start + c.dur > ws + EPS)
      .map((c) => ({ ...c, start: Math.max(c.start, ws) - ws, dur: Math.min(c.start + c.dur, we) - Math.max(c.start, ws) }));
    const mel = srcMel.filter((x) => x.start >= ws - EPS && x.start < we - EPS).map((x) => ({ ...x, start: x.start - ws, dur: Math.min(x.dur, we - x.start) }));
    return {
      len: we - ws, measures, chords,
      melody: withMelody ? mel.map((x) => withLines(x, finalLines)) : [],
      hook: withMelody ? [] : mel.map((x) => ({ ...x, lyric: undefined, lyricSyllabic: undefined, lyricExtend: undefined, moreLyrics: undefined, artic: x.artic?.filter((a) => a !== 'fermata') })),
      spans: [],
    };
  };
  const concat = (segs: Seg[]): Seg => {
    const out: Seg = { len: 0, measures: [], chords: [], melody: [], hook: [], spans: [] };
    for (const g of segs) {
      const sh = <T extends { start: number }>(x: T): T => ({ ...x, start: x.start + out.len });
      out.measures.push(...g.measures.map(sh));
      out.chords.push(...g.chords.map(sh));
      out.melody.push(...g.melody.map(sh));
      out.hook.push(...g.hook.map(sh));
      out.spans.push(...g.spans.map((s) => ({ ...s, start: s.start + out.len, end: s.end + out.len })));
      out.len += g.len;
    }
    return out;
  };
  let tailChanges = 0;
  const reharm = (seg: Seg, pass: number) => {
    const tmp: string[] = [];
    seg.chords = reharmonize(seg.chords, seg.melody, style, pass, passes, tonic, mode, tmp);
    for (const x of tmp) tailChanges += Number(/: (\d+) melody-safe/.exec(x)?.[1] ?? 0);
  };

  // ---- 2. segments after the last pass: bridge build, final chorus, spontaneous
  const tail: Seg[] = [];
  if (o.bridge && n >= 1) {
    let cp = analysis.emotion.climax?.phraseIndex ?? n - 1;
    if (cp < 0 || cp >= n) cp = n - 1;
    const p = phrases[cp];
    const ws = sm[mStartIdx(p.measureFrom)].start;
    let we = winEnd(p.end);
    if (we - ws < 2 * barLen - EPS) we = winEnd(Math.min(songEnd, ws + 2 * barLen)); // at least two bars
    if (we - ws > 8 * barLen + EPS) we = ws + 4 * barLen; // a long phrase: its first four bars
    const levels = we - ws <= 4 * barLen + EPS ? [2, 3, 4, 5] : [2, 4, 5];
    const reps = levels.map((lv, r) => {
      const g = windowSeg(ws, we, true);
      if (r < levels.length - 2) {
        // pedal build: the chords sit over the tonic in the bass
        g.chords = g.chords.map((c) => (mod12(c.root - tonic) === 0 ? c : { ...c, bass: tonic, source: 'arranger' as const }));
      } else reharm(g, passes - 1);
      g.spans.push({ id: `bridge-${r}`, kind: 'bridge', label: `Bridge · build ${r + 1}`, pass: -1, phrase: cp, start: 0, end: g.len, intensity: lv, rep: r });
      return g;
    });
    tail.push(...reps);
    plan.reharmNotes.push(`Bridge: the line of phrase ${p.label} is repeated ${levels.length} times and builds (${levels.join('–')}); the first build${levels.length > 3 ? 's sit' : ' sits'} on a tonic pedal.`);
    // final chorus: the chorus half of the song, everyone, anthem
    const cws = n >= 2 ? sm[mStartIdx(phrases[chorusFrom].measureFrom)].start : sm[firstFull].start;
    const fc = windowSeg(cws, songEnd, true);
    reharm(fc, passes - 1);
    for (let pi = n >= 2 ? chorusFrom : 0; pi < n; pi++) {
      const ph = phrases[pi];
      const s = Math.max(cws, pi === chorusFrom ? cws : ph.start) - cws;
      const e = (pi === n - 1 ? songEnd : ph.end) - cws;
      if (e > s + EPS) fc.spans.push({ id: `final-${pi}`, kind: 'chorus', label: `Final Chorus · ${ph.label}`, pass: -1, phrase: pi, start: s, end: e, intensity: 5, part: 'chorus' });
    }
    tail.push(fc);
    if (tailChanges) plan.reharmNotes.push(`Bridge and final chorus: ${tailChanges} melody-safe color change(s) (checked against every melody note).`);
  }
  if (o.spontaneous) {
    const loop = mode === 'minor' ? [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']] : [[0, 'add9', undefined], [7, 'maj', 11], [9, 'min7'], [5, 'add9']];
    for (let r = 0; r < 2; r++) {
      const g: Seg = { len: 0, measures: [], chords: [], melody: [], hook: [], spans: [] };
      for (const [deg, q, bassDeg] of loop as [number, ChordQuality, number | undefined][]) {
        g.measures.push({ number: 0, start: g.len, length: barLen });
        g.chords.push({ start: g.len, dur: barLen, root: mod12(tonic + deg), quality: q, bass: bassDeg !== undefined ? mod12(tonic + bassDeg) : undefined, source: 'arranger' });
        g.len += barLen;
      }
      g.spans.push({ id: `spont-${r}`, kind: 'spontaneous', label: `Spontaneous ${r + 1}`, pass: -1, phrase: -1, start: 0, end: g.len, intensity: r === 0 ? 2 : 3, rep: r });
      tail.push(g);
    }
    plan.reharmNotes.push(mode === 'minor'
      ? 'Spontaneous section: a four-chord loop (i–VI–III–VII) for free worship; the leader decides how many times it repeats.'
      : 'Spontaneous section: a four-chord loop (I–V/7–vi7–IV) with a descending bass for free worship; the leader decides how many times it repeats.');
  }
  const lastPass = plan.spans.filter((s) => s.kind === 'pass').pop();
  if (tail.length && lastPass) insertSeg(plan, lastPass.end, concat(tail), srcMel, pickup);

  // ---- 3. interlude (instrumental hook) before the last pass
  if (passes >= 2) {
    const fromIdx = Math.max(sm.length - 4, firstFull);
    const g = windowSeg(sm[fromIdx].start, songEnd, false);
    g.spans.push({ id: 'interlude', kind: 'interlude', label: 'Interlude', pass: -1, phrase: -1, start: 0, end: g.len, intensity: 3 });
    const lastStart = plan.spans.find((s) => s.kind === 'pass' && s.pass === passes - 1)!.start;
    insertSeg(plan, lastStart, g, srcMel, pickup);
  }

  // ---- 4. climax: the final chorus when there is one
  if (plan.spans.some((s) => s.kind === 'chorus')) {
    plan.spans.forEach((s) => (s.isClimax = false));
    const fcs = plan.spans.filter((s) => s.kind === 'chorus');
    const cp = analysis.emotion.climax?.phraseIndex ?? -1;
    (fcs.find((s) => s.phrase === cp) ?? fcs[0]).isClimax = true;
  }
  plan.spans.sort((a, b) => a.start - b.start);
  plan.measures.sort((a, b) => a.start - b.start);
  let num = plan.measures[0]?.implicit ? 0 : 1;
  for (const m of plan.measures) m.number = num++;
  plan.chords.sort((a, b) => a.start - b.start);
  for (let i = 0; i < plan.chords.length - 1; i++) if (plan.chords[i].start + plan.chords[i].dur > plan.chords[i + 1].start) plan.chords[i].dur = plan.chords[i + 1].start - plan.chords[i].start;
  plan.chords = plan.chords.filter((c) => c.dur > EPS);
  plan.melody.sort((a, b) => a.start - b.start);
  plan.introMelody.sort((a, b) => a.start - b.start);
  plan.reharmNotes.push('Section names (verse, pre-chorus, chorus) follow the phrase structure: the first half of the song is treated as the verse, the second half as the chorus. Check them against your song.');
}

/** Insert a segment at time `at`, moving everything after it (and the pickup of the pass that starts there). */
function insertSeg(plan: Plan, at: number, seg: Seg, srcMel: Note[], pickup: number) {
  const len = seg.len;
  if (len <= EPS) return;
  // pickup notes of the pass that starts at `at` sound before it: they move with that pass
  const k = plan.passOffsets.findIndex((o) => Math.abs(o + pickup - at) < EPS);
  const moving = new Set<Note>();
  if (k >= 0 && pickup > 0) {
    const off = plan.passOffsets[k];
    for (const src of srcMel) {
      if (src.start >= pickup - EPS) continue;
      const hit = plan.melody.find((x) => Math.abs(x.start - (src.start + off)) < EPS && x.midi === src.midi && x.start < at - EPS);
      if (hit) moving.add(hit);
    }
  }
  const firstMove = Math.min(at, ...[...moving].map((x) => x.start));
  const sh = <T extends { start: number }>(x: T) => { if (x.start >= at - EPS) x.start += len; };
  plan.measures.forEach(sh);
  plan.chords.forEach(sh);
  plan.introMelody.forEach(sh);
  for (const x of plan.melody) { if (moving.has(x)) x.start += len; else sh(x); }
  // the note before a moved pickup may ring to the bar line again
  if (moving.size) for (const x of plan.melody) if (!moving.has(x) && x.start < at - EPS && Math.abs(x.start + x.dur - firstMove) < EPS) x.dur = at - x.start;
  plan.spans.forEach((s) => { if (s.start >= at - EPS) { s.start += len; s.end += len; } });
  plan.passOffsets = plan.passOffsets.map((o) => (o >= at - pickup - EPS ? o + len : o));
  plan.length += len;
  plan.measures.push(...seg.measures.map((m) => ({ ...m, start: m.start + at })));
  plan.chords.push(...seg.chords.map((c) => ({ ...c, start: c.start + at })));
  plan.melody.push(...seg.melody.map((x) => ({ ...x, start: x.start + at })));
  plan.introMelody.push(...seg.hook.map((x) => ({ ...x, start: x.start + at })));
  plan.spans.push(...seg.spans.map((s) => ({ ...s, start: s.start + at, end: s.end + at })));
}

// ======================================================================== roles

export interface ModernRole { label: string; run: () => void }

/** Delay times for the guitars, in milliseconds, from the tempo. */
export function delayTimes(bpm: number) {
  const q = 60000 / Math.max(30, bpm);
  return { quarter: Math.round(q), dotted8: Math.round(q * 0.75), eighth: Math.round(q / 2) };
}

/**
 * Roles for every part of a modern worship arrangement in one section. Parts
 * that are not listed here (woodwinds, brass, extra strings) keep the general
 * role planning of the arranger.
 */
export function modernRoles(ctx: Ctx, parts: Part[], span: Span, si: number, skillOf: (p: Part) => SkillLevel, stringPad: (p: Part) => void): Map<string, ModernRole> {
  const roles = new Map<string, ModernRole>();
  const I = span.intensity;
  const K = span.kind;
  const rep = span.rep ?? 0;
  const next = ctx.plan.spans[si + 1];
  const nextI = next?.intensity ?? 0;
  const ids = parts.map((p) => p.instrumentId);
  const has = (id: string) => ids.includes(id);
  const sung = K === 'pass' || K === 'bridge' || K === 'chorus';
  const chorusLike = span.part === 'chorus' || K === 'chorus';
  const bridgeLast = K === 'bridge' && next?.kind !== 'bridge';
  const leadIntro = has('leadGuitar') ? 'leadGuitar' : has('piano') ? 'piano' : has('electricPiano') ? 'electricPiano' : undefined;
  const set = (p: Part, label: string, run: () => void) => roles.set(p.id, { label, run });
  const tacet = (p: Part) => set(p, 'tacet', () => {});

  for (const p of parts) {
    const id = p.instrumentId;
    switch (id) {
      case 'leadVocal':
        if (sung || (K === 'interlude' && melIn(ctx, span.start, span.end).length)) set(p, 'melody', () => genMelody(ctx, p, span, ctx.plan.melody, true));
        else if (K === 'spontaneous') set(p, 'spontaneous ad lib', () => genOohs(ctx, p, span, 'lead'));
        else tacet(p);
        break;
      case 'backingVocals':
        if (K === 'spontaneous') set(p, 'vocal layer (oohs)', () => genOohs(ctx, p, span, 'bv'));
        else if ((K === 'pass' && chorusLike && I >= 3) || (K === 'pass' && I >= 4) || (K === 'bridge' && rep >= 1) || K === 'chorus') set(p, 'harmony vocals', () => genBackingVocals(ctx, p, span));
        else tacet(p);
        break;
      case 'soprano': case 'alto': case 'tenor': case 'baritoneBass': {
        const v = ({ soprano: 'S', alto: 'A', tenor: 'T', baritoneBass: 'B' } as const)[id];
        if (K === 'spontaneous') set(p, 'vocal layer (oohs)', () => genOohs(ctx, p, span, v));
        else if (K === 'pass' && (I >= 4 || (chorusLike && I >= 3))) set(p, I >= 4 ? 'SATB harmony' : 'unison melody', () => genChoirVoice(ctx, p, span, v, I < 4));
        else if ((K === 'bridge' && rep >= 1) || K === 'chorus') {
          const unison = K === 'bridge' && rep === 1;
          if (unison && (v === 'T' || v === 'B')) tacet(p);
          else set(p, unison ? 'unison melody' : 'SATB harmony', () => genChoirSpan(ctx, p, span, v, unison));
        } else tacet(p);
        break;
      }
      case 'piano':
        if (K === 'intro') set(p, leadIntro === 'piano' ? 'instrumental hook' : 'ambient piano motif', () => (leadIntro === 'piano' ? genHookPiano(ctx, p, span) : genAmbientPiano(ctx, p, span, 1)));
        else if (K === 'ending') set(p, 'ambient piano motif', () => genAmbientPiano(ctx, p, span, 1));
        else if (K === 'spontaneous') set(p, 'ambient piano motif', () => genAmbientPiano(ctx, p, span, 2));
        else if (K === 'interlude') set(p, 'accompaniment', () => genPiano(ctx, p, span, 3, false, []));
        else if (I <= 2) set(p, 'ambient piano motif', () => genAmbientPiano(ctx, p, span, I));
        else if (I >= 5) set(p, 'anthem piano', () => genAnthemPiano(ctx, p, span));
        else set(p, 'accompaniment', () => genPiano(ctx, p, span, I, false, []));
        break;
      case 'electricPiano':
        if (K === 'intro' && has('piano')) tacet(p);
        else if (K === 'intro' && leadIntro === 'electricPiano') set(p, 'instrumental hook', () => genHookPiano(ctx, p, span));
        else if (K === 'ending') set(p, 'electric piano comping', () => genRhodes(ctx, p, span, 1));
        else if (I <= 1 && has('piano')) tacet(p);
        else set(p, 'electric piano comping', () => genRhodes(ctx, p, span, K === 'spontaneous' ? I + 1 : I));
        break;
      case 'organ':
        if (I >= 2 || K === 'spontaneous') set(p, 'sustained pad', () => genPad(ctx, p, span, 4, [48, 79], true, true));
        else tacet(p);
        break;
      case 'synthPad':
        set(p, 'worship pad (in key)', () => genWorshipPad(ctx, p, span, I));
        break;
      case 'atmosphere': {
        const riser = next && (nextI >= I + 2 || (bridgeLast && next.kind === 'chorus'));
        if (K === 'intro' || K === 'spontaneous' || K === 'ending' || K === 'chorus') set(p, 'atmospheric shimmer', () => genShimmer(ctx, p, span, riser ? 'both' : 'shimmer'));
        else if (riser) set(p, 'swell / riser', () => genShimmer(ctx, p, span, 'riser'));
        else tacet(p);
        break;
      }
      case 'acousticGuitar':
        if (K === 'intro' || K === 'ending' || I <= 1) tacet(p);
        else set(p, 'rhythm guitar', () => genGuitar(ctx, p, span, Math.min(I, 4)));
        break;
      case 'electricGuitar':
        if (K === 'intro' || K === 'ending' || I <= 2) set(p, 'ambient guitar (swells)', () => genElectricGuitar(ctx, p, span, 1));
        else if (I >= 5) set(p, 'ambient guitar (delay motif)', () => genElectricGuitar(ctx, p, span, 5));
        else set(p, 'ambient guitar (delay motif)', () => genDelayMotif(ctx, p, span));
        break;
      case 'leadGuitar':
        if (K === 'intro' || K === 'interlude') set(p, 'instrumental hook', () => genMelody(ctx, p, span, ctx.plan.introMelody, false));
        else if ((K === 'chorus' && span.isClimax) || (K === 'bridge' && bridgeLast)) set(p, 'lead guitar line', () => genCounter(ctx, p, span, 'above', skillOf(p), 3));
        else tacet(p);
        break;
      case 'rhythmGuitar':
        if (I >= 4 && K !== 'ending' && K !== 'intro') set(p, 'driving rhythm guitar', () => genDrive(ctx, p, span, I));
        else tacet(p);
        break;
      case 'bass': {
        const synthCovers = has('synthBass') && (I <= 2 || K === 'spontaneous' || (K === 'bridge' && rep <= 1));
        if (K === 'intro' || K === 'ending' || I <= 1 || synthCovers) tacet(p);
        else if (K === 'bridge' && rep <= 1) set(p, 'pedal bass build', () => genPulseBass(ctx, p, span, rep === 0 ? 'whole' : 'eighths', [28, 52]));
        else if (I >= 4) set(p, 'driving bass (8ths)', () => genPulseBass(ctx, p, span, 'eighths', [28, 52]));
        else set(p, 'bass line', () => genBass(ctx, p, span, I, [28, 52]));
        break;
      }
      case 'synthBass': {
        const bassToo = has('bass');
        if (K === 'intro' || K === 'ending' || I <= 1) tacet(p);
        else if (K === 'spontaneous' || (K === 'bridge' && rep <= 1) || I <= 2) set(p, 'sub bass', () => genPulseBass(ctx, p, span, K === 'bridge' && rep === 1 ? 'eighths' : 'whole', [28, 48]));
        else if (!bassToo) set(p, I >= 4 ? 'driving bass (8ths)' : 'sub bass', () => genPulseBass(ctx, p, span, I >= 4 ? 'eighths' : 'whole', [28, 48]));
        else if (I >= 5) set(p, 'sub bass', () => genPulseBass(ctx, p, span, 'whole', [28, 40]));
        else tacet(p);
        break;
      }
      case 'drums': {
        const g = drumPlan(span, next);
        if (!g) tacet(p);
        else set(p, g.label, () => genModernDrums(ctx, p, span, g.kind, next));
        break;
      }
      case 'electronicDrums':
        if (K === 'intro' || K === 'ending' || I <= 1) tacet(p);
        else set(p, 'electronic loop', () => genLoop(ctx, p, span, I));
        break;
      case 'percussion':
        if (K === 'intro' || K === 'ending' || I <= 2 || (I === 3 && has('drums') && K !== 'spontaneous')) tacet(p);
        else set(p, 'shaker', () => genPercussion(ctx, p, span, I));
        break;
      case 'strings':
        if (K === 'intro' || K === 'ending' || I <= 3) tacet(p);
        else if (I >= 5) set(p, 'cinematic string drive', () => genPad(ctx, p, span, 4, [48, 84], true, true, 'pulse8'));
        else set(p, 'sustained pad', () => genPad(ctx, p, span, I >= 4 ? 4 : 3, [48, 79], true, true));
        break;
      case 'violin':
        if (I >= 5 && K !== 'ending') set(p, 'countermelody', () => genCounter(ctx, p, span, 'above', skillOf(p), 4));
        else if (I >= 4 && K !== 'intro' && K !== 'ending') set(p, 'sustained pad', () => stringPad(p));
        else tacet(p);
        break;
      case 'violin2': case 'viola': case 'cello':
        if (I >= (id === 'cello' ? 3 : 4) && K !== 'intro' && K !== 'ending') set(p, 'sustained pad', () => stringPad(p));
        else tacet(p);
        break;
      default:
        break; // general planning
    }
  }
  if (I <= 2) thinQuiet(parts, roles, span);
  return roles;
}

/**
 * Strategic minimalism: in quiet sections (intensity 1–2) at most four
 * instruments accompany the voice. Who stays depends on the section: the pad
 * and one keyboard always, the hook player in the intro, the pulse (toms,
 * sub bass) in the first bridge build, the ambient guitar elsewhere.
 */
function thinQuiet(parts: Part[], roles: Map<string, ModernRole>, span: Span) {
  const active = parts.filter((p) => { const r = roles.get(p.id); return r && r.label !== 'tacet' && INSTRUMENTS[p.instrumentId]?.family !== 'voice'; });
  if (active.length <= 4) return;
  const keys = (span.kind === 'spontaneous' ? ['electricPiano', 'piano', 'organ'] : ['piano', 'electricPiano', 'organ']).find((id) => active.some((p) => p.instrumentId === id));
  const order: Record<string, string[]> = {
    intro: ['synthPad', 'leadGuitar', 'keys', 'atmosphere', 'electricGuitar'],
    bridge: ['synthPad', 'keys', 'drums', 'synthBass', 'bass', 'electronicDrums', 'electricGuitar', 'atmosphere'],
    default: ['synthPad', 'keys', 'electricGuitar', 'atmosphere', 'electronicDrums', 'synthBass', 'drums', 'bass', 'acousticGuitar'],
  };
  const pri = (order[span.kind] ?? order.default).map((x) => (x === 'keys' ? keys : x));
  const rank = (p: Part) => { const i = pri.indexOf(p.instrumentId); return i < 0 ? 99 : i; };
  const sorted = [...active].sort((a, b) => rank(a) - rank(b));
  for (const p of sorted.slice(4)) roles.set(p.id, { label: 'tacet', run: () => {} });
}

// ======================================================================== drums

type DrumKind = 'swell' | 'heartbeat' | 'light' | 'full' | 'anthem' | 'build' | 'buildSnare' | 'spontSoft' | 'spontHalf';

function drumPlan(span: Span, next?: Span): { kind: DrumKind; label: string } | null {
  const I = span.intensity;
  const L: Record<DrumKind, string> = {
    swell: 'cymbal swell', heartbeat: 'heartbeat toms (mallets)', light: 'light groove (cross-stick)', full: 'full groove', anthem: 'anthem groove (four on the floor)',
    build: 'build groove', buildSnare: 'build groove', spontSoft: 'spontaneous groove', spontHalf: 'spontaneous groove',
  };
  const k = (kind: DrumKind) => ({ kind, label: L[kind] });
  if (span.kind === 'ending') return k('swell');
  if (span.kind === 'spontaneous') return k((span.rep ?? 0) === 0 ? 'spontSoft' : 'spontHalf');
  if (span.kind === 'bridge') {
    const r = span.rep ?? 0;
    if (I <= 2) return k('heartbeat');
    if (I === 3) return k('build');
    if (I === 4 && r > 0) return k('buildSnare');
    return k(I >= 5 ? 'anthem' : 'full');
  }
  if (I <= 1) return next && next.intensity > I ? k('swell') : null;
  if (span.kind === 'intro') return k('swell');
  if (I === 2) return k('heartbeat');
  if (I === 3) return k('light');
  if (I === 4) return k('full');
  return k('anthem');
}

function genModernDrums(ctx: Ctx, part: Part, span: Span, kind: DrumKind, next?: Span) {
  const bars = barsIn(ctx, span.start, span.end);
  const bl = ctx.beatLen;
  const I = span.intensity;
  const nextI = next?.intensity ?? 0;
  const text: Partial<Record<DrumKind, string>> = {
    heartbeat: 'mallets: floor-tom heartbeat', light: 'cross-stick, light hi-hat', anthem: 'anthem: kick on every beat, open hi-hat',
    build: 'build: kick on every beat, toms', buildSnare: 'build: snare on every beat', spontSoft: 'soft ride, follow the leader', spontHalf: 'half-time feel',
  };
  if (text[kind] && bars.length) part.texts.push({ start: bars[0].start, text: text[kind]! });
  bars.forEach((bar, bi) => {
    const bs = bar.start;
    const len = bar.length;
    const nb = Math.max(1, Math.round(len / bl));
    const last = bi === bars.length - 1;
    const beat = (i: number) => bs + i * bl;
    if (kind === 'swell') {
      // mallet cymbal swell: 16ths growing over the last two beats
      if (span.kind === 'ending' ? bi === 0 : last) for (let t = bs + Math.max(0, len - 2 * bl); t < bs + len - EPS; t += 0.25) drumHit(part, t, 0.25, 'ride', Math.round(30 + ((t - bs) / len) * 50));
      return;
    }
    const roll = last && span.kind === 'bridge' && next?.kind === 'chorus';
    const fill = !roll && last && nextI > I && I >= 3;
    const grooveEnd = roll ? bs : fill ? bs + len - (I >= 4 ? Math.min(len, 2 * bl) : bl) : bs + len;
    for (let t = bs; t < grooveEnd - EPS; t += 0.5) {
      const pos = t - bs;
      const on = Math.abs(pos % bl) < EPS;
      const bn = Math.round((pos - (pos % bl)) / bl);
      const back = ctx.compound ? bn % 2 === 1 : nb === 3 ? bn === 2 : bn % 2 === 1; // backbeat
      switch (kind) {
        case 'heartbeat':
          if (on) drumHit(part, t, bl, 'tomLow', bn === 0 ? 70 : 52);
          if (on && bn === 0) drumHit(part, t, bl, 'kick', 66);
          break;
        case 'light':
          drumHit(part, t, 0.5, 'hihat', on ? 58 : 40);
          if (on && (bn === 0 || (!ctx.compound && nb === 4 && bn === 2))) drumHit(part, t, 0.5, 'kick', 80);
          if (on && back) drumHit(part, t, 0.5, 'rim', 66);
          break;
        case 'full':
          drumHit(part, t, 0.5, 'hihat', on ? 72 : 52);
          if (on && (bn === 0 || (!ctx.compound && nb === 4 && bn === 2))) drumHit(part, t, 0.5, 'kick', 92);
          if (!on && !ctx.compound && nb === 4 && Math.abs(pos - 2.5) < EPS) drumHit(part, t, 0.5, 'kick', 74);
          if (on && back) drumHit(part, t, 0.5, 'snare', 96);
          break;
        case 'anthem':
          drumHit(part, t, 0.5, on ? 'openhat' : 'hihat', on ? 82 : 60);
          if (on) drumHit(part, t, 0.5, 'kick', 100);
          if (on && back) drumHit(part, t, 0.5, 'snare', 108);
          break;
        case 'build':
          if (on) drumHit(part, t, 0.5, 'kick', 86);
          drumHit(part, t, 0.5, 'tomLow', on ? 74 : 56);
          break;
        case 'buildSnare':
          if (on) { drumHit(part, t, 0.5, 'kick', 92); drumHit(part, t, 0.5, 'snare', 70 + Math.round((bi / Math.max(1, bars.length)) * 30)); }
          drumHit(part, t, 0.5, 'hihat', on ? 70 : 50);
          break;
        case 'spontSoft':
          if (on) drumHit(part, t, bl, 'ride', bn === 0 ? 52 : 40);
          if (on && bn === 0) drumHit(part, t, bl, 'kick', 58);
          break;
        case 'spontHalf':
          drumHit(part, t, 0.5, 'hihat', on ? 50 : 34);
          if (on && bn === 0) drumHit(part, t, 0.5, 'kick', 76);
          if (on && bn === Math.floor(nb / 2) && nb > 1) drumHit(part, t, 0.5, 'rim', 72);
          break;
      }
    }
    if (bi % 4 === 0 && (kind === 'anthem' || (kind === 'full' && bi === 0))) drumHit(part, bs, bl, 'crash', 104);
    if (roll) {
      // snare roll build: 16ths growing through the whole last bar
      for (let t = bs; t < bs + len - EPS; t += 0.25) drumHit(part, t, 0.25, 'snare', Math.round(54 + ((t - bs) / len) * 66));
      for (let i = 0; i < nb; i++) drumHit(part, beat(i), bl, 'kick', 90);
      part.texts.push({ start: bs, text: 'snare roll build' });
    } else if (fill) {
      const sounds = ['snare', 'snare', 'tomHi', 'tomHi', 'tomMid', 'tomMid', 'tomLow', 'tomLow'] as const;
      const fl = bs + len - grooveEnd;
      let k = 0;
      for (let t = grooveEnd; t < bs + len - EPS; t += 0.25, k++) drumHit(part, t, 0.25, sounds[Math.min(7, Math.floor((k * 8) / (fl / 0.25)))], 72 + k * 3);
      part.texts.push({ start: grooveEnd, text: 'fill' });
    }
  });
}

function genLoop(ctx: Ctx, part: Part, span: Span, I: number) {
  const step = ctx.compound ? 0.5 : I >= 2 && span.kind !== 'spontaneous' ? 0.25 : 0.5;
  for (const bar of barsIn(ctx, span.start, span.end)) {
    const nb = Math.max(1, Math.round(bar.length / ctx.beatLen));
    for (let t = bar.start; t < bar.start + bar.length - EPS; t += step) {
      const pos = t - bar.start;
      const on = Math.abs(pos % ctx.beatLen) < EPS;
      drumHit(part, t, step, 'hihat', on ? 56 : Math.abs(pos % 0.5) < EPS ? 44 : 32);
    }
    drumHit(part, bar.start, ctx.beatLen, 'kick', I >= 4 ? 90 : 70);
    if (I >= 3 && !ctx.compound && nb === 4) drumHit(part, bar.start + 1.5, 0.5, 'kick', 64);
    if (I >= 4) for (let b = 1; b < nb; b += 2) drumHit(part, bar.start + b * ctx.beatLen, ctx.beatLen, 'clap', 80);
  }
}

// ======================================================================== keys & pads

/** Pad in the key: tonic and fifth held through the changes (dropped when a chord tone is a semitone away), chord tones above. */
function genWorshipPad(ctx: Ctx, part: Part, span: Span, I: number) {
  const lowT = 48 + mod12(ctx.tonic - 48);
  const drones = [lowT, lowT + 7];
  let prev: number[] | null = null;
  for (const c of segsIn(ctx, span.start, span.end)) {
    const pcs = [...chordPcs(c), ...(c.bass !== undefined ? [c.bass] : [])];
    const keep = drones.filter((d) => pcs.every((p) => ![1, 11].includes(mod12(p - d))));
    const mel = melIn(ctx, c.start, c.start + c.dur);
    const ceiling = mel.length ? Math.min(79, Math.min(...mel.map((x) => x.midi as number)) - 2) : 79;
    const top = voiceChord(c, prev, [60, Math.max(64, ceiling)], I >= 3 ? 3 : 2, { ceiling: Math.max(64, ceiling), spread: 12 });
    prev = top;
    const notes = [...new Set([...keep, ...top.filter((m) => !keep.includes(m))])];
    if (I >= 5 && span.kind === 'chorus' && pcs.every((p) => ![1, 11].includes(mod12(p - ctx.tonic)))) notes.push(lowT + 36 > 96 ? lowT + 24 : lowT + 36);
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) for (const m of notes) push(part, { start: s, dur: e - s, midi: m, staff: m < 60 ? 2 : 1, velocity: 52 + I * 4 });
  }
  mergeTies(part, span);
}

/** Notes of the same pitch that follow each other inside a bar become one note (pads, shimmer). */
function mergeTies(part: Part, span: Span) {
  const inSpan = part.notes.filter((x) => x.start >= span.start - EPS && x.start < span.end - EPS && x.midi !== null);
  const rest = part.notes.filter((x) => !inSpan.includes(x));
  inSpan.sort((a, b) => (a.midi as number) - (b.midi as number) || a.start - b.start);
  const out: Note[] = [];
  for (const x of inSpan) {
    const l = out[out.length - 1];
    if (l && l.midi === x.midi && Math.abs(l.start + l.dur - x.start) < EPS && !isBarLine(x.start)) { l.dur += x.dur; continue; }
    out.push({ ...x });
  }
  part.notes = [...rest, ...out];
}
let barLines = new Set<number>();
function isBarLine(t: number) { return barLines.has(Math.round(t * 1000)); }
/** Bar lines of the current arrangement (merges never cross them, so notes stay notatable). */
export function setBarLines(measures: Measure[]) { barLines = new Set(measures.map((m) => Math.round(m.start * 1000))); }

/** Ambient piano: a soft repeating motif high above the voice, open fifth in the left hand. */
function genAmbientPiano(ctx: Ctx, part: Part, span: Span, I: number) {
  for (const c of segsIn(ctx, span.start, span.end)) {
    const ints = chordPcs(c);
    const third = ints[1];
    const mel = melIn(ctx, c.start, c.start + c.dur);
    const melHi = mel.length ? Math.max(...mel.map((x) => x.midi as number)) : 70;
    const floor = Math.max(72, melHi + 3);
    const at = (pc: number, lo: number) => lo + mod12(pc - lo);
    const r = at(c.root, floor);
    const tones = [r, at(c.root + 7, r), at(c.root + 2, r + 1), at(third, r + 1)].map((m) => (m > 91 ? m - 12 : m)).sort((a, b) => a - b);
    // the 9th is dropped if the melody sings a semitone away from it
    const safe = tones.filter((m) => mel.every((x) => ![1, 11].includes(mod12((x.midi as number) - m))));
    const pat = I <= 1 ? [safe[1], safe[safe.length - 1], safe[0], safe[safe.length - 1]] : [safe[0], safe[1], safe[safe.length - 1], safe[1]];
    const step = I <= 1 ? ctx.beatLen : 0.5;
    let k = 0;
    for (let t = c.start; t < c.start + c.dur - EPS; t += step, k++) push(part, { start: t, dur: Math.min(step, c.start + c.dur - t), midi: pat[k % pat.length] ?? r, staff: 1, velocity: k % pat.length === 0 ? 58 : 46 });
    const b = bassNote(c, 43, [36, 52]);
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) {
      push(part, { start: s, dur: e - s, midi: b, staff: 2, velocity: 54 });
      if (I >= 2 && c.bass === undefined) push(part, { start: s, dur: e - s, midi: b + 7, staff: 2, velocity: 48 });
    }
  }
}

/** Piano plays the hook (intro melody) with a sparse left hand. */
function genHookPiano(ctx: Ctx, part: Part, span: Span) {
  for (const x of melIn(ctx, span.start, span.end, ctx.plan.introMelody)) push(part, { start: x.start, dur: x.dur, midi: fitRange(x.midi as number, [67, 88]), staff: 1, velocity: 64 });
  for (const c of segsIn(ctx, span.start, span.end)) {
    const b = bassNote(c, 43, [36, 52]);
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) { push(part, { start: s, dur: e - s, midi: b, staff: 2, velocity: 56 }); push(part, { start: s, dur: e - s, midi: b + 7, staff: 2, velocity: 48 }); }
  }
}

/** Anthem piano: big half-note chords, octave bass. */
function genAnthemPiano(ctx: Ctx, part: Part, span: Span) {
  let prev: number[] | null = null;
  for (const c of segsIn(ctx, span.start, span.end)) {
    const mel = melIn(ctx, c.start, c.start + c.dur);
    const ceiling = mel.length ? Math.max(64, Math.min(...mel.map((x) => x.midi as number)) - 1) : 79;
    const rh = voiceChord(c, prev, [55, 79], 4, { ceiling, spread: 14 });
    prev = rh;
    const b = bassNote(c, 40, [33, 50]);
    const half = ctx.compound ? ctx.barLen / 2 : 2;
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) {
      push(part, { start: s, dur: e - s, midi: b, staff: 2, velocity: 88 });
      if (b + 12 <= 55) push(part, { start: s, dur: e - s, midi: b + 12, staff: 2, velocity: 84 });
      for (let t = s; t < e - EPS; t += half) rh.forEach((m) => push(part, { start: t, dur: Math.min(half, e - t), midi: m, staff: 1, velocity: Math.abs(t - s) < EPS ? 88 : 76 }));
    }
  }
}

/** Electric piano: warm 7th/9th colors (only where the melody allows), soft syncopated comping. */
function genRhodes(ctx: Ctx, part: Part, span: Span, I: number) {
  let prev: number[] | null = null;
  for (const c of segsIn(ctx, span.start, span.end)) {
    const mel = melIn(ctx, c.start, c.start + c.dur).map((x) => mod12(x.midi as number));
    const clash = (pc: number) => mel.some((m) => [1, 11].includes(mod12(m - pc)));
    const nine = !clash(mod12(c.root + 2));
    const sev = c.quality === 'min' || c.quality === 'min7' || c.quality === '7' ? !clash(mod12(c.root + 10)) : false;
    let q: ChordQuality = c.quality;
    if (c.quality === 'maj' && nine) q = 'add9';
    else if ((c.quality === 'min' || c.quality === 'min7') && nine && sev) q = 'min9';
    else if (c.quality === 'min' && sev) q = 'min7';
    else if (c.quality === '7' && nine) q = '9';
    const allMel = melIn(ctx, c.start, c.start + c.dur);
    const ceiling = allMel.length ? Math.max(62, Math.min(...allMel.map((x) => x.midi as number)) - 2) : 74;
    const v = voiceChord({ root: c.root, quality: q }, prev, [52, 74], 4, { ceiling, spread: 12 });
    prev = v;
    const b = bassNote(c, 43, [36, 52]);
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) {
      const len = e - s;
      push(part, { start: s, dur: len, midi: b, staff: 2, velocity: 56 });
      let hits: [number, number][];
      if (I <= 2 || I >= 4) hits = I >= 4 && !ctx.compound && len >= 4 - EPS ? [[0, 2], [2, len - 2]] : [[0, len]];
      else if (ctx.compound) hits = [[0, Math.min(len, 1.5)], [1.5, len - 1.5]];
      else if (len >= 4 - EPS) hits = [[0, 1.5], [1.5, len - 1.5]];
      else hits = [[0, len]];
      for (const [o, d] of hits) if (d > EPS) v.forEach((m) => push(part, { start: s + o, dur: d, midi: m, staff: m < 60 ? 2 : 1, velocity: o === 0 ? 62 : 56 }));
    }
  }
}

/** Shimmer: high tonic and fifth (and a riser cluster into the next lift). */
function genShimmer(ctx: Ctx, part: Part, span: Span, mode: 'shimmer' | 'riser' | 'both') {
  const hiT = 79 + mod12(ctx.tonic - 79);
  const segs = segsIn(ctx, span.start, span.end);
  const lastBar = barsIn(ctx, span.start, span.end).pop();
  const riserFrom = mode === 'shimmer' || !lastBar ? Infinity : lastBar.start;
  for (const c of segs) {
    const pcs = [...chordPcs(c), ...(c.bass !== undefined ? [c.bass] : [])];
    const ok = (m: number) => pcs.every((p) => ![1, 11].includes(mod12(p - m)));
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) {
      const isRiser = s >= riserFrom - EPS;
      if (mode === 'riser' && !isRiser) continue;
      const notes = isRiser ? [hiT - 12, hiT - 5, hiT + 2].filter(ok) : [hiT, hiT + 7].filter(ok);
      for (const m of notes) push(part, { start: s, dur: e - s, midi: m, staff: 1, velocity: isRiser ? 70 : 46 });
    }
  }
  if (mode !== 'shimmer' && lastBar) part.texts.push({ start: lastBar.start, text: 'swell into the next section' });
  mergeTies(part, span);
}

// ======================================================================== guitars & bass

/** Ambient guitar delay motif: quarter notes on upper chord tones (the dotted-8th delay fills in the rhythm). */
function genDelayMotif(ctx: Ctx, part: Part, span: Span) {
  for (const c of segsIn(ctx, span.start, span.end)) {
    const v = voiceChord(c, null, [64, 83], 3, { spread: 12, target: 74 });
    const pat = [v[2], v[1], v[0], v[1]];
    let k = 0;
    for (let t = c.start; t < c.start + c.dur - EPS; t += ctx.beatLen, k++) push(part, { start: t, dur: Math.min(ctx.beatLen, c.start + c.dur - t), midi: pat[k % 4], velocity: k % 4 === 0 ? 72 : 58 });
  }
}

/** Rhythm guitar: 8th-note root–fifth(–octave) dyads; palm-muted at 4, open at 5. */
function genDrive(ctx: Ctx, part: Part, span: Span, I: number) {
  const open = I >= 5;
  part.texts.push({ start: span.start, text: open ? 'open 8ths, let ring' : 'palm-muted 8ths' });
  for (const c of segsIn(ctx, span.start, span.end)) {
    const r = 40 + mod12((c.bass ?? c.root) - 40);
    const notes = open ? [r, r + 7, r + 12] : [r, r + 7];
    for (let t = c.start; t < c.start + c.dur - EPS; t += 0.5) {
      const on = Math.abs((t - c.start) % ctx.beatLen) < EPS;
      notes.forEach((m) => push(part, { start: t, dur: Math.min(0.5, c.start + c.dur - t), midi: m, velocity: open ? (on ? 96 : 84) : on ? 74 : 62, artic: open ? undefined : ['staccato'] }));
    }
  }
}

/** Bass in whole notes per bar or a driving 8th pulse, with a diatonic approach into the next chord. */
function genPulseBass(ctx: Ctx, part: Part, span: Span, kind: 'whole' | 'eighths', range: [number, number]) {
  const segs = segsIn(ctx, span.start, span.end);
  let prev = Math.round((range[0] + range[1]) / 2) - 5;
  segs.forEach((c, i) => {
    const root = bassNote(c, prev, range);
    prev = root;
    const end = c.start + c.dur;
    if (kind === 'whole') { for (const [s, e] of splitAtBars(ctx, c.start, end)) push(part, { start: s, dur: e - s, midi: root, velocity: 76 }); return; }
    const nextC = segs[i + 1];
    for (let t = c.start; t < end - EPS; t += 0.5) {
      let m = root;
      const lastEighth = t + 0.5 >= end - EPS;
      if (lastEighth && nextC && c.dur >= 2 && nextC.root !== c.root && nextC.bass === undefined) {
        const nr = bassNote(nextC, root, range);
        m = fitRange(nr + (nr > root ? -2 : 2), range);
        if (!chordPcs(c).includes(mod12(m)) && !chordPcs(nextC).includes(mod12(m))) m = fitRange(nr > root ? nr - 1 : nr + 1, range);
        m = chordPcs(c).includes(mod12(m)) || Math.abs(m - nr) <= 2 ? m : root;
      }
      const on = Math.abs((t - c.start) % ctx.beatLen) < EPS;
      push(part, { start: t, dur: Math.min(0.5, end - t), midi: m, velocity: on ? 88 : 72 });
    }
  });
}

// ======================================================================== vocals

/** Long "ooh" chords (choir, backing vocals) or ad-lib long notes (lead) over the spontaneous loop. */
function genOohs(ctx: Ctx, part: Part, span: Span, voice: 'S' | 'A' | 'T' | 'B' | 'bv' | 'lead') {
  let prev: number[] | null = null;
  let first = true;
  if (voice === 'lead') part.texts.push({ start: span.start, text: 'ad lib. – sing freely over the loop' });
  for (const c of segsIn(ctx, span.start, span.end)) {
    const v = voiceChord(c, prev, [43, 77], 4, { spread: 26 });
    prev = v;
    const sorted = [...v].sort((a, b) => a - b);
    let m: number;
    if (voice === 'lead') m = voiceChord(c, null, [62, 72], 1, { target: 67 })[0] ?? 67;
    else if (voice === 'bv') m = voiceChord(c, null, [57, 67], 1, { target: 62 })[0] ?? 62;
    else {
      const idx = { B: 0, T: 1, A: 2, S: 3 }[voice];
      m = fitRange(sorted[Math.min(idx, sorted.length - 1)], SATB_RANGES[voice] as unknown as [number, number]);
    }
    for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) {
      push(part, { start: s, dur: e - s, midi: m, lyric: voice === 'lead' ? (first ? 'Oh' : undefined) : first ? 'Ooh' : undefined, lyricSyllabic: first ? 'single' : undefined, velocity: 64 });
      first = false;
    }
  }
}

/** SATB harmony (or unison) for a bridge or final-chorus section. */
const spanSatb = new Map<string, { events: SATBEvent[]; voicings: Voicing[] }>();
export function resetModernCaches() { spanSatb.clear(); }
function genChoirSpan(ctx: Ctx, part: Part, span: Span, voice: 'S' | 'A' | 'T' | 'B', unison: boolean) {
  if (voice === 'S' || unison) { if (voice === 'S' || voice === 'A') genMelody(ctx, part, span, ctx.plan.melody, true); return; }
  let res = spanSatb.get(span.id);
  if (!res) {
    const notes = melIn(ctx, span.start, span.end);
    const lo = notes.length ? Math.min(...notes.map((x) => x.midi as number)) : 60;
    const shift = lo < SATB_RANGES.S[0] - 3 ? 12 : 0;
    const events: SATBEvent[] = [];
    for (const x of notes) {
      const chord = chordAtTime(ctx.plan.chords, x.start);
      const pe = events[events.length - 1];
      const s = (x.midi as number) + shift;
      if (pe && x.dur < ctx.beatLen - EPS && !hasLyrics(x) && pe.chord.start === chord.start) { pe.dur = x.start + x.dur - pe.start; continue; }
      events.push({ start: x.start, dur: x.dur, chord, s, lyric: x.lyric, syll: x.lyricSyllabic, nct: !chordPcs(chord).includes(mod12(s)), src: x });
    }
    res = { events, voicings: harmonizeSATB(events, ctx.tonic) };
    spanSatb.set(span.id, res);
  }
  res.events.forEach((e, i) => {
    const v = res!.voicings[i];
    const m = voice === 'A' ? v.a : voice === 'T' ? v.t : v.b;
    push(part, { start: e.start, dur: Math.min(e.dur, span.end - e.start), midi: m, ...(e.src ? lyricFields(e.src) : { lyric: e.lyric, lyricSyllabic: e.syll }) });
  });
}

// ======================================================================== finishing touches

/** Tempo-based delay settings printed on the guitar parts. */
export function modernFinish(ctx: Ctx, parts: Part[], tempo: number) {
  const d = delayTimes(tempo);
  for (const p of parts) {
    const first = p.notes[0];
    if (!first) continue;
    if (p.instrumentId === 'electricGuitar') p.texts.push({ start: first.start, text: `dotted-8th delay ${d.dotted8} ms, feedback 30%` });
    if (p.instrumentId === 'leadGuitar') p.texts.push({ start: first.start, text: `quarter-note delay ${d.quarter} ms, long reverb` });
    p.texts.sort((a, b) => a.start - b.start);
  }
  void ctx;
}
