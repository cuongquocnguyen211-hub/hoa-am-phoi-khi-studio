// Instrument catalogue. Ranges are CONCERT (sounding) MIDI numbers.
// "comfortable" ranges follow standard orchestration references (Belkin,
// Artistic Orchestration; Adler-style practical ranges) and are what the
// arranger targets; "full" ranges are hard limits checked by quality control.
// transpose = written minus sounding in semitones (Bb clarinet = +2, F horn = +7,
// guitar/bass = +12 because they are written an octave higher than they sound).

export type Family = 'keyboard' | 'guitar' | 'bass' | 'drums' | 'percussion' | 'strings' | 'woodwinds' | 'brass' | 'synth' | 'voice';
export type Role = 'melody' | 'counter' | 'pad' | 'harmony' | 'bass' | 'rhythm' | 'groove' | 'color' | 'choir';
export type Clef = 'treble' | 'bass' | 'alto' | 'treble8vb' | 'percussion';

export interface InstrumentDef {
  id: string;
  name: string;
  family: Family;
  full: [number, number];
  comfortable: [number, number];
  transpose: number;          // written - sounding
  clefs: Clef[];              // one per staff
  gmProgram: number;          // General MIDI program (0-based); drums use channel 10
  roles: Role[];              // what it can sensibly do in an arrangement
  breath?: boolean;           // wind/voice: needs rests to breathe
  polyphonic?: boolean;
  description: string;        // sound + role summary for recommendations
  technique: string;          // performance/technique notes for parts
}

