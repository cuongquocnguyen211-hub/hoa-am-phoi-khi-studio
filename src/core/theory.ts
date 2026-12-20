import type { ChordQuality, ChordSymbol, Mode } from './model';

export const PC_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const PC_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function stepAlterOctaveToMidi(step: string, alter: number, octave: number) {
  return (octave + 1) * 12 + STEP_PC[step] + alter;
}

/** major-key tonic pitch class for a key signature */
export function tonicFromFifths(fifths: number, mode: Mode) {
  const majorTonic = mod12(fifths * 7);
  return mode === 'major' ? majorTonic : mod12(majorTonic + 9);
}

export function fifthsForTonic(tonic: number, mode: Mode): number {
  const major = mode === 'major' ? tonic : mod12(tonic + 3);
  for (let f = -7; f <= 7; f++) if (mod12(f * 7) === major && Math.abs(f) <= 6) return f;
  return 0;
}

export function pcName(pc: number, fifths = 0) {
  return (fifths < 0 ? PC_NAMES_FLAT : PC_NAMES_SHARP)[mod12(pc)];
}

export function keyName(tonic: number, mode: Mode, fifths: number) {
  return `${pcName(tonic, fifths)} ${mode}`;
}

/**
 * Spell a midi note as step/alter/octave honoring the key signature so that
 * the notation writer produces correct accidentals (e.g. F# in G major, Bb in F).
 */
export function spellMidi(midi: number, fifths: number): { step: string; alter: number; octave: number } {
  const pc = mod12(midi);
  // diatonic pitch classes of the key (major form)
  const tonic = mod12(fifths * 7);
  const scale = [0, 2, 4, 5, 7, 9, 11].map((x) => mod12(tonic + x));
  const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const options: { step: string; alter: number }[] = [];
  for (const l of letters) {
    for (const a of [-1, 0, 1]) if (mod12(STEP_PC[l] + a) === pc) options.push({ step: l, alter: a });
  }
  // prefer the spelling that is in the key, then natural, then sharp in sharp keys / flat in flat keys
  const inKey = (o: { step: string; alter: number }) => {
    const keyAlter = keyAlterationFor(o.step, fifths);
    return o.alter === keyAlter;
  };
  options.sort((a, b) => score(b) - score(a));
  function score(o: { step: string; alter: number }) {
    let s = 0;
    if (inKey(o)) s += 10;
    if (o.alter === 0) s += 3;
    if (fifths >= 0 && o.alter === 1) s += 2;
    if (fifths < 0 && o.alter === -1) s += 2;
    // raised leading tone/raised 6th in minor keys are sharps relative to key
    if (scale.includes(pc)) s += 1;
    return s;
  }
  const best = options[0];
  // octave from the written letter (B#3 = C4 etc.)
  const octave = Math.floor((midi - best.alter - STEP_PC[best.step]) / 12) - 1;
  return { ...best, octave };
}

export function keyAlterationFor(step: string, fifths: number): number {
  const sharpOrder = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const flatOrder = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  if (fifths > 0 && sharpOrder.slice(0, fifths).includes(step)) return 1;
  if (fifths < 0 && flatOrder.slice(0, -fifths).includes(step)) return -1;
  return 0;
}

export function midiName(midi: number, fifths = 0) {
  const s = spellMidi(midi, fifths);
  return `${s.step}${s.alter === 1 ? '#' : s.alter === -1 ? 'b' : ''}${s.octave}`;
}

export const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  sus4: [0, 5, 7], sus2: [0, 2, 7],
  '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
  add9: [0, 4, 7, 14], min9: [0, 3, 7, 10, 14], '9': [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
  '6': [0, 4, 7, 9], min6: [0, 3, 7, 9], '7sus4': [0, 5, 7, 10],
};

export const QUALITY_SUFFIX: Record<ChordQuality, string> = {
  maj: '', min: 'm', dim: 'dim', aug: '+', sus4: 'sus4', sus2: 'sus2', '7': '7', maj7: 'maj7', min7: 'm7',
  m7b5: 'm7b5', dim7: 'dim7', add9: 'add9', min9: 'm9', '9': '9', maj9: 'maj9', '6': '6', min6: 'm6', '7sus4': '7sus4',
};

