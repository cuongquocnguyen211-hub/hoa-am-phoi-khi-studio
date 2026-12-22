import type { ChordSymbol, Dynamic, DrumSound, Mode, Note, Part, Score, Section } from '../core/model';
import { uid } from '../core/model';
import { CHORD_INTERVALS, chordPcs, diatonicStep, mod12 } from '../core/theory';
import type { Analysis } from '../analysis/analyze';
import { INSTRUMENTS, fitRange, type SkillLevel } from './instruments';
import { STYLES, type StyleDef, type StyleId } from './styles';
import { buildPlan, chordAtTime, type Plan, type Span } from './plan';
import { bassNote, guitarVoicing, voiceChord } from './voicing';
import { hasLyrics, lyricFields } from '../core/lyrics';
import { harmonizeSATB, SATB_RANGES, type SATBEvent, type Voicing } from './satb';
import { extendModernPlan, modernFinish, modernRoles, resetModernCaches, setBarLines } from './modern-worship';

export interface InstrumentChoice { instrumentId: string; skill: SkillLevel; name?: string }
export interface ArrangeOptions {
  style: StyleId;
  instruments: InstrumentChoice[];
  passes: number;
  intro: boolean;
  ending: boolean;
  /** modern worship form: bridge build + final chorus (default on) */
  bridge?: boolean;
  /** modern worship form: spontaneous section before the ending (default on) */
  spontaneous?: boolean;
}

export interface ArrangementResult {
  score: Score;
  plan: Plan;
  notes: string[];          // arranger's explanations (artistic + technical purpose)
}

const DYN: Dynamic['mark'][] = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
const dynFor = (i: number): Dynamic['mark'] => DYN[Math.max(0, Math.min(5, i))];

export interface Ctx {
  plan: Plan;
  style: StyleDef;
  tonic: number;
  mode: Mode;
  beats: number;
  beatType: number;
  barLen: number;
  beatLen: number;
  compound: boolean;
  hasVocalMelody: boolean;
  satbCache: Map<number, { events: SATBEvent[]; voicings: Voicing[] }>;
  notes: string[];
}

export function segsIn(ctx: Ctx, s: number, e: number): ChordSymbol[] {
  return ctx.plan.chords
    .filter((c) => c.start < e - 1e-6 && c.start + c.dur > s + 1e-6)
    .map((c) => ({ ...c, start: Math.max(c.start, s), dur: Math.min(c.start + c.dur, e) - Math.max(c.start, s) }));
}
export function melIn(ctx: Ctx, s: number, e: number, src = ctx.plan.melody) {
  return src.filter((n) => n.start >= s - 1e-6 && n.start < e - 1e-6);
}
export function melodyAt(ctx: Ctx, t: number) {
  return ctx.plan.melody.find((n) => n.start <= t + 1e-6 && n.start + n.dur > t + 1e-6);
}
export function barsIn(ctx: Ctx, s: number, e: number) {
  return ctx.plan.measures.filter((m) => m.start >= s - 1e-6 && m.start < e - 1e-6);
}
export const push = (p: Part, n: Note) => { if (n.dur > 1e-3) p.notes.push(n); };

// ------------------------------------------------------------------ melody
export function genMelody(ctx: Ctx, part: Part, span: Span, src: Note[], keepLyrics: boolean) {
  const inst = INSTRUMENTS[part.instrumentId];
  // the pickup into verse 1 sounds during the end of the intro: the singer must still get it
  const from = src === ctx.plan.melody && span.kind === 'pass' && span.pass === 0 && span.firstOfPass ? 0 : span.start;
  const notes = melIn(ctx, from, span.end, src);
  if (!notes.length) return;
  // One octave shift for the whole phrase keeps its contour. Singers get one shift for the
  // whole song, so the tune never jumps an octave between lines (unless it cannot fit at all).
  const shiftFor = (line: Note[]) => {
    const lo = Math.min(...line.map((n) => n.midi as number));
    const hi = Math.max(...line.map((n) => n.midi as number));
    let shift = 0;
    let bestBad = Infinity;
    for (const sh of [-24, -12, 0, 12, 24]) {
      const bad = Math.max(0, inst.comfortable[0] - (lo + sh)) + Math.max(0, hi + sh - inst.comfortable[1]);
      if (bad < bestBad || (bad === bestBad && Math.abs(sh) < Math.abs(shift))) { bestBad = bad; shift = sh; }
    }
    return { shift, fits: lo + shift >= inst.full[0] && hi + shift <= inst.full[1] };
  };
  const whole = inst.family === 'voice' ? shiftFor(src) : null;
  const best = whole?.fits ? whole.shift : shiftFor(notes).shift;
  for (const n of notes) push(part, { start: n.start, dur: Math.min(n.dur, span.end - n.start), midi: (n.midi as number) + best, ...(keepLyrics ? lyricFields(n) : {}), artic: n.artic, doubleDot: n.doubleDot, staff: 1 });
}

