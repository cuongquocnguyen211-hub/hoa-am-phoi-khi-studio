// Central data model. All note data is stored in CONCERT pitch, with time in
// quarter-note units measured from the start of the piece (pickup included).
// MusicXML is the interchange/editing format; this model is what every module
// (analysis, arranger, notation writer, MIDI, playback) shares, so an edit made
// in a part view and in the conductor score both change the same notes.

export type Mode = 'major' | 'minor';

export interface Note {
  start: number;            // quarter notes from piece start
  dur: number;              // quarter notes
  midi: number | null;      // null = rest (rests are optional; gaps are rests)
  staff?: number;           // 1-based staff for multi-staff instruments (piano, organ)
  voice?: number;
  lyric?: string;
  lyricSyllabic?: 'single' | 'begin' | 'middle' | 'end';
  lyricExtend?: boolean;    // line 1 syllable is held over the following note(s) (melisma line)
  /** lyric lines 2, 3, … under the same note (more verses, or the same verse in another language) */
  moreLyrics?: (LyricSyl | null)[];
  artic?: Articulation[];
  velocity?: number;        // 1..127
  drum?: DrumSound;         // set for unpitched percussion
  doubleDot?: boolean;      // printed with two dots in the original (else 3½ beats are written with a tie)
  tieNext?: boolean;        // user tie request (writer also ties across barlines)
}

export interface LyricSyl { text: string; syllabic: 'single' | 'begin' | 'middle' | 'end'; extend?: boolean }
/** What a lyric line is: which verse (stanza) of the song and which language. Index = line number − 1. */
export interface LyricLineInfo { verse: number; lang: 'vi' | 'en' | 'other' }

export type Articulation = 'staccato' | 'accent' | 'tenuto' | 'marcato' | 'fermata' | 'breath';
export type DrumSound = 'kick' | 'snare' | 'rim' | 'hihat' | 'openhat' | 'ride' | 'crash' | 'tomHi' | 'tomMid' | 'tomLow' | 'shaker' | 'tambourine' | 'clap';

export interface Dynamic { start: number; mark: 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff'; staff?: number }
export interface Hairpin { start: number; end: number; type: 'crescendo' | 'diminuendo' }
export interface TextMark { start: number; text: string }

export interface Part {
  id: string;
  instrumentId: string;     // key into INSTRUMENTS
  name: string;
  notes: Note[];
  dynamics: Dynamic[];
  hairpins: Hairpin[];
  texts: TextMark[];        // technique / expression text ("arco", "fill", "solo")
  clefs?: ('treble' | 'bass' | 'alto' | 'treble8vb' | 'percussion')[]; // staves as printed in an imported score
  roleBySection?: Record<string, string>; // section id -> role label (timeline)
}

export interface ChordSymbol {
  start: number;
  dur: number;
  root: number;             // pitch class 0..11
  quality: ChordQuality;
  bass?: number;            // pitch class for slash chords
  source: 'notated' | 'inferred' | 'arranger';
  confidence?: number;      // 0..1 for inferred chords
}

export type ChordQuality =
  | 'maj' | 'min' | 'dim' | 'aug' | 'sus4' | 'sus2'
  | '7' | 'maj7' | 'min7' | 'm7b5' | 'dim7' | 'add9' | 'min9' | '9' | 'maj9' | '6' | 'min6' | '7sus4';

export interface Measure { number: number; start: number; length: number; implicit?: boolean;
  /** meter and key of this bar, present only when the score changes them */
  time?: [number, number]; fifths?: number;
  /** why this bar must be compared with the original (OMR findings), until a person confirms it */
  check?: string[] }

export interface Section {
  id: string;
  label: string;            // "Intro", "Verse 1", "A", "A'", "B"...
  start: number;
  end: number;
  measureFrom: number;      // index into measures
  measureTo: number;        // inclusive index
  intensity?: number;       // 1..5 arrangement intensity plan
  rehearsal?: string;       // rehearsal letter
  climax?: boolean;         // the arrangement's high point
}

export interface Score {
  title: string;
  composer?: string;
  keyFifths: number;
  mode: Mode;
  beats: number;            // time signature numerator
  beatType: number;         // time signature denominator
  tempo: number;            // quarter-note BPM
  measures: Measure[];
  chords: ChordSymbol[];
  parts: Part[];
  sections: Section[];
  /** quarter length of the whole piece */
  length: number;
  /** meaning of each lyric line (absent: guessed from the text, see core/lyrics.ts) */
  lyricLines?: LyricLineInfo[];
  /** notes / issues produced while importing (never silently dropped) */
  importWarnings: string[];
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function measureAt(score: Score, t: number): number {
  const ms = score.measures;
  for (let i = ms.length - 1; i >= 0; i--) if (t >= ms[i].start - 1e-6) return i;
  return 0;
}

export function cloneScore(s: Score): Score {
  return JSON.parse(JSON.stringify(s));
}

/** quarter-length of one measure of the meter */
export function barLength(beats: number, beatType: number) {
  return (beats * 4) / beatType;
}