export const INSTRUMENTS: Record<string, InstrumentDef> = {
  piano: { id: 'piano', name: 'Piano', family: 'keyboard', full: [21, 108], comfortable: [36, 91], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 0, roles: ['harmony', 'rhythm', 'melody', 'pad', 'bass'], polyphonic: true,
    description: 'Full harmonic and rhythmic foundation; can carry melody, accompaniment and bass at once.', technique: 'Use pedal changes on each chord change; keep left hand below middle C and avoid low close-position thirds.' },
  organ: { id: 'organ', name: 'Organ', family: 'keyboard', full: [36, 96], comfortable: [36, 84], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 19, roles: ['pad', 'harmony', 'choir', 'bass'], polyphonic: true,
    description: 'Sustained, reverent hymn foundation; ideal for congregational singing and swells.', technique: 'Legato, finger-substitution style; repeated common tones may be tied. Registration: 8\' + 4\' flues, add reeds at climax.' },
  acousticGuitar: { id: 'acousticGuitar', name: 'Acoustic Guitar', family: 'guitar', full: [40, 84], comfortable: [40, 76], transpose: 12, clefs: ['treble8vb'], gmProgram: 25, roles: ['rhythm', 'harmony', 'color'], polyphonic: true,
    description: 'Warm strummed or finger-picked rhythm; adds intimacy and forward motion.', technique: 'Fingerpick (p-i-m-a) in soft sections, strum in fuller sections. Chord symbols are printed above the staff.' },
  electricGuitar: { id: 'electricGuitar', name: 'Electric Guitar', family: 'guitar', full: [40, 88], comfortable: [52, 81], transpose: 12, clefs: ['treble8vb'], gmProgram: 27, roles: ['color', 'counter', 'rhythm'], polyphonic: true,
    description: 'Ambient swells, sustained dyads, delayed 8th-note lines and lead fills.', technique: 'Clean tone with dotted-8th delay and reverb; use volume swells on long notes.' },
  bass: { id: 'bass', name: 'Bass Guitar', family: 'bass', full: [28, 67], comfortable: [28, 55], transpose: 12, clefs: ['bass'], gmProgram: 33, roles: ['bass'],
    description: 'Harmonic root and rhythmic anchor locking with the kick drum.', technique: 'Fingerstyle; let whole notes ring, mute cleanly at rests.' },
  drums: { id: 'drums', name: 'Drum Kit', family: 'drums', full: [35, 81], comfortable: [35, 81], transpose: 0, clefs: ['percussion'], gmProgram: 0, roles: ['groove'],
    description: 'Groove, energy and section transitions (fills, crashes, builds).', technique: 'Follow dynamics strictly; play fills only where written; use mallets on cymbal swells.' },
  percussion: { id: 'percussion', name: 'Auxiliary Percussion', family: 'percussion', full: [35, 81], comfortable: [35, 81], transpose: 0, clefs: ['percussion'], gmProgram: 0, roles: ['groove', 'color'],
    description: 'Shaker and tambourine add lift without heaviness.', technique: 'Shaker 8ths/16ths with light accents; tambourine on backbeats in the fullest sections.' },
  violin: { id: 'violin', name: 'Violin', family: 'strings', full: [55, 103], comfortable: [55, 88], transpose: 0, clefs: ['treble'], gmProgram: 40, roles: ['melody', 'counter', 'pad'],
    description: 'Singing lyrical lines and countermelodies; soaring at climaxes.', technique: 'Legato bowing; vibrato on long notes; divisi only where written.' },
  violin2: { id: 'violin2', name: 'Violin II', family: 'strings', full: [55, 96], comfortable: [55, 84], transpose: 0, clefs: ['treble'], gmProgram: 48, roles: ['pad', 'counter', 'harmony'],
    description: 'Inner harmony and supporting lines beneath Violin I.', technique: 'Sustained legato pads; smooth bow changes.' },
  viola: { id: 'viola', name: 'Viola', family: 'strings', full: [48, 91], comfortable: [48, 76], transpose: 0, clefs: ['alto'], gmProgram: 41, roles: ['pad', 'counter', 'harmony'],
    description: 'Warm middle voice filling the harmony.', technique: 'Alto clef; sustained inner voice, occasional tenor countermelody.' },
  cello: { id: 'cello', name: 'Cello', family: 'strings', full: [36, 84], comfortable: [36, 69], transpose: 0, clefs: ['bass'], gmProgram: 42, roles: ['bass', 'counter', 'pad', 'melody'],
    description: 'Rich bass line or expressive tenor countermelody.', technique: 'Bass clef; legato bowing, vibrato on long notes.' },
  contrabass: { id: 'contrabass', name: 'Contrabass', family: 'strings', full: [28, 67], comfortable: [28, 55], transpose: 12, clefs: ['bass'], gmProgram: 43, roles: ['bass'],
    description: 'Deep orchestral foundation an octave below the cellos.', technique: 'Sounds an octave lower than written; arco unless pizz. is marked.' },
  strings: { id: 'strings', name: 'String Ensemble', family: 'strings', full: [36, 96], comfortable: [43, 84], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 48, roles: ['pad', 'counter'], polyphonic: true,
    description: 'Lush sustained pad (keyboard/section reduction).', technique: 'Sustained legato voicings; swell into section changes.' },
  flute: { id: 'flute', name: 'Flute', family: 'woodwinds', full: [60, 96], comfortable: [62, 91], transpose: 0, clefs: ['treble'], gmProgram: 73, roles: ['melody', 'counter', 'color'], breath: true,
    description: 'Light, airy countermelodies and ornamental fills, bright in the upper register.', technique: 'Breathe at phrase ends (rests are provided); low register is soft, avoid covering it.' },
  oboe: { id: 'oboe', name: 'Oboe', family: 'woodwinds', full: [58, 91], comfortable: [60, 84], transpose: 0, clefs: ['treble'], gmProgram: 68, roles: ['melody', 'counter'], breath: true,
    description: 'Plaintive, expressive solo color; excellent for longing or tender passages.', technique: 'Penetrating tone, use sparingly as a soloist; breathe at rests.' },
  clarinet: { id: 'clarinet', name: 'Clarinet in Bb', family: 'woodwinds', full: [50, 94], comfortable: [52, 84], transpose: 2, clefs: ['treble'], gmProgram: 71, roles: ['melody', 'counter', 'pad'], breath: true,
    description: 'Mellow, flexible inner voice or warm countermelody.', technique: 'Transposing (sounds a major 2nd lower than written).' },
  altoSax: { id: 'altoSax', name: 'Alto Saxophone', family: 'woodwinds', full: [49, 81], comfortable: [51, 77], transpose: 9, clefs: ['treble'], gmProgram: 65, roles: ['melody', 'counter', 'color'], breath: true,
    description: 'Soulful lead or fills, idiomatic in gospel and contemporary styles.', technique: 'Transposing in Eb (sounds a major 6th lower than written).' },
  trumpet: { id: 'trumpet', name: 'Trumpet in Bb', family: 'brass', full: [52, 82], comfortable: [55, 77], transpose: 2, clefs: ['treble'], gmProgram: 56, roles: ['melody', 'harmony', 'color'], breath: true,
    description: 'Brilliant, triumphant fanfares and climactic statements.', technique: 'Transposing (sounds a major 2nd lower). Rest between strong entries for endurance.' },
  horn: { id: 'horn', name: 'Horn in F', family: 'brass', full: [34, 77], comfortable: [41, 72], transpose: 7, clefs: ['treble'], gmProgram: 60, roles: ['pad', 'counter', 'melody'], breath: true,
    description: 'Noble, warm sustained harmony and heroic lines; bridges brass and strings.', technique: 'Transposing in F (sounds a perfect 5th lower than written).' },
  trombone: { id: 'trombone', name: 'Trombone', family: 'brass', full: [40, 72], comfortable: [41, 67], transpose: 0, clefs: ['bass'], gmProgram: 57, roles: ['pad', 'bass', 'harmony'], breath: true,
    description: 'Solemn chorale weight and powerful climaxes.', technique: 'Legato tonguing between slide positions; sustained chorale playing.' },
  synthPad: { id: 'synthPad', name: 'Synth Pad', family: 'synth', full: [36, 96], comfortable: [48, 84], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 89, roles: ['pad', 'color'], polyphonic: true,
    description: 'Ambient atmosphere filling space without rhythmic clutter.', technique: 'Slow attack/long release; sustain through chord changes where voicings share tones.' },
  electricPiano: { id: 'electricPiano', name: 'Electric Piano', family: 'keyboard', full: [28, 103], comfortable: [43, 84], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 4, roles: ['harmony', 'pad', 'rhythm', 'color'], polyphonic: true,
    description: 'Warm Rhodes-type electric piano: soft syncopated comping and rich 7th/9th colors, the gospel and soul warmth of modern worship.', technique: 'Light touch, sustain pedal half-down; slight tremolo or chorus; voice 7ths and 9ths in the middle register, never above the vocal.' },
  synthBass: { id: 'synthBass', name: 'Synth Bass', family: 'bass', full: [24, 60], comfortable: [28, 50], transpose: 12, clefs: ['bass'], gmProgram: 38, roles: ['bass'],
    description: 'Deep sub-bass foundation for atmospheric verses, builds and spontaneous sections.', technique: 'Mono, long release; whole-note subs in quiet sections, tight 8th-note pulse in builds; leave space for the kick drum.' },
  leadGuitar: { id: 'leadGuitar', name: 'Lead Guitar', family: 'guitar', full: [40, 88], comfortable: [52, 86], transpose: 12, clefs: ['treble8vb'], gmProgram: 29, roles: ['melody', 'counter', 'color'],
    description: 'Singing melodic hook in the intro and interlude, soaring high lines over the final chorus.', technique: 'Light overdrive, quarter-note delay and long reverb; bend and slide into long notes; stay above the vocal range or play only between sung phrases.' },
  rhythmGuitar: { id: 'rhythmGuitar', name: 'Rhythm Guitar', family: 'guitar', full: [40, 84], comfortable: [40, 72], transpose: 12, clefs: ['treble8vb'], gmProgram: 29, roles: ['rhythm', 'harmony'], polyphonic: true,
    description: 'Driving electric rhythm (8th-note root–fifth dyads) that adds weight and energy to choruses and the bridge build.', technique: 'Crunch tone; palm-mute 8ths when marked, open and ringing at the climax; lock with the kick drum and the bass.' },
  electronicDrums: { id: 'electronicDrums', name: 'Electronic Drums', family: 'drums', full: [35, 81], comfortable: [35, 81], transpose: 0, clefs: ['percussion'], gmProgram: 0, roles: ['groove'],
    description: 'Electronic loop (16th-note hi-hats, sub kick, claps) that gives pulse to quiet sections and modern drive to builds.', technique: 'Play from a pad or sample player locked to the click; keep it quieter than the acoustic kit when both play.' },
  atmosphere: { id: 'atmosphere', name: 'Atmospheric Swells', family: 'synth', full: [24, 108], comfortable: [48, 96], transpose: 0, clefs: ['treble', 'bass'], gmProgram: 94, roles: ['pad', 'color'], polyphonic: true,
    description: 'Shimmer textures and rising swells that open space in the intro, lift into big sections and hold the room in spontaneous worship.', technique: 'Very slow attack, long release, shimmer reverb; ride the volume (swell) into each lift; no rhythmic movement.' },
  leadVocal: { id: 'leadVocal', name: 'Lead Vocal', family: 'voice', full: [48, 79], comfortable: [53, 74], transpose: 0, clefs: ['treble'], gmProgram: 52, roles: ['melody'], breath: true,
    description: 'Carries the melody and text.', technique: 'Phrase with the text; breathe at rests and commas.' },
  backingVocals: { id: 'backingVocals', name: 'Backing Vocals', family: 'voice', full: [48, 79], comfortable: [55, 74], transpose: 0, clefs: ['treble'], gmProgram: 53, roles: ['harmony'], breath: true,
    description: 'Harmony a third/sixth from the melody in fuller sections.', technique: 'Blend under the lead; match vowels and consonant placement.' },
  soprano: { id: 'soprano', name: 'Soprano', family: 'voice', full: [60, 81], comfortable: [60, 79], transpose: 0, clefs: ['treble'], gmProgram: 52, roles: ['choir', 'melody'], breath: true,
    description: 'Choir top voice (usually melody).', technique: 'Breathe at rests; unify vowels with the section.' },
  alto: { id: 'alto', name: 'Alto', family: 'voice', full: [53, 74], comfortable: [55, 72], transpose: 0, clefs: ['treble'], gmProgram: 52, roles: ['choir'], breath: true,
    description: 'Choir inner voice.', technique: 'Breathe at rests; blend beneath sopranos.' },
  tenor: { id: 'tenor', name: 'Tenor', family: 'voice', full: [47, 69], comfortable: [48, 67], transpose: 12, clefs: ['treble8vb'], gmProgram: 52, roles: ['choir'], breath: true,
    description: 'Choir inner voice (written an octave higher in treble-8 clef).', technique: 'Breathe at rests; avoid pushing above G4.' },
  baritoneBass: { id: 'baritoneBass', name: 'Bass (Voice)', family: 'voice', full: [40, 64], comfortable: [41, 62], transpose: 0, clefs: ['bass'], gmProgram: 52, roles: ['choir'], breath: true,
    description: 'Choir foundation voice.', technique: 'Breathe at rests; support low notes, do not force.' },
};