// ------------------------------------------------------------------ countermelody
export function genCounter(ctx: Ctx, part: Part, span: Span, where: 'above' | 'below', skill: SkillLevel, density: number) {
  const inst = INSTRUMENTS[part.instrumentId];
  const range: [number, number] = [inst.comfortable[0], inst.comfortable[1]];
  const segs = segsIn(ctx, span.start, span.end);
  const mel = melIn(ctx, span.start, span.end);
  if (!segs.length) return;
  const melMid = mel.length ? mel.reduce((s, n) => s + (n.midi as number), 0) / mel.length : (range[0] + range[1]) / 2;
  const centre = where === 'above' ? Math.min(range[1] - 4, melMid + 9) : Math.max(range[0] + 4, melMid - 10);
  const unit = skill === 'beginner' ? 1 : skill === 'intermediate' ? (density > 3 ? 0.5 : 1) : 0.5;
  let prev: number | null = null;
  const out: Note[] = [];
  const guide = (c: ChordSymbol, t: number, near: number) => {
    const ints = CHORD_INTERVALS[c.quality];
    const pref = [ints[1], ints[3], ints[2], 0].filter((x) => x !== undefined).map((i) => mod12(c.root + (i as number)));
    const m = melodyAt(ctx, t)?.midi ?? null;
    let best = near;
    let bestCost = Infinity;
    for (let x = range[0]; x <= range[1]; x++) {
      const pi = pref.indexOf(mod12(x));
      if (pi < 0) continue;
      let cost = Math.abs(x - near) + pi * 1.5;
      if (m !== null) {
        const d = x - m;
        if (Math.abs(d) < 3) cost += 12;
        if (where === 'above' && d < 0) cost += 6;
        if (where === 'below' && d > 0) cost += 6;
        if (mod12(d) === 0) cost += 6; // avoid doubling the melody pitch class
      }
      cost += Math.abs(x - centre) * 0.3;
      if (cost < bestCost) { bestCost = cost; best = x; }
    }
    return best;
  };
  const scaleRun = (from: number, to: number, start: number, len: number, c: ChordSymbol) => {
    // stepwise diatonic line from `from` toward `to` filling `len` quarters in `unit` steps
    const steps = Math.max(1, Math.floor(len / unit + 1e-6));
    const dir = Math.sign(to - from) || (where === 'above' ? -1 : 1);
    let p = from;
    const res: Note[] = [];
    for (let i = 0; i < steps; i++) {
      const tt = start + i * unit;
      res.push({ start: tt, dur: unit, midi: p, staff: 1 });
      const remaining = steps - i - 1;
      if (remaining <= 0) break;
      const dist = Math.abs(to - p);
      if (dist > 0 && dist <= remaining * 2 + 2) p = diatonicStep(p, dir, ctx.tonic, ctx.mode);
      else p = diatonicStep(p, remaining % 2 ? dir : -dir, ctx.tonic, ctx.mode); // neighbour-note motion
      p = fitRange(p, range);
    }
    void c;
    return res;
  };
  segs.forEach((c, i) => {
    const target = guide(c, c.start, prev ?? centre);
    // melody activity inside this chord: where does it hold long notes or rest?
    const mIn = mel.filter((n) => n.start >= c.start - 1e-6 && n.start < c.start + c.dur - 1e-6);
    const longNote = mIn.find((n) => n.dur >= Math.max(1.5, ctx.beatLen * 2) - 1e-6);
    const restGap = mIn.length === 0;
    const breatheFirst = i === 0 && (inst.breath ?? false) && segs.length > 2;
    if (breatheFirst) { prev = target; return; } // enter after the singer's first words
    if ((longNote || restGap) && density >= 2) {
      // answer the melody while it sustains (call and response)
      const winStart = longNote ? Math.max(c.start, longNote.start + ctx.beatLen) : c.start;
      const winEnd = c.start + c.dur;
      if (winStart > c.start + 1e-6) out.push({ start: c.start, dur: winStart - c.start, midi: target, staff: 1 });
      const nextC = segs[i + 1];
      const nextTarget = nextC ? guide(nextC, nextC.start, target) : target;
      const lastPhrase = span.lastOfPass && i === segs.length - 1;
      if (lastPhrase && mel.length >= 3) {
        // echo motif: imitate the last melodic gesture a 3rd/6th away
        const motif = mel.slice(-3);
        let p = target;
        let tt = winStart;
        for (let k = 0; k < motif.length && tt < winEnd - 1e-6; k++) {
          const d = k === motif.length - 1 ? winEnd - tt : Math.min(motif[k].dur, unit * 2, winEnd - tt);
          out.push({ start: tt, dur: d, midi: p, staff: 1 });
          if (k < motif.length - 1) {
            const step = Math.sign((motif[k + 1].midi as number) - (motif[k].midi as number));
            p = fitRange(diatonicStep(p, step || 1, ctx.tonic, ctx.mode), range);
          }
          tt += d;
        }
      } else {
        out.push(...scaleRun(target, nextTarget, winStart, winEnd - winStart, c));
      }
    } else {
      out.push({ start: c.start, dur: c.dur, midi: target, staff: 1 });
    }
    prev = out.length ? (out[out.length - 1].midi as number) : target;
  });
  // fix parallel perfect intervals with the melody and merge repeated notes
  let last: Note | undefined;
  for (const n of out) {
    const m = melodyAt(ctx, n.start)?.midi;
    if (last && m != null) {
      const pm = melodyAt(ctx, last.start)?.midi;
      if (pm != null && pm !== m) {
        const i1 = mod12((last.midi as number) - pm);
        const i2 = mod12((n.midi as number) - m);
        if ((i1 === 0 && i2 === 0) || (i1 === 7 && i2 === 7)) n.midi = fitRange(diatonicStep(n.midi as number, where === 'above' ? 1 : -1, ctx.tonic, ctx.mode), range);
      }
    }
    if (last && last.midi === n.midi && Math.abs(last.start + last.dur - n.start) < 1e-6 && n.dur >= 1) { last.dur += n.dur; continue; }
    push(part, n);
    last = part.notes[part.notes.length - 1];
  }
}

// ------------------------------------------------------------------ pads / sustained harmony
export function genPad(ctx: Ctx, part: Part, span: Span, voices: number, range: [number, number], twoStaves: boolean, belowMelody: boolean, rhythm: 'sustain' | 'pulse8' | 'pulse4' = 'sustain') {
  let prev: number[] | null = null;
  for (const c of segsIn(ctx, span.start, span.end)) {
    const mel = melIn(ctx, c.start, c.start + c.dur);
    const ceiling = belowMelody && mel.length ? Math.max(range[0] + 10, Math.min(...mel.map((n) => n.midi as number)) - 2) : undefined;
    const v = voiceChord(c, prev, range, voices, { ceiling, spread: voices <= 3 ? 12 : 16 });
    prev = v;
    const step = rhythm === 'pulse8' ? 0.5 : rhythm === 'pulse4' ? ctx.beatLen : c.dur;
    for (let t = c.start; t < c.start + c.dur - 1e-6; t += step) {
      const d = Math.min(step, c.start + c.dur - t);
      for (const m of v) push(part, { start: t, dur: d, midi: m, staff: twoStaves && m < 60 ? 2 : 1, velocity: rhythm === 'sustain' ? 70 : Math.abs((t - c.start) % ctx.beatLen) < 1e-6 ? 84 : 64 });
    }
  }
}

// ------------------------------------------------------------------ bass line
export function genBass(ctx: Ctx, part: Part, span: Span, intensity: number, range: [number, number]) {
  const segs = segsIn(ctx, span.start, span.end);
  let prev = Math.round((range[0] + range[1]) / 2) - 5;
  const walking = ctx.style.id === 'gospel' && intensity >= 4;
  segs.forEach((c, i) => {
    const root = bassNote(c, prev, range);
    const next = segs[i + 1] ?? ctx.plan.chords.find((x) => x.start >= c.start + c.dur - 1e-6);
    const fifth = root + 7 <= range[1] ? root + 7 : root - 5;
    const end = c.start + c.dur;
    if (intensity <= 2) {
      // one sustained root per bar
      for (const [s, e] of splitAtBars(ctx, c.start, end)) push(part, { start: s, dur: e - s, midi: root });
    } else if (intensity === 3) {
      for (const [s, e] of splitAtBars(ctx, c.start, end)) {
        const len = e - s;
        if (len >= 4 - 1e-6 && !ctx.compound) { push(part, { start: s, dur: 2, midi: root }); push(part, { start: s + 2, dur: len - 2, midi: fifth }); }
        else if (ctx.compound && len >= 3 - 1e-6) { push(part, { start: s, dur: 1.5, midi: root }); push(part, { start: s + 1.5, dur: len - 1.5, midi: fifth }); }
        else push(part, { start: s, dur: len, midi: root });
      }
    } else {
      const unit = intensity >= 5 && ctx.style.drumFeel === 'pop' ? 0.5 : ctx.beatLen;
      const pattern = walking ? [0, CHORD_INTERVALS[c.quality][1], 7, 0] : [0];
      let k = 0;
      for (let t = c.start; t < end - 1e-6; t += unit, k++) {
        const isLast = t + unit >= end - 1e-6;
        let m = root + (pattern[k % pattern.length] ?? 0);
        if (isLast && next && c.dur >= 2 * ctx.beatLen) {
          const nr = bassNote(next, root, range);
          m = nr > root ? nr - 1 : nr + (walking ? 1 : 2); // chromatic or diatonic approach
          if (!walking) m = diatonicStep(nr, nr > root ? -1 : 1, ctx.tonic, ctx.mode);
        }
        push(part, { start: t, dur: Math.min(unit, end - t), midi: fitRange(m, range), artic: unit < 1 && k % 2 === 1 ? ['staccato'] : undefined });
      }
    }
    prev = root;
  });
}

export function splitAtBars(ctx: Ctx, s: number, e: number): [number, number][] {
  const out: [number, number][] = [];
  let cur = s;
  for (const m of ctx.plan.measures) {
    const ms = m.start;
    if (ms > cur + 1e-6 && ms < e - 1e-6) { out.push([cur, ms]); cur = ms; }
  }
  out.push([cur, e]);
  return out;
}

