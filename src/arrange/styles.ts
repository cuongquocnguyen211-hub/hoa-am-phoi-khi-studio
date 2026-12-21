// Style definitions: each style has its own instrumentation, harmonic language,
// texture and dramatic arc, so the versions are musically distinct.

export type StyleId = 'modernWorship' | 'simpleBand' | 'faithful' | 'acoustic' | 'band' | 'cinematic' | 'gospel' | 'classical' | 'worship';

export interface StyleDef {
  id: StyleId;
  name: string;
  summary: string;
  harmony: string;          // harmonic language description
  texture: string;
  defaultInstruments: string[];
  /** intensity arcs per pass for 1, 2, 3 passes (each value applies to the whole pass; phrase shaping added on top) */
  arcs: Record<number, number[][]>;
  /** minimum section intensity at which an instrument plays (absent = always eligible) */
  entry: Record<string, number>;
  pianoFeel: 'block' | 'arpeggio' | 'pulse' | 'gospel' | 'alberti';
  drumFeel: 'none' | 'light' | 'pop' | 'gospel' | 'cinematic';
  reharm: 'none' | 'color' | 'gospel' | 'classical' | 'cinematic' | 'modern';
  swing: boolean;
  endingTag: string[];      // roman progression for the ending (relative chords)
  /** easy parts for volunteer church musicians: patterns stay simple at every intensity, plain-language cues on every part */
  simple?: boolean;
  /** 'modern': song form with interlude, bridge build, final chorus and spontaneous section (src/arrange/modern-worship.ts) */
  form?: 'modern';
}

