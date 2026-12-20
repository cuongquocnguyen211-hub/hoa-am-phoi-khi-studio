import type { ChordSymbol, Measure, Note, Score } from './model';
import { uid } from './model';
import { parseChordName } from './theory';

// Demo material: "Amazing Grace" (tune NEW BRITAIN, American folk melody,
// public domain; words John Newton 1779, public domain). A simplified common
// hymnal form of the melody in G major, 3/4, with common hymnal chords.
// Provided only so the studio can be tried without uploading a file.

export function demoScore(): Score {
  const D4 = 62, E4 = 64, G4 = 67, A4 = 69, B4 = 71, D5 = 74;
  // [midi, quarters, lyric?, syllabic?]
  type Ev = [number, number, string?, Note['lyricSyllabic']?];
  const bars: Ev[][] = [
    [[D4, 1, 'A', 'begin']],
    [[G4, 2, 'ma', 'middle'], [B4, 0.5, 'zing', 'end'], [G4, 0.5]],
    [[B4, 2, 'grace'], [A4, 1, 'how']],
    [[G4, 2, 'sweet'], [E4, 1, 'the']],
    [[D4, 2, 'sound'], [D4, 1, 'that']],
    [[G4, 2, 'saved'], [B4, 0.5, 'a'], [G4, 0.5]],
    [[B4, 2, 'wretch'], [A4, 1, 'like']],
    [[D5, 3, 'me!']],
    [[D5, 2], [B4, 1, 'I']],
    [[D5, 2, 'once'], [B4, 0.5, 'was'], [G4, 0.5]],
    [[B4, 2, 'lost'], [A4, 1, 'but']],
    [[G4, 2, 'now'], [E4, 1, 'am']],
    [[D4, 2, 'found,'], [D4, 1, 'was']],
    [[G4, 2, 'blind'], [B4, 0.5, 'but'], [G4, 0.5]],
    [[B4, 2, 'now'], [A4, 1, 'I']],
    [[G4, 3, 'see.']],
  ];
  const notes: Note[] = [];
  const measures: Measure[] = [];
  let t = 0;
  bars.forEach((bar, i) => {
    const len = bar.reduce((s, e) => s + e[1], 0);
    measures.push({ number: i, start: t, length: i === 0 ? 1 : 3, implicit: i === 0 });
    let p = t;
    for (const [m, d, ly, syl] of bar) {
      notes.push({ start: p, dur: d, midi: m, lyric: ly, lyricSyllabic: ly ? syl ?? 'single' : undefined });
      p += d;
    }
    t += i === 0 ? 1 : 3;
    void len;
  });
  // tie "me" across bars 7-8
  const me = notes.find((n) => n.lyric === 'me!')!;
  const idx = notes.indexOf(me);
  me.dur += notes[idx + 1].dur;
  notes.splice(idx + 1, 1);
  notes[notes.length - 1].artic = ['fermata'];

  const prog: [number, string][] = [
    [0, 'G'], [6, 'G7'], [7, 'C'], [10, 'G'], [16, 'Em'], [18, 'D'], [22, 'D7'],
    [25, 'G'], [30, 'G7'], [31, 'C'], [34, 'G'], [37, 'Em'], [40, 'G/D'], [42, 'D7'], [43, 'G'],
  ];
  const merged = prog.filter((p, i) => i === 0 || p[1] !== prog[i - 1][1]);
  const chords: ChordSymbol[] = merged.map(([s, name], i) => {
    const c = parseChordName(name)!;
    return { start: s, dur: (merged[i + 1]?.[0] ?? t) - s, ...c, source: 'notated' as const };
  });
  return {
    title: 'Amazing Grace (demo)', composer: 'Traditional (NEW BRITAIN); words John Newton',
    keyFifths: 1, mode: 'major', beats: 3, beatType: 4, tempo: 72, measures, chords,
    parts: [{ id: uid(), instrumentId: 'leadVocal', name: 'Melody', notes, dynamics: [{ start: 0, mark: 'mp' }], hairpins: [], texts: [] }],
    sections: [], length: t, importWarnings: [],
  };
}