// ------------------------------------------------------------------ piano
export function genPiano(ctx: Ctx, part: Part, span: Span, intensity: number, carriesMelody: boolean, melodySrc: Note[]) {
  const feel = ctx.style.pianoFeel;
  let prevRH: number[] | null = null;
  let prevBass = 43;
  const segs = segsIn(ctx, span.start, span.end);
  if (carriesMelody) {
    // right hand: melody with harmony notes beneath on longer notes
    for (const n of melIn(ctx, span.start, span.end, melodySrc)) {
      const m = fitRange(n.midi as number, [60, 86]);
      push(part, { start: n.start, dur: n.dur, midi: m, staff: 1 });
      const c = chordAtTime(ctx.plan.chords, n.start);
      if (n.dur >= ctx.beatLen - 1e-6 && c && intensity >= 2) {
        const below = voiceChord(c, null, [m - 11, m - 3], intensity >= 4 ? 2 : 1, { ceiling: m - 3 });
        for (const b of below) push(part, { start: n.start, dur: n.dur, midi: b, staff: 1 });
      }
    }
  }
  segs.forEach((c, si) => {
    const end = c.start + c.dur;
    const bass = bassNote(c, prevBass, [36, 52]);
    prevBass = bass;
    const mel = melIn(ctx, c.start, end);
    const ceiling = mel.length ? Math.max(64, Math.min(...mel.map((n) => n.midi as number)) - 1) : 76;
    const rh = carriesMelody ? null : voiceChord(c, prevRH, [53, 79], feel === 'gospel' && intensity >= 3 ? 4 : 3, { ceiling, spread: 12 });
    if (rh) prevRH = rh;
    const LH = (t: number, d: number, m: number, vel = 70) => push(part, { start: t, dur: d, midi: m, staff: 2, velocity: vel });
    const RH = (t: number, d: number, notes: number[], vel = 66) => notes.forEach((m) => push(part, { start: t, dur: d, midi: m, staff: 1, velocity: vel }));
    const tones = chordPcs(c);
    const third = bass + mod12(tones[1] - mod12(bass));
    const fifth = bass + mod12(tones[2] - mod12(bass));
    if (intensity <= 1) {
      for (const [s, e] of splitAtBars(ctx, c.start, end)) { LH(s, e - s, bass); if (rh) RH(s, e - s, rh, 58); }
      return;
    }
    if (feel === 'alberti' && !carriesMelody && intensity <= 3) {
      for (const [s, e] of splitAtBars(ctx, c.start, end)) LH(s, e - s, bass);
      const [lo, mid, hi] = rh!;
      const pat = [lo, hi, mid, hi];
      let k = 0;
      for (let t = c.start; t < end - 1e-6; t += 0.5, k++) push(part, { start: t, dur: Math.min(0.5, end - t), midi: pat[k % 4], staff: 1, velocity: k % 2 ? 54 : 64 });
      return;
    }
    if (intensity === 2 || (feel === 'arpeggio' && intensity <= 3)) {
      // flowing left-hand arpeggio (root–5th–10th) under sustained right hand
      const pat = [bass, fifth + (fifth < bass ? 12 : 0), third + 12, fifth + (fifth < bass ? 12 : 0)];
      let k = 0;
      for (let t = c.start; t < end - 1e-6; t += 0.5, k++) LH(t, Math.min(0.5, end - t), pat[k % pat.length], k % pat.length === 0 ? 72 : 58);
      if (rh) for (const [s, e] of splitAtBars(ctx, c.start, end)) RH(s, e - s, rh, 60);
      return;
    }
    if (feel === 'gospel') {
      // octave bass on strong beats + chromatic walk-up into the next chord; syncopated RH stabs
      for (const [s, e] of splitAtBars(ctx, c.start, end)) {
        const len = e - s;
        LH(s, Math.min(len, ctx.beatLen * 1.5), bass, 80);
        if (bass - 12 >= 28) LH(s, Math.min(len, ctx.beatLen * 1.5), bass - 12, 80);
        if (len >= 3 && !ctx.compound) LH(s + 2, Math.min(1, len - 2), fifth, 66);
      }
      const next = segs[si + 1];
      if (next && c.dur >= 2) {
        const nb = bassNote(next, bass, [36, 52]);
        part.notes = part.notes.filter((n) => !(n.staff === 2 && n.start >= end - 1 - 1e-6 && n.start < end - 1e-6));
        LH(end - 1, 0.5, nb - 2, 70);
        LH(end - 0.5, 0.5, nb - 1, 74);
      }
      if (rh) {
        const hits = ctx.beats === 3 ? [0, 1, 2] : [0, 1.5, 3];
        for (const [s, e] of splitAtBars(ctx, c.start, end)) for (let h = 0; h < hits.length; h++) {
          const t = s + hits[h];
          if (t >= e - 1e-6) continue;
          const d = Math.min((hits[h + 1] ?? ctx.barLen) - hits[h], e - t);
          RH(t, d, rh, h === 1 ? 78 : 68);
        }
      }
      return;
    }
    // pulse / block (intensity >= 3)
    const step = intensity >= 4 && feel === 'pulse' ? 0.5 : ctx.beatLen;
    for (const [s, e] of splitAtBars(ctx, c.start, end)) {
      LH(s, e - s, bass, 74);
      if (intensity >= 4 && bass - 12 >= 28) LH(s, e - s, bass - 12, 74);
      if (rh) {
        let k = 0;
        for (let t = s; t < e - 1e-6; t += step, k++) RH(t, Math.min(step, e - t), rh, Math.abs((t - s) % ctx.beatLen) < 1e-6 ? 72 : 58);
      }
    }
  });
}

// ------------------------------------------------------------------ guitar
export function genGuitar(ctx: Ctx, part: Part, span: Span, intensity: number) {
  for (const bar of barsIn(ctx, span.start, span.end)) {
    const bs = Math.max(bar.start, span.start);
    const be = Math.min(bar.start + bar.length, span.end);
    if (intensity <= 2) {
      // finger-picking p-i-m-a
      let k = 0;
      for (let t = bs; t < be - 1e-6; t += 0.5, k++) {
        const c = chordAtTime(ctx.plan.chords, t);
        const v = guitarVoicing(c);
        const order = ctx.beats === 3 ? [0, 2, 3, 4, 3, 2] : [0, 2, 3, 4, 1, 3, 4, 3];
        const idx = Math.min(v.length - 1, order[k % order.length]);
        push(part, { start: t, dur: Math.min(0.5, be - t), midi: v[idx], velocity: idx === 0 ? 70 : 56 });
      }
    } else {
      const pat = intensity === 3
        ? (ctx.compound ? [0, 1.5] : Array.from({ length: Math.round(bar.length / ctx.beatLen) }, (_, i) => i * ctx.beatLen))
        : ctx.beats === 3 && !ctx.compound ? [0, 1, 1.5, 2, 2.5] : ctx.compound ? [0, 1, 1.5, 2.5] : [0, 1, 1.5, 2.5, 3, 3.5];
      const hits = pat.map((p) => bar.start + p).filter((t) => t >= bs - 1e-6 && t < be - 1e-6);
      // also strike on chord changes
      for (const c of ctx.plan.chords) if (c.start > bs + 1e-6 && c.start < be - 1e-6 && !hits.some((h) => Math.abs(h - c.start) < 1e-6)) hits.push(c.start);
      hits.sort((a, b) => a - b);
      hits.forEach((t, i) => {
        const d = (hits[i + 1] ?? be) - t;
        const c = chordAtTime(ctx.plan.chords, t);
        const v = guitarVoicing(c);
        const down = Math.abs((t - bar.start) % 1) < 1e-6;
        const notes = down ? v : v.slice(Math.max(0, v.length - 4)); // up-strums catch the top strings
        notes.forEach((m) => push(part, { start: t, dur: d, midi: m, velocity: down ? 76 : 60 }));
      });
    }
  }
}