export function chordPcs(c: { root: number; quality: ChordQuality }) {
  return CHORD_INTERVALS[c.quality].map((i) => mod12(c.root + i));
}

export function chordName(c: { root: number; quality: ChordQuality; bass?: number }, fifths = 0) {
  const base = pcName(c.root, fifths) + QUALITY_SUFFIX[c.quality];
  return c.bass !== undefined && c.bass !== c.root ? `${base}/${pcName(c.bass, fifths)}` : base;
}

/** Parse a chord symbol string like "G7", "Em", "C/E", "Fmaj7", "Bbsus4" */
export function parseChordName(s: string): { root: number; quality: ChordQuality; bass?: number } | null {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(s.trim());
  if (!m) return null;
  const root = mod12(STEP_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  const q = m[3].replace('min', 'm').replace('Maj', 'maj').replace('M7', 'maj7');
  const table: Record<string, ChordQuality> = {
    '': 'maj', m: 'min', dim: 'dim', o: 'dim', '+': 'aug', aug: 'aug', sus4: 'sus4', sus: 'sus4', sus2: 'sus2',
    '7': '7', maj7: 'maj7', m7: 'min7', m7b5: 'm7b5', 'ø': 'm7b5', dim7: 'dim7', o7: 'dim7', add9: 'add9', add2: 'add9',
    m9: 'min9', '9': '9', maj9: 'maj9', '6': '6', m6: 'min6', '7sus4': '7sus4', '7sus': '7sus4',
  };
  const quality = table[q];
  if (!quality) return null;
  const bass = m[4] ? mod12(STEP_PC[m[4]] + (m[5] === '#' ? 1 : m[5] === 'b' ? -1 : 0)) : undefined;
  return { root, quality, bass };
}

/** MusicXML <kind> values -> our qualities */
export const MUSICXML_KIND: Record<string, ChordQuality> = {
  major: 'maj', minor: 'min', diminished: 'dim', augmented: 'aug', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2',
  dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'min7', 'half-diminished': 'm7b5', 'diminished-seventh': 'dim7',
  'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'min9', 'major-sixth': '6', 'minor-sixth': 'min6',
  'added-ninth': 'add9', power: 'maj',
};
export const KIND_FOR_QUALITY: Record<ChordQuality, string> = {
  maj: 'major', min: 'minor', dim: 'diminished', aug: 'augmented', sus4: 'suspended-fourth', sus2: 'suspended-second',
  '7': 'dominant', maj7: 'major-seventh', min7: 'minor-seventh', m7b5: 'half-diminished', dim7: 'diminished-seventh',
  add9: 'major', min9: 'minor-ninth', '9': 'dominant-ninth', maj9: 'major-ninth', '6': 'major-sixth', min6: 'minor-sixth', '7sus4': 'dominant',
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJOR_DEGREES = [0, 2, 4, 5, 7, 9, 11];
const MINOR_DEGREES = [0, 2, 3, 5, 7, 8, 10];

/** Roman numeral of chord in key (handles secondary dominants and borrowed chords). */
export function romanNumeral(c: ChordSymbol | { root: number; quality: ChordQuality; bass?: number }, tonic: number, mode: Mode): string {
  const rel = mod12(c.root - tonic);
  const degrees = mode === 'major' ? MAJOR_DEGREES : MINOR_DEGREES;
  let idx = degrees.indexOf(rel);
  let prefix = '';
  if (idx < 0) {
    // chromatic root: name as b/# degree
    const flatIdx = degrees.indexOf(mod12(rel + 1));
    if (flatIdx >= 0) { idx = flatIdx; prefix = 'b'; } else { idx = degrees.indexOf(mod12(rel - 1)); prefix = '#'; }
  }
  if (mode === 'minor' && rel === 11) { idx = 6; prefix = ''; } // raised leading tone in minor
  const minorish = ['min', 'min7', 'min9', 'min6', 'dim', 'dim7', 'm7b5'].includes(c.quality);
  let rn = ROMAN[Math.max(0, idx)];
  if (minorish) rn = rn.toLowerCase();
  const suffix: Partial<Record<ChordQuality, string>> = {
    dim: '°', dim7: '°7', m7b5: 'ø7', aug: '+', '7': '7', maj7: 'maj7', min7: '7', '9': '9', maj9: 'maj9', min9: '9',
    sus4: 'sus4', sus2: 'sus2', add9: 'add9', '6': '6', min6: '6', '7sus4': '7sus4',
  };
  let out = prefix + rn + (suffix[c.quality] ?? '');
  // secondary dominant label
  if (['7', 'maj'].includes(c.quality) && prefix === '' && !isDiatonicTriad(c, tonic, mode)) {
    const target = mod12(c.root + 5 - tonic);
    const tIdx = degrees.indexOf(target);
    if (tIdx > 0) out = `V${c.quality === '7' ? '7' : ''}/${ROMAN[tIdx][mode === 'major' && [1, 2, 5].includes(tIdx) ? 'toLowerCase' : 'toString']()}`;
  }
  if (c.bass !== undefined && c.bass !== c.root) {
    const pcs = chordPcs(c);
    const inv = pcs.indexOf(c.bass);
    if (inv === 1) out += pcs.length > 3 ? '65' : '6';
    else if (inv === 2) out += pcs.length > 3 ? '43' : '64';
    else if (inv === 3) out += '42';
  }
  return out;
}

export function diatonicTriads(tonic: number, mode: Mode): { root: number; quality: ChordQuality }[] {
  if (mode === 'major') {
    const q: ChordQuality[] = ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
    return MAJOR_DEGREES.map((d, i) => ({ root: mod12(tonic + d), quality: q[i] }));
  }
  // harmonic-minor dominant & leading-tone chord, natural-minor otherwise
  const q: ChordQuality[] = ['min', 'dim', 'maj', 'min', 'maj', 'maj', 'dim'];
  const degs = [0, 2, 3, 5, 7, 8, 11];
  return degs.map((d, i) => ({ root: mod12(tonic + d), quality: q[i] }));
}

export function isDiatonicTriad(c: { root: number; quality: ChordQuality }, tonic: number, mode: Mode) {
  const scale = scalePcs(tonic, mode);
  return chordPcs({ root: c.root, quality: c.quality }).every((p) => scale.includes(p));
}

export function scalePcs(tonic: number, mode: Mode) {
  const base = mode === 'major' ? MAJOR_DEGREES : [0, 2, 3, 5, 7, 8, 10, 11, 9]; // minor incl. raised 6/7
  return base.map((d) => mod12(tonic + d));
}

/** diatonic step from a midi note within key (dir = +1 / -1) */
export function diatonicStep(midi: number, steps: number, tonic: number, mode: Mode) {
  const scale = mode === 'major' ? MAJOR_DEGREES.map((d) => mod12(tonic + d)) : [0, 2, 3, 5, 7, 8, 10].map((d) => mod12(tonic + d));
  let m = midi;
  let remaining = Math.abs(steps);
  const dir = Math.sign(steps);
  // snap to scale first
  while (!scale.includes(mod12(m))) m += dir || 1;
  while (remaining > 0) {
    m += dir;
    while (!scale.includes(mod12(m))) m += dir;
    remaining--;
  }
  return m;
}

/** nearest midi with pitch class pc to target, optionally constrained to range */
export function nearestPc(pc: number, target: number, lo = 0, hi = 127) {
  let best = -1;
  let bestD = 1e9;
  for (let m = lo; m <= hi; m++) {
    if (mod12(m) !== pc) continue;
    const d = Math.abs(m - target);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (best < 0) {
    best = target - mod12(target) + pc;
    while (best < lo) best += 12;
    while (best > hi) best -= 12;
  }
  return best;
}

export const DUR_NAMES: [number, string, number][] = [
  // [quarterLength, MusicXML type, dots]
  [6, 'whole', 1], [4, 'whole', 0], [3, 'half', 1], [2, 'half', 0], [1.5, 'quarter', 1], [1, 'quarter', 0],
  [0.75, 'eighth', 1], [0.5, 'eighth', 0], [0.375, '16th', 1], [0.25, '16th', 0], [0.125, '32nd', 0],
];