export const STYLES: Record<StyleId, StyleDef> = {
  modernWorship: {
    id: 'modernWorship', name: 'Modern Worship',
    summary: 'International contemporary worship sound: atmospheric pads and ambient guitars, gospel-colored keys and choir, an anthem chorus the whole church can sing, a bridge that builds, spontaneous worship over a loop and a quiet pad ending.',
    harmony: 'Add9, sus and maj7 colors, m7 on the minor chords, Vsus4–V at cadences, a gospel lift (I7) into IV and a tonic pedal under the first bridge build; every change is checked against the sung melody.',
    texture: 'Layered dynamics: pad and ambient keys alone, the band joins in the chorus, groove in verse 2, a breakdown so the church sings, the bridge builds step by step to the anthem final chorus, then spontaneous worship and a pad ending.',
    defaultInstruments: ['leadVocal', 'backingVocals', 'piano', 'electricPiano', 'synthPad', 'atmosphere', 'acousticGuitar', 'electricGuitar', 'leadGuitar', 'bass', 'drums', 'percussion', 'strings'],
    arcs: { 1: [[2, 4]], 2: [[1, 3], [2, 4]], 3: [[1, 3], [3, 4], [2, 4]] }, entry: { drums: 2, bass: 2, acousticGuitar: 2, rhythmGuitar: 4, strings: 3, percussion: 3, electronicDrums: 2 },
    pianoFeel: 'pulse', drumFeel: 'pop', reharm: 'modern', swing: false, endingTag: ['IV', 'I'], form: 'modern',
  },
  simpleBand: {
    id: 'simpleBand', name: 'Simple Worship Band', summary: 'Easy, clear parts for a church band (vocal, keys, acoustic & electric guitar, bass, drums, pad). Every part says in plain words where to play softly, build, and play strong.',
    harmony: 'The original chords exactly (no reharmonization), so the band and the congregation stay together.', texture: 'Soft start with keys and pad, guitars and bass join, drums carry the build, everyone plays strong at the climax, quiet ending.',
    defaultInstruments: ['leadVocal', 'piano', 'acousticGuitar', 'electricGuitar', 'bass', 'drums', 'synthPad'],
    arcs: { 1: [[2, 4]], 2: [[1, 3], [4, 5]], 3: [[1, 2], [3, 4], [2, 5]] }, entry: { drums: 3, bass: 2, electricGuitar: 3, acousticGuitar: 2 },
    pianoFeel: 'block', drumFeel: 'pop', reharm: 'none', swing: false, endingTag: ['IV', 'I'], simple: true,
  },
  faithful: {
    id: 'faithful', name: 'Original / Faithful', summary: 'Respects the original melody and harmony exactly; supportive accompaniment without reharmonization.',
    harmony: 'Original or inferred chords only; no substitutions.', texture: 'Clear melody with simple accompaniment that follows the emotional curve of the song.',
    defaultInstruments: ['piano', 'leadVocal'], arcs: { 1: [[2, 3]], 2: [[2], [3]], 3: [[2], [3], [3]] }, entry: { drums: 4, bass: 3, strings: 3 },
    pianoFeel: 'arpeggio', drumFeel: 'light', reharm: 'none', swing: false, endingTag: [],
  },
  acoustic: {
    id: 'acoustic', name: 'Acoustic', summary: 'Intimate unplugged sound: finger-picked guitar, piano, light percussion and a solo string or woodwind voice.',
    harmony: 'Add9 and sus colors on stable chords; V sus4–V at cadences.', texture: 'Transparent, conversational; fingerpicking grows into strumming.',
    defaultInstruments: ['acousticGuitar', 'piano', 'cello', 'percussion', 'leadVocal'], arcs: { 1: [[1, 3]], 2: [[1, 2], [3]], 3: [[1], [2, 3], [3, 2]] },
    entry: { percussion: 3, bass: 3, cello: 2, violin: 2, flute: 2 }, pianoFeel: 'arpeggio', drumFeel: 'light', reharm: 'color', swing: false, endingTag: ['IV', 'I'],
  },
  band: {
    id: 'band', name: 'Contemporary Band', summary: 'Rhythm section driven: drums, bass, electric & acoustic guitar, keys and synth pad.',
    harmony: 'Pop/rock diatonic harmony with sus and add9 colors.', texture: 'Groove-based with clear build, breakdown and full final chorus.',
    defaultInstruments: ['drums', 'bass', 'electricGuitar', 'acousticGuitar', 'piano', 'synthPad', 'leadVocal'], arcs: { 1: [[2, 4]], 2: [[2, 3], [4, 5]], 3: [[2], [3, 4], [5, 4]] },
    entry: { drums: 3, bass: 2, electricGuitar: 3, synthPad: 1 }, pianoFeel: 'pulse', drumFeel: 'pop', reharm: 'color', swing: false, endingTag: ['IV', 'V', 'I'],
  },
  cinematic: {
    id: 'cinematic', name: 'Cinematic Orchestra', summary: 'Full orchestra: string ostinati, noble horns, soaring violins, brass and timpani-like percussion at the climax.',
    harmony: 'Modal interchange (iv, bVI, bVII), pedal points and suspensions for breadth.', texture: 'Starts with a single color, adds layers, reaches an orchestral tutti, ends quietly.',
    defaultInstruments: ['violin', 'violin2', 'viola', 'cello', 'contrabass', 'flute', 'clarinet', 'horn', 'trumpet', 'trombone', 'piano', 'percussion'],
    arcs: { 1: [[1, 4]], 2: [[1, 3], [4, 5]], 3: [[1, 2], [3], [5, 4]] }, entry: { trumpet: 5, trombone: 4, horn: 3, percussion: 4, contrabass: 2, violin2: 2, clarinet: 2 },
    pianoFeel: 'arpeggio', drumFeel: 'cinematic', reharm: 'cinematic', swing: false, endingTag: ['bVI', 'bVII', 'I'],
  },
  gospel: {
    id: 'gospel', name: 'Gospel', summary: 'Piano/organ-led with extended chords, walk-ups, choir harmonies and a shout-style climax.',
    harmony: '7ths, 9ths, secondary dominants, passing chords and plagal "amen" endings.', texture: 'Call-and-response between choir and band; rhythmic piano with bass walk-ups.',
    defaultInstruments: ['piano', 'organ', 'bass', 'drums', 'soprano', 'alto', 'tenor', 'leadVocal'], arcs: { 1: [[2, 4]], 2: [[2, 3], [4, 5]], 3: [[2], [3, 4], [5, 5]] },
    entry: { drums: 3, bass: 2, organ: 1 }, pianoFeel: 'gospel', drumFeel: 'gospel', reharm: 'gospel', swing: true, endingTag: ['IV', 'iv', 'I'],
  },
  classical: {
    id: 'classical', name: 'Classical', summary: 'Chamber/orchestral classical texture with strict voice leading, Alberti/arpeggiated accompaniment and woodwind dialogue.',
    harmony: 'Functional common-practice harmony: V7, cadential 6/4, pre-dominant ii6; no pop colors.', texture: 'Balanced, contrapuntal, independent inner voices.',
    defaultInstruments: ['piano', 'violin', 'viola', 'cello', 'flute', 'clarinet'], arcs: { 1: [[2, 3]], 2: [[2], [3, 4]], 3: [[2], [3], [4, 3]] },
    entry: { clarinet: 2, flute: 2 }, pianoFeel: 'alberti', drumFeel: 'none', reharm: 'classical', swing: false, endingTag: ['V7', 'I'],
  },
  worship: {
    id: 'worship', name: 'Contemporary Worship', summary: 'Church band + choir for congregational singing: clear melody, pad-led intro, build, breakdown verse, full final verse.',
    harmony: 'Add2/sus colors, IV-I pedal movement, melody-safe for congregations (no clashing reharmonization).', texture: 'Supports the congregation: pads and piano first, band builds, strategic breakdown before the final lift.',
    defaultInstruments: ['piano', 'acousticGuitar', 'electricGuitar', 'bass', 'drums', 'synthPad', 'leadVocal', 'soprano', 'alto', 'tenor', 'baritoneBass'],
    arcs: { 1: [[2, 4]], 2: [[2, 3], [4, 5]], 3: [[2], [3, 4], [2, 5]] }, entry: { drums: 3, bass: 3, electricGuitar: 3, acousticGuitar: 2 },
    pianoFeel: 'pulse', drumFeel: 'pop', reharm: 'color', swing: false, endingTag: ['IV', 'I'],
  },
};

export const STYLE_LIST = Object.values(STYLES);