export function genElectricGuitar(ctx: Ctx, part: Part, span: Span, intensity: number) {
  const range: [number, number] = [59, 81];
  if (intensity <= 3) {
    // sustained high dyads with volume swells
    for (const c of segsIn(ctx, span.start, span.end)) {
      const v = voiceChord(c, null, range, 2, { spread: 9, target: 71 });
      for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) v.forEach((m) => push(part, { start: s, dur: e - s, midi: m, velocity: 60 }));
    }
    return;
  }
  // rhythmic 8th-note motif of upper chord tones (dotted-8th delay implied)
  for (const c of segsIn(ctx, span.start, span.end)) {
    const v = voiceChord(c, null, range, 3, { spread: 12, target: 72 });
    const pat = [v[2], v[1], v[0], v[1]];
    let k = 0;
    for (let t = c.start; t < c.start + c.dur - 1e-6; t += 0.5, k++) push(part, { start: t, dur: Math.min(0.5, c.start + c.dur - t), midi: pat[k % 4], velocity: k % 4 === 0 ? 80 : 62 });
  }
}

// ------------------------------------------------------------------ drums & percussion
export function drumHit(part: Part, t: number, d: number, s: DrumSound, vel = 80) {
  part.notes.push({ start: t, dur: d, midi: null, drum: s, velocity: vel });
}

function genDrums(ctx: Ctx, part: Part, span: Span, intensity: number, nextIntensity: number, light: boolean, isEnding: boolean) {
  const bars = barsIn(ctx, span.start, span.end);
  const cinematic = ctx.style.drumFeel === 'cinematic';
  bars.forEach((bar, bi) => {
    const bs = bar.start;
    const len = bar.length;
    const lastBar = bi === bars.length - 1;
    const wantsFill = lastBar && !isEnding && nextIntensity >= 3 && intensity >= 3;
    const fillLen = wantsFill ? (intensity >= 4 ? Math.min(2, len) : Math.min(1, len)) : 0;
    const grooveEnd = bs + len - fillLen;
    if (isEnding && lastBar) {
      drumHit(part, bs, len, 'crash', 100);
      drumHit(part, bs, len, cinematic ? 'tomLow' : 'kick', 100);
      return;
    }
    if (light) {
      if (lastBar && nextIntensity > intensity) for (let t = bs + len - 2 >= bs ? bs + len - 2 : bs; t < bs + len - 1e-6; t += 0.25) drumHit(part, t, 0.25, 'ride', 40 + (t - bs) * 12);
      return;
    }
    if (cinematic) {
      if (intensity >= 4) {
        drumHit(part, bs, ctx.beatLen, 'tomLow', 96);
        if (len >= 3) drumHit(part, bs + (ctx.beats === 3 ? 2 : 2), ctx.beatLen, 'tomLow', 80);
      }
      if (bi === 0 && intensity >= 5) drumHit(part, bs, len, 'crash', 100);
      if (wantsFill) for (let t = bs + len - fillLen; t < bs + len - 1e-6; t += 0.25) drumHit(part, t, 0.25, 'tomLow', 60 + (t - bs) * 10);
      return;
    }
    const half = ctx.beatLen;
    for (let t = bs; t < grooveEnd - 1e-6; t += 0.5) {
      const pos = t - bs;
      const onBeat = Math.abs(pos % half) < 1e-6;
      const beatNo = Math.round(pos / half);
      const cymbal: DrumSound = intensity >= 5 ? 'ride' : 'hihat';
      if (intensity >= 3 || onBeat) drumHit(part, t, 0.5, cymbal, onBeat ? 74 : 54);
      if (ctx.compound) {
        if (Math.abs(pos) < 1e-6) drumHit(part, t, 0.5, 'kick', 90);
        if (Math.abs(pos - 1.5) < 1e-6) drumHit(part, t, 0.5, intensity >= 3 ? 'snare' : 'rim', 82);
      } else if (ctx.beats === 3) {
        if (beatNo === 0 && onBeat) drumHit(part, t, 0.5, 'kick', 90);
        if ((beatNo === 1 || beatNo === 2) && onBeat && intensity >= 3) drumHit(part, t, 0.5, beatNo === 2 ? 'snare' : 'rim', 70);
      } else {
        if (onBeat && (beatNo === 0 || beatNo === 2)) drumHit(part, t, 0.5, 'kick', 92);
        if (!onBeat && beatNo === 2 && intensity >= 4) drumHit(part, t, 0.5, 'kick', 72);
        if (onBeat && (beatNo === 1 || beatNo === 3)) drumHit(part, t, 0.5, intensity >= 3 ? 'snare' : 'rim', intensity >= 4 ? 96 : 76);
      }
    }
    if (bi === 0 && (intensity >= 4 || span.isClimax)) drumHit(part, bs, 1, 'crash', 100);
    if (fillLen) {
      const sounds: DrumSound[] = ['snare', 'snare', 'tomHi', 'tomHi', 'tomMid', 'tomMid', 'tomLow', 'tomLow'];
      let k = 0;
      for (let t = grooveEnd; t < bs + len - 1e-6; t += 0.25, k++) drumHit(part, t, 0.25, sounds[Math.min(sounds.length - 1, Math.floor((k * 8) / (fillLen / 0.25)))], 70 + k * 3);
      part.texts.push({ start: grooveEnd, text: 'fill' });
    }
  });
}

export function genPercussion(ctx: Ctx, part: Part, span: Span, intensity: number) {
  for (const bar of barsIn(ctx, span.start, span.end)) {
    for (let t = bar.start; t < bar.start + bar.length - 1e-6; t += intensity >= 4 ? 0.25 : 0.5) {
      const pos = t - bar.start;
      drumHit(part, t, intensity >= 4 ? 0.25 : 0.5, 'shaker', Math.abs(pos % 1) < 1e-6 ? 70 : 48);
    }
    if (intensity >= 5 && !ctx.compound) for (let b = 1; b < Math.round(bar.length); b += 2) drumHit(part, bar.start + b, 1, 'tambourine', 80);
  }
}