export const INSTRUMENT_LIST = Object.values(INSTRUMENTS);

export function staffCount(id: string) {
  return INSTRUMENTS[id]?.clefs.length ?? 1;
}

/** written pitch (for notation) from concert pitch */
export function toWritten(midi: number, instId: string) {
  return midi + (INSTRUMENTS[instId]?.transpose ?? 0);
}

export function fitRange(midi: number, range: [number, number]) {
  let m = midi;
  while (m < range[0]) m += 12;
  while (m > range[1]) m -= 12;
  if (m < range[0]) m += 12; // very narrow range safety
  return m;
}

export const SKILL_LEVELS = ['beginner', 'intermediate', 'advanced', 'professional'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

/** GM drum key numbers */
export const DRUM_MIDI: Record<string, number> = {
  kick: 36, snare: 38, rim: 37, hihat: 42, openhat: 46, ride: 51, crash: 49, tomHi: 50, tomMid: 47, tomLow: 43, shaker: 70, tambourine: 54, clap: 39,
};
/** display positions for the percussion staff (step, octave) */
export const DRUM_DISPLAY: Record<string, [string, number, string?]> = {
  kick: ['F', 4], snare: ['C', 5], rim: ['C', 5, 'x'], hihat: ['G', 5, 'x'], openhat: ['G', 5, 'circle-x'], ride: ['F', 5, 'x'],
  crash: ['A', 5, 'x'], tomHi: ['E', 5], tomMid: ['D', 5], tomLow: ['A', 4], shaker: ['B', 5, 'x'], tambourine: ['B', 4, 'x'], clap: ['D', 5, 'x'],
};