// ------------------------------------------------------------------ SATB / choir / organ hymn
function satbFor(ctx: Ctx, pass: number, extraEvents?: SATBEvent[]): { events: SATBEvent[]; voicings: Voicing[] } {
  if (extraEvents) return { events: extraEvents, voicings: harmonizeSATB(extraEvents, ctx.tonic) };
  const cached = ctx.satbCache.get(pass);
  if (cached) return cached;
  const off = ctx.plan.passOffsets[pass];
  const next = ctx.plan.passOffsets[pass + 1];
  const passEnd = next !== undefined ? next + (ctx.plan.passOffsets[0] - ctx.plan.passOffsets[0]) : Infinity;
  const notes = ctx.plan.melody.filter((n) => n.start >= off - 1e-6 && (next === undefined || n.start < (ctx.plan.spans.find((s) => s.pass === pass + 1)?.start ?? passEnd) - 1e-6));
  // soprano must be in range: shift the whole line by octaves if needed
  const lo = Math.min(...notes.map((n) => n.midi as number));
  const shift = lo < SATB_RANGES.S[0] - 3 ? 12 : 0;
  const events: SATBEvent[] = [];
  notes.forEach((n) => {
    const chord = chordAtTime(ctx.plan.chords, n.start);
    const prev = events[events.length - 1];
    const s = (n.midi as number) + shift;
    const isChordTone = chordPcs(chord).includes(mod12(s));
    const chordChanged = !prev || prev.chord.start !== chord.start;
    const shortMelisma = n.dur < ctx.beatLen - 1e-6 && !hasLyrics(n) && prev && !chordChanged;
    if (shortMelisma) { prev.dur = n.start + n.dur - prev.start; return; }
    events.push({ start: n.start, dur: n.dur, chord, s, lyric: n.lyric, syll: n.lyricSyllabic, nct: !isChordTone, src: n });
  });
  // non-chord tones on weak beats keep the previous lower voices
  const voicings = harmonizeSATB(events, ctx.tonic);
  const res = { events, voicings };
  ctx.satbCache.set(pass, res);
  return res;
}

export function genChoirVoice(ctx: Ctx, part: Part, span: Span, voice: 'S' | 'A' | 'T' | 'B', unison: boolean) {
  if (span.kind !== 'pass') return;
  const { events, voicings } = satbFor(ctx, span.pass);
  if (unison) {
    if (voice === 'T' || voice === 'B') return;
    genMelody(ctx, part, span, ctx.plan.melody, true);
    return;
  }
  if (voice === 'S') { genMelody(ctx, part, span, ctx.plan.melody, true); return; }
  events.forEach((e, i) => {
    if (e.start < span.start - 1e-6 || e.start >= span.end - 1e-6) return;
    const v = voicings[i];
    const m = voice === 'A' ? v.a : voice === 'T' ? v.t : v.b;
    push(part, { start: e.start, dur: Math.min(e.dur, span.end - e.start), midi: m, ...(e.src ? lyricFields(e.src) : { lyric: e.lyric, lyricSyllabic: e.syll }) });
  });
}

function genOrganHymn(ctx: Ctx, part: Part, span: Span, intensity: number) {
  if (span.kind !== 'pass') { genPad(ctx, part, span, 4, [43, 76], true, false); return; }
  const { events, voicings } = satbFor(ctx, span.pass);
  let last: Record<string, Note | undefined> = {};
  events.forEach((e, i) => {
    if (e.start < span.start - 1e-6 || e.start >= span.end - 1e-6) return;
    const v = voicings[i];
    const entries: [string, number, number][] = [['s', v.s, 1], ['a', v.a, 1], ['t', v.t, 2], ['b', v.b, 2]];
    if (intensity >= 4 && v.b - 12 >= 36) entries.push(['p', v.b - 12, 2]);
    for (const [k, m, staff] of entries) {
      const l = last[k];
      if (l && l.midi === m && Math.abs(l.start + l.dur - e.start) < 1e-6 && k !== 's') { l.dur += e.dur; continue; } // tie common tones (legato organ style)
      const n: Note = { start: e.start, dur: Math.min(e.dur, span.end - e.start), midi: m, staff };
      part.notes.push(n);
      last[k] = n;
    }
  });
  // melisma notes of the soprano (the SATB events merged them) – organ plays the real melody on top
  part.notes = part.notes.filter((n) => !(n.staff === 1 && n.midi !== null && events.some((e, i) => Math.abs(e.start - n.start) < 1e-6 && voicings[i].s === n.midi && false)));
  void last;
}

export function genBackingVocals(ctx: Ctx, part: Part, span: Span) {
  for (const n of melIn(ctx, span.start, span.end)) {
    const c = chordAtTime(ctx.plan.chords, n.start);
    const m = n.midi as number;
    let h = -1;
    for (let d = 3; d <= 9; d++) if (chordPcs(c).includes(mod12(m - d))) { h = m - d; break; }
    if (h < 0) h = diatonicStep(m, -2, ctx.tonic, ctx.mode);
    push(part, { start: n.start, dur: n.dur, midi: fitRange(h, INSTRUMENTS.backingVocals.comfortable), ...lyricFields(n) });
  }
}

// ------------------------------------------------------------------ string section
function genStringsSection(ctx: Ctx, parts: Part[], span: Span, intensity: number, roles: Map<string, string>) {
  // members that are in "pad" role share one voicing so the section voice-leads as a unit
  const members = parts.filter((p) => roles.get(p.id) === 'pad').sort((a, b) => INSTRUMENTS[b.instrumentId].comfortable[1] - INSTRUMENTS[a.instrumentId].comfortable[1]);
  if (!members.length) return;
  let prev: number[] | null = null;
  const ostinato = (ctx.style.id === 'cinematic' && intensity >= 4) || (ctx.style.form === 'modern' && intensity >= 5);
  for (const c of segsIn(ctx, span.start, span.end)) {
    const mel = melIn(ctx, c.start, c.start + c.dur);
    const ceiling = mel.length && intensity < 5 ? Math.max(67, Math.min(...mel.map((n) => n.midi as number)) - 1) : 84;
    const v = voiceChord(c, prev, [50, 84], members.length, { ceiling, spread: members.length * 7 + 5 });
    prev = v;
    const desc = [...v].sort((a, b) => b - a);
    members.forEach((p, i) => {
      const inst = INSTRUMENTS[p.instrumentId];
      const m = fitRange(desc[Math.min(i, desc.length - 1)], inst.comfortable);
      const moving = ostinato && (p.instrumentId === 'violin2' || p.instrumentId === 'viola');
      if (moving) {
        for (let t = c.start; t < c.start + c.dur - 1e-6; t += 0.5) push(p, { start: t, dur: Math.min(0.5, c.start + c.dur - t), midi: m, artic: ['staccato'], velocity: Math.abs((t - c.start) % ctx.beatLen) < 1e-6 ? 82 : 60 });
      } else for (const [s, e] of splitAtBars(ctx, c.start, c.start + c.dur)) push(p, { start: s, dur: e - s, midi: m });
    });
  }
}

// ------------------------------------------------------------------ role planning
export interface RolePlan { role: string; detail?: string }

export function planRoles(ctx: Ctx, parts: Part[], span: Span, spanIdx: number): Map<string, RolePlan> {
  const roles = new Map<string, RolePlan>();
  const st = ctx.style;
  const I = span.intensity;
  const ids = parts.map((p) => p.instrumentId);
  const has = (id: string) => ids.includes(id);
  const vocalLead = ctx.hasVocalMelody;
  const bassInst = ['bass', 'contrabass'].find(has) ?? (has('cello') ? 'cello' : undefined);
  const melodyCandidates = parts.filter((p) => INSTRUMENTS[p.instrumentId].roles.includes('melody') && !['leadVocal', 'soprano', 'piano', 'organ'].includes(p.instrumentId));
  const counterCandidates = parts.filter((p) => INSTRUMENTS[p.instrumentId].roles.includes('counter') && !['bass', 'contrabass'].includes(p.instrumentId));
  // lead for this span when nobody sings
  let lead: Part | undefined;
  if (span.kind === 'intro') {
    lead = melodyCandidates.find((p) => ['flute', 'oboe', 'violin', 'cello', 'clarinet'].includes(p.instrumentId)) ?? parts.find((p) => p.instrumentId === 'piano') ?? melodyCandidates[0];
  } else if (span.kind === 'pass' && !vocalLead) {
    if (melodyCandidates.length) {
      const climaxLead = span.isClimax || I >= 5 ? melodyCandidates.find((p) => ['violin', 'trumpet'].includes(p.instrumentId)) : undefined;
      lead = climaxLead ?? melodyCandidates[span.pass % melodyCandidates.length];
    } else lead = parts.find((p) => ['piano', 'organ'].includes(p.instrumentId));
  }
  // countermelody: one voice (two at the climax), rotating so the color changes
  const counters: Part[] = [];
  if (span.kind === 'pass' && I >= 2) {
    const pool = counterCandidates.filter((p) => p !== lead && (st.entry[p.instrumentId] ?? 0) <= I);
    if (pool.length) {
      counters.push(pool[(span.pass + span.phrase) % pool.length]);
      if (I >= 5 && pool.length > 1) {
        const low = pool.find((p) => ['cello', 'horn', 'viola'].includes(p.instrumentId) && p !== counters[0]);
        if (low) counters.push(low);
      }
    }
  }
  for (const p of parts) {
    const id = p.instrumentId;
    const inst = INSTRUMENTS[id];
    const entry = st.entry[id] ?? 1;
    let role: RolePlan = { role: 'tacet' };
    if (p === lead) role = { role: span.kind === 'intro' ? 'solo' : 'melody' };
    else if (counters.includes(p)) role = { role: 'counter', detail: counters.indexOf(p) === 0 && !['cello', 'horn', 'viola'].includes(id) ? 'above' : 'below' };
    else if (id === 'leadVocal') role = { role: span.kind === 'pass' ? 'melody' : 'tacet' };
    else if (['soprano', 'alto', 'tenor', 'baritoneBass'].includes(id)) {
      if (span.kind === 'pass') role = { role: I <= 2 && has('leadVocal') ? (id === 'soprano' || id === 'alto' ? 'unison' : 'tacet') : 'satb' };
      else if (span.kind === 'ending' && ['IV', 'iv'].includes(st.endingTag[st.endingTag.length - 2] ?? '')) role = { role: 'amen' };
    } else if (id === 'backingVocals') role = { role: span.kind === 'pass' && I >= 4 ? 'harmony' : 'tacet' };
    else if (I < entry) {
      if (id === 'drums' && I === entry - 1 && span.kind !== 'ending') role = { role: 'swell' };
      else role = { role: 'tacet' };
    } else if (id === 'piano') role = { role: lead === p ? 'melody' : 'accomp' };
    else if (id === 'organ') role = { role: st.id === 'gospel' || st.id === 'band' ? 'pad' : 'hymn' };
    else if (id === 'acousticGuitar') role = { role: 'guitar' };
    else if (id === 'electricGuitar') role = { role: 'eguitar' };
    else if (id === 'bass' || id === 'contrabass') role = { role: 'bass' };
    else if (id === 'cello') role = { role: bassInst === 'cello' || (has('contrabass') && I >= 2) ? 'bass' : 'pad' };
    else if (id === 'drums') role = { role: 'groove' };
    else if (id === 'percussion') role = { role: st.drumFeel === 'cinematic' ? 'timpani' : 'shaker' };
    else if (['violin', 'violin2', 'viola'].includes(id)) role = { role: I >= 2 || id !== 'violin' ? 'pad' : 'tacet' };
    else if (id === 'strings' || id === 'synthPad') role = { role: 'pad2' };
    else if (id === 'horn') role = { role: I >= 3 ? 'brasspad' : 'tacet' };
    else if (id === 'trombone') role = { role: I >= 4 ? 'brassbass' : 'tacet' };
    else if (id === 'trumpet') role = { role: I >= 5 ? 'descant' : 'tacet' };
    else if (['flute', 'oboe', 'clarinet', 'altoSax'].includes(id)) role = { role: I >= 4 && id === 'clarinet' ? 'brasspad' : 'tacet' };
    // a melody instrument is not idle in the intro if it isn't the soloist but intensity allows pads
    if (span.kind === 'ending' && role.role === 'melody') role = { role: inst.family === 'voice' ? 'tacet' : 'hold' };
    roles.set(p.id, role);
  }
  void spanIdx;
  return roles;
}

const ROLE_LABEL: Record<string, string> = {
  tacet: 'tacet', solo: 'solo (intro)', melody: 'melody', counter: 'countermelody', unison: 'unison melody', satb: 'SATB harmony', amen: '"Amen"',
  harmony: 'harmony vocals', swell: 'cymbal swell', accomp: 'accompaniment', hymn: 'hymn harmony', pad: 'sustained pad', pad2: 'pad', guitar: 'rhythm guitar',
  eguitar: 'ambient/lead guitar', bass: 'bass line', groove: 'groove', timpani: 'timpani hits', shaker: 'shaker', brasspad: 'sustained harmony', brassbass: 'chorale bass', descant: 'descant', hold: 'final chord',
};

// ------------------------------------------------------------------ main entry
export function arrange(source: Score, analysis: Analysis, opts: ArrangeOptions): ArrangementResult {
  const style = STYLES[opts.style];
  const plan = buildPlan(source, analysis, style, Math.max(1, Math.min(4, opts.passes)), opts.intro, opts.ending);
  const modern = style.form === 'modern';
  if (modern) {
    extendModernPlan(plan, source, analysis, style, { bridge: opts.bridge ?? true, spontaneous: opts.spontaneous ?? true });
    setBarLines(plan.measures);
    resetModernCaches();
  }
  const ctx: Ctx = {
    plan, style, tonic: analysis.key.tonic, mode: analysis.key.mode, beats: source.beats, beatType: source.beatType,
    barLen: (source.beats * 4) / source.beatType, beatLen: source.beatType === 8 && source.beats % 3 === 0 ? 1.5 : 4 / source.beatType,
    compound: source.beatType === 8 && source.beats % 3 === 0,
    hasVocalMelody: opts.instruments.some((i) => ['leadVocal', 'soprano'].includes(i.instrumentId)),
    satbCache: new Map(), notes: [],
  };
  const notes: string[] = [];
  const parts: Part[] = opts.instruments.map((ch) => ({ id: uid(), instrumentId: ch.instrumentId, name: ch.name ?? INSTRUMENTS[ch.instrumentId].name, notes: [], dynamics: [], hairpins: [], texts: [], roleBySection: {} }));
  const skillOf = (p: Part) => opts.instruments[parts.indexOf(p)]?.skill ?? 'intermediate';

  plan.spans.forEach((span, si) => {
    const roles = planRoles(ctx, parts, span, si);
    const nextIntensity = plan.spans[si + 1]?.intensity ?? 0;
    const stringRoles = new Map<string, string>();
    const mroles = modern ? modernRoles(ctx, parts, span, si, skillOf, (p) => stringRoles.set(p.id, 'pad')) : null;
    for (const p of parts) {
      const mr = mroles?.get(p.id);
      if (mr) { p.roleBySection![span.id] = mr.label; mr.run(); continue; }
      const r = roles.get(p.id)!;
      p.roleBySection![span.id] = ROLE_LABEL[r.role] ?? r.role;
      const inst = INSTRUMENTS[p.instrumentId];
      // simple style: dynamics still follow the full intensity, but the patterns stay easy to play
      const I = style.simple ? Math.min(span.intensity, 4) : span.intensity;
      switch (r.role) {
        case 'solo': genMelody(ctx, p, span, plan.introMelody, false); if (p.instrumentId === 'piano') genPiano(ctx, p, span, 1, false, []); break;
        case 'melody':
          if (p.instrumentId === 'piano') genPiano(ctx, p, span, I, true, plan.melody);
          else if (p.instrumentId === 'organ') genOrganHymn(ctx, p, span, I);
          else genMelody(ctx, p, span, plan.melody, inst.family === 'voice');
          break;
        case 'counter': genCounter(ctx, p, span, r.detail === 'below' ? 'below' : 'above', skillOf(p), I); break;
        case 'descant': genCounter(ctx, p, span, 'above', skillOf(p), I); break;
        case 'unison': genChoirVoice(ctx, p, span, p.instrumentId === 'alto' ? 'A' : 'S', true); break;
        case 'satb': genChoirVoice(ctx, p, span, ({ soprano: 'S', alto: 'A', tenor: 'T', baritoneBass: 'B' } as const)[p.instrumentId as 'soprano'] ?? 'S', false); break;
        case 'amen': genAmen(ctx, p, span); break;
        case 'harmony': genBackingVocals(ctx, p, span); break;
        case 'accomp': genPiano(ctx, p, span, I, false, []); break;
        case 'hymn': genOrganHymn(ctx, p, span, I); break;
        case 'pad': if (['violin', 'violin2', 'viola', 'cello'].includes(p.instrumentId)) stringRoles.set(p.id, 'pad'); else genPad(ctx, p, span, 4, [48, 79], inst.clefs.length > 1, true); break;
        case 'pad2': genPad(ctx, p, span, 4, [48, 79], inst.clefs.length > 1, true); break;
        case 'brasspad': genPad(ctx, p, span, 1, [inst.comfortable[0] + 3, inst.comfortable[1] - 5], false, true); break;
        case 'brassbass': genBass(ctx, p, span, 2, [inst.comfortable[0], inst.comfortable[0] + 14]); break;
        case 'guitar': genGuitar(ctx, p, span, I); break;
        case 'eguitar': genElectricGuitar(ctx, p, span, style.simple ? Math.min(I, 3) : I); break;
        case 'bass': genBass(ctx, p, span, p.instrumentId === 'cello' || p.instrumentId === 'contrabass' ? Math.min(I, 3) : I, p.instrumentId === 'cello' ? [36, 55] : p.instrumentId === 'contrabass' ? [28, 50] : [28, 52]); break;
        case 'groove': genDrums(ctx, p, span, I, nextIntensity, false, span.kind === 'ending'); break;
        case 'swell': genDrums(ctx, p, span, I, nextIntensity, true, false); break;
        case 'shaker': genPercussion(ctx, p, span, I); break;
        case 'timpani': genDrums(ctx, p, span, Math.max(4, I), nextIntensity, false, span.kind === 'ending'); break;
        case 'hold': {
          const c = plan.chords[plan.chords.length - 1];
          const v = voiceChord(c, null, inst.comfortable, 1, { target: (inst.comfortable[0] + inst.comfortable[1]) / 2 });
          push(p, { start: span.end - ctx.barLen, dur: ctx.barLen, midi: v[0] });
          break;
        }
      }
    }
    genStringsSection(ctx, parts, span, span.intensity, stringRoles);
  });

  // contrabass doubles the cello line an octave lower in orchestral styles if both present and contrabass did not play
  // dynamics, hairpins, texts and fermatas
  parts.forEach((p) => {
    p.notes.sort((a, b) => a.start - b.start || (b.midi ?? 0) - (a.midi ?? 0));
    let lastDyn = -1;
    let wasTacet = true;
    plan.spans.forEach((span, si) => {
      const role = p.roleBySection![span.id];
      const active = role !== 'tacet' && p.notes.some((n) => n.start >= span.start - 1e-6 && n.start < span.end - 1e-6);
      if (!active) { p.roleBySection![span.id] = 'tacet'; wasTacet = true; return; }
      const inst = INSTRUMENTS[p.instrumentId];
      let level = span.intensity; // 1..5 -> p..ff
      if (inst.family === 'voice' && role === 'melody') level = Math.max(3, level);
      const mark = dynFor(level);
      if (DYN.indexOf(mark) !== lastDyn || wasTacet) {
        const firstNote = p.notes.find((n) => n.start >= span.start - 1e-6)!;
        p.dynamics.push({ start: firstNote.start, mark });
        lastDyn = DYN.indexOf(mark);
      }
      if (wasTacet) {
        const label = entranceText(p.instrumentId, role, ctx.style);
        if (label) { const firstNote = p.notes.find((n) => n.start >= span.start - 1e-6)!; p.texts.push({ start: firstNote.start, text: label }); }
      }
      wasTacet = false;
      const next = plan.spans[si + 1];
      if (next && next.intensity !== span.intensity) {
        const s = Math.max(span.start, span.end - ctx.barLen);
        p.hairpins.push({ start: s, end: span.end, type: next.intensity > span.intensity ? 'crescendo' : 'diminuendo' });
      }
    });
    const lastNote = p.notes.filter((n) => n.midi !== null || n.drum).pop();
    if (lastNote && lastNote.start + lastNote.dur >= plan.length - 1e-3 && !lastNote.drum) lastNote.artic = [...(lastNote.artic ?? []), 'fermata'];
    // winds and voices must breathe: break very long continuous passages
    if (INSTRUMENTS[p.instrumentId].breath) insertBreaths(p, ctx.barLen * 4);
  });

  if (style.simple || style.id === 'worship') addMoodCues(parts, plan, style);
  if (modern) modernFinish(ctx, parts, source.tempo);

  const sections: Section[] = plan.spans.map((s, i) => {
    const mFrom = plan.measures.findIndex((m) => m.start >= s.start - 1e-6 || m.start + m.length > s.start + 1e-6);
    let mTo = mFrom;
    plan.measures.forEach((m, k) => { if (m.start < s.end - 1e-6) mTo = k; });
    return { id: s.id, label: s.label, start: s.start, end: s.end, measureFrom: Math.max(0, mFrom), measureTo: mTo, intensity: s.intensity, rehearsal: rehearsalLetter(i), climax: s.isClimax || undefined };
  });

  notes.push(`${style.name} style: ${style.summary}`);
  notes.push(`Harmony: ${style.harmony}`);
  notes.push(...plan.reharmNotes);
  notes.push(`Form: ${plan.spans.map((s) => `${s.label} [${'●'.repeat(s.intensity)}]`).join(' → ')}`);
  const climax = plan.spans.find((s) => s.isClimax);
  if (climax) notes.push(`Climax: ${climax.label} (m. ${plan.measures.find((m) => m.start >= climax.start - 1e-6)?.number}) carries the fullest texture${climax.phrase === (analysis.emotion.climax?.phraseIndex ?? -2) ? ', matching the melodic high point found in the emotional analysis' : ''}.`);
  if (!ctx.hasVocalMelody) notes.push('No singer selected: the melody is passed between instruments verse by verse for variety of color.');

  const score: Score = {
    title: source.title, composer: source.composer, keyFifths: analysis.key.fifths, mode: analysis.key.mode, beats: source.beats, beatType: source.beatType,
    tempo: source.tempo, measures: plan.measures, chords: plan.chords, parts, sections, length: plan.length, importWarnings: [],
  };
  return { score, plan, notes };
}

/** Mood word for an intensity level, as printed on the parts (translated at display time). */
export function moodOf(span: { intensity: number; isClimax?: boolean; kind: string }): string {
  if (span.kind === 'ending') return 'ENDING';
  if (span.kind === 'spontaneous') return 'FREE WORSHIP';
  if (span.isClimax) return 'CLIMAX';
  return ['STILL', 'STILL', 'GENTLE', 'BUILD', 'STRONG', 'CLIMAX'][Math.max(1, Math.min(5, span.intensity))];
}

/** What a player does in a section, in plain words for musicians who don't read theory. */
export function plainAction(instrumentId: string, role: string, intensity: number, kind: string): string {
  const I = intensity;
  if (role === 'tacet') return 'rest';
  const modern = MODERN_PLAIN[role];
  if (modern && kind !== 'ending') return typeof modern === 'string' ? modern : modern(intensity);
  if (kind === 'ending') return instrumentId === 'drums' ? 'last hit with the band, then let it ring' : 'play the last chords slowly, hold the final note';
  switch (instrumentId) {
    case 'drums': return role === 'cymbal swell' ? 'cymbal swell with mallets only' : I <= 3 ? 'simple beat, light hi-hat' : I === 4 ? 'full beat, a fill into the next section' : 'full beat, crash on beat 1';
    case 'bass': return I <= 2 ? 'long root notes' : I === 3 ? 'root and fifth, half notes' : 'steady quarter notes, strong';
    case 'piano': case 'organ': return I <= 1 ? 'soft long chords' : I === 2 ? 'gentle flowing left hand' : I === 3 ? 'chords on every beat' : 'strong chords with both hands';
    case 'acousticGuitar': return I <= 2 ? 'soft fingerpicking' : I === 3 ? 'strum on every beat' : 'full strumming';
    case 'electricGuitar': return I <= 3 ? 'long soft notes, volume swells' : 'long notes, more volume';
    case 'synthPad': case 'strings': return I <= 2 ? 'soft pad, hold the chords' : 'fuller pad, hold the chords';
    case 'leadVocal': return I <= 2 ? 'sing gently, let the words speak' : I === 3 ? 'warm, growing voice' : I === 4 ? 'strong and confident' : 'full voice';
    default: return I <= 2 ? 'play softly' : I === 3 ? 'grow a little' : 'play strong';
  }
}

/** Plain-language actions for the modern worship roles (band leader's guide). */
const MODERN_PLAIN: Record<string, string | ((i: number) => string)> = {
  'worship pad (in key)': 'hold the pad in the song key, softly filling the room',
  'ambient piano motif': 'soft repeating notes high on the piano',
  'anthem piano': 'big chords with both hands',
  'electric piano comping': (i) => (i <= 2 ? 'soft electric piano chords' : 'electric piano chords with a little push'),
  'ambient guitar (swells)': 'long notes with volume swells and delay',
  'ambient guitar (delay motif)': 'repeating high notes with the dotted-8th delay',
  'instrumental hook': 'play the melody hook',
  'lead guitar line': 'high singing line above the singers',
  'driving rhythm guitar': (i) => (i >= 5 ? 'open 8th notes, strong' : 'muted 8th notes'),
  'sub bass': 'long deep notes',
  'pedal bass build': 'stay on the home note, getting stronger',
  'driving bass (8ths)': 'steady 8th notes, strong',
  'heartbeat toms (mallets)': 'soft floor-tom heartbeat with mallets',
  'light groove (cross-stick)': 'cross-stick and light hi-hat',
  'full groove': 'full beat, a fill into the next section',
  'anthem groove (four on the floor)': 'kick on every beat, strong',
  'build groove': 'kick on every beat, growing louder each time',
  'spontaneous groove': 'soft ride, follow the leader',
  'electronic loop': 'start the loop, keep it under the band',
  'atmospheric shimmer': 'hold a high shimmer pad',
  'swell / riser': 'swell up into the next section',
  'spontaneous ad lib': 'sing freely (ad lib.) over the loop',
  'vocal layer (oohs)': 'sing soft "ooh" chords',
  'cinematic string drive': 'short repeated notes, strong',
};

function addMoodCues(parts: Part[], plan: Plan, style: StyleDef) {
  for (const p of parts) {
    let last = '';
    plan.spans.forEach((span) => {
      const role = p.roleBySection?.[span.id] ?? 'tacet';
      if (role === 'tacet') { last = ''; return; }
      const first = p.notes.find((n) => n.start >= span.start - 1e-6 && n.start < span.end - 1e-6);
      if (!first) return;
      const cue = `${moodOf(span)} – ${plainAction(p.instrumentId, role, style.simple ? Math.min(span.intensity, 5) : span.intensity, span.kind)}`;
      if (cue === last) return;
      last = cue;
      // the plain cue replaces the technical entrance label at the same spot
      p.texts = p.texts.filter((x) => !(Math.abs(x.start - first.start) < 1e-6 && x.text !== 'fill'));
      p.texts.push({ start: first.start, text: cue });
    });
    p.texts.sort((a, b) => a.start - b.start);
  }
}

function rehearsalLetter(i: number) {
  return i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26)}`;
}

function entranceText(id: string, role: string, style: StyleDef) {
  const t: Record<string, string> = {
    'acousticGuitar:rhythm guitar': 'fingerpick → strum as marked', 'electricGuitar:ambient/lead guitar': 'clean, vol. swells, dotted-8th delay',
    'drums:cymbal swell': 'mallets, cymbal swell', 'drums:groove': style.swing ? 'swing 8ths' : 'groove', 'synthPad:pad': 'slow attack pad',
    'organ:hymn harmony': 'hymn style, legato', 'piano:accompaniment': 'Ped. with each chord', 'percussion:shaker': 'shaker', 'percussion:timpani hits': 'timpani / low drum',
  };
  return t[`${id}:${role}`] ?? (role === 'countermelody' ? 'countermelody, espressivo' : role === 'solo (intro)' ? 'solo' : role === 'descant' ? 'descant' : role === 'unison melody' ? 'unison' : '');
}

function insertBreaths(p: Part, maxRun: number) {
  const ns = p.notes.filter((n) => n.midi !== null);
  let runStart = ns[0]?.start ?? 0;
  for (let i = 0; i < ns.length - 1; i++) {
    const n = ns[i];
    const gap = ns[i + 1].start - (n.start + n.dur);
    if (gap > 0.24) { runStart = ns[i + 1].start; continue; }
    if (ns[i + 1].start - runStart >= maxRun && n.dur >= 1) {
      n.dur -= 0.5;
      n.artic = [...(n.artic ?? []), 'breath'];
      runStart = ns[i + 1].start;
    }
  }
}

export function genAmen(ctx: Ctx, part: Part, span: Span) {
  const tag = ctx.plan.chords.filter((c) => c.start >= span.start - 1e-6);
  if (tag.length < 2) return;
  const lastTwo = tag.slice(-2);
  const s = 60 + mod12(ctx.tonic - 60 + 60);
  const sop = s < 62 ? s + 12 : s;
  const events: SATBEvent[] = lastTwo.map((c, i) => ({ start: c.start, dur: c.dur, chord: c, s: chordPcs(c).includes(mod12(sop)) ? sop : sop, lyric: i === 0 ? 'A' : 'men.', syll: i === 0 ? 'begin' : 'end', nct: false }));
  const v = harmonizeSATB(events, ctx.tonic);
  const id = part.instrumentId;
  events.forEach((e, i) => {
    const m = id === 'soprano' ? v[i].s : id === 'alto' ? v[i].a : id === 'tenor' ? v[i].t : v[i].b;
    push(part, { start: e.start, dur: e.dur, midi: m, lyric: e.lyric, lyricSyllabic: e.syll as Note['lyricSyllabic'] });
  });
}
