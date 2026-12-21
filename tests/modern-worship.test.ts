import { describe, it, expect } from 'vitest';
import { demoScore } from '../src/core/demo';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange, type ArrangeOptions } from '../src/arrange/arranger';
import { STYLES } from '../src/arrange/styles';
import { qualityCheck } from '../src/arrange/qc';
import { INSTRUMENTS } from '../src/arrange/instruments';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { productionSheet } from '../src/arrange/production';
import { delayTimes } from '../src/arrange/modern-worship';
import { bandGuide } from '../src/arrange/band-guide';
import { chordPcs, mod12 } from '../src/core/theory';
import type { Score } from '../src/core/model';

const FULL = [...STYLES.modernWorship.defaultInstruments, 'synthBass', 'rhythmGuitar', 'electronicDrums', 'soprano', 'alto', 'tenor', 'baritoneBass'];
const opts = (ids: string[], extra: Partial<ArrangeOptions> = {}): ArrangeOptions => ({ style: 'modernWorship', instruments: ids.map((id) => ({ instrumentId: id, skill: 'intermediate' })), passes: 3, intro: true, ending: true, ...extra });
const notesIn = (s: Score, partIdx: number, sec: Score['sections'][number]) => s.parts[partIdx].notes.filter((n) => n.start >= sec.start - 1e-6 && n.start < sec.end - 1e-6);

/** A 6/8 song in D minor with lyrics, 8 bars, two 4-bar phrases. */
function minorCompound(): Score {
  const bars = [['D5', 'F5', 'A5'], ['G5', 'F5', 'E5'], ['F5', 'E5', 'D5'], ['C#5', 'E5', 'A4'], ['D5', 'F5', 'A5'], ['Bb5', 'A5', 'G5'], ['F5', 'E5', 'C#5'], ['D5', 'D5', 'D5']];
  const words = 'Lord we come be fore your throne lift our hearts to you a lone grace and mer cy flow like ri vers'.split(' ');
  let w = 0;
  const note = (p: string, i: number) => {
    const [step, alt, oct] = [p[0], p.includes('#') ? 1 : p.includes('b') && p.length === 3 ? -1 : 0, p[p.length - 1]];
    return `<note><pitch><step>${step}</step>${alt ? `<alter>${alt}</alter>` : ''}<octave>${oct}</octave></pitch><duration>${i === 2 ? 2 : 2}</duration><type>quarter</type><lyric number="1"><text>${words[w++ % words.length]}</text></lyric></note>`;
  };
  const xml = `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${
    bars.map((b, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>2</divisions><key><fifths>-1</fifths><mode>minor</mode></key><time><beats>6</beats><beat-type>8</beat-type></time></attributes>' : ''}${b.map(note).join('')}</measure>`).join('')}</part></score-partwise>`;
  return parseMusicXML(xml);
}

describe('modern worship style', () => {
  const src = demoScore();
  const a = analyzeScore(src);
  const res = arrange(src, a, opts(FULL));
  const s = res.score;
  const labels = s.sections.map((x) => x.label);

  it('builds the modern song form', () => {
    expect(labels[0]).toBe('Intro');
    expect(labels.some((l) => l.startsWith('Verse 1'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Pre-Chorus 1'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Chorus 2'))).toBe(true);
    expect(labels).toContain('Interlude');
    expect(labels.filter((l) => l.startsWith('Bridge · build')).length).toBeGreaterThanOrEqual(3);
    expect(labels.some((l) => l.startsWith('Final Chorus'))).toBe(true);
    expect(labels.filter((l) => l.startsWith('Spontaneous')).length).toBe(2);
    expect(labels[labels.length - 1]).toBe('Ending');
    // order: interlude before the last verse, bridge after it, final chorus after the bridge
    const idx = (p: string) => labels.findIndex((l) => l.startsWith(p));
    expect(idx('Interlude')).toBeLessThan(idx('Verse 3'));
    expect(idx('Bridge')).toBeGreaterThan(idx('Chorus 3'));
    expect(idx('Final Chorus')).toBeGreaterThan(idx('Bridge'));
    expect(idx('Spontaneous')).toBeGreaterThan(idx('Final Chorus'));
    // the climax is the final chorus, the bridge builds 2 → 5
    expect(s.sections.find((x) => x.climax)!.label.startsWith('Final Chorus')).toBe(true);
    const builds = s.sections.filter((x) => x.label.startsWith('Bridge')).map((x) => x.intensity!);
    expect(builds[0]).toBe(2);
    expect(builds[builds.length - 1]).toBe(5);
    for (let i = 1; i < builds.length; i++) expect(builds[i]).toBeGreaterThan(builds[i - 1]);
    // sections are contiguous and measures are numbered in order
    for (let i = 1; i < s.sections.length; i++) expect(s.sections[i].start).toBeCloseTo(s.sections[i - 1].end, 6);
    s.measures.forEach((m, i) => i && expect(m.number).toBe(s.measures[i - 1].number + 1));
  });

  it('passes quality control with no errors or warnings', () => {
    const q = qualityCheck(s).filter((x) => x.severity !== 'info');
    expect(q).toEqual([]);
  });

  it('keeps quiet sections minimal (at most four accompanying instruments)', () => {
    for (const sec of s.sections.filter((x) => (x.intensity ?? 5) <= 2)) {
      const active = s.parts.filter((p, i) => INSTRUMENTS[p.instrumentId].family !== 'voice' && notesIn(s, i, sec).length);
      expect(active.length, sec.label).toBeLessThanOrEqual(4);
    }
  });

  it('the lead vocal sings the bridge and final chorus with lyrics, ad lib in the spontaneous section', () => {
    const li = s.parts.findIndex((p) => p.instrumentId === 'leadVocal');
    for (const sec of s.sections.filter((x) => x.label.startsWith('Bridge') || x.label.startsWith('Final Chorus'))) {
      const ns = notesIn(s, li, sec);
      expect(ns.length, sec.label).toBeGreaterThan(0);
      expect(ns.some((n) => n.lyric), sec.label).toBe(true);
    }
    const sp = s.sections.find((x) => x.label === 'Spontaneous 1')!;
    expect(s.parts[li].roleBySection![sp.id]).toBe('spontaneous ad lib');
  });

  it('puts the first bridge builds on a tonic pedal and colors the harmony melody-safely', () => {
    const b1 = s.sections.find((x) => x.label === 'Bridge · build 1')!;
    const cs = s.chords.filter((c) => c.start >= b1.start - 1e-6 && c.start < b1.end - 1e-6);
    expect(cs.every((c) => mod12((c.bass ?? c.root) - a.key.tonic) === 0)).toBe(true);
    expect(s.chords.some((c) => c.quality === 'add9')).toBe(true);
    // every melody note of the lead vocal is a chord tone, a 9th, or a passing tone it already was in the source chord
    const lead = s.parts.find((p) => p.instrumentId === 'leadVocal')!;
    for (const c of s.chords.filter((x) => x.source === 'arranger' && x.quality === 'add9')) {
      const mel = lead.notes.filter((n) => n.midi !== null && n.start < c.start + c.dur - 1e-6 && n.start + n.dur > c.start + 1e-6);
      for (const n of mel) expect([...chordPcs(c), mod12(c.root + 2)]).toContain(mod12(n.midi as number));
    }
  });

  it('writes idiomatic parts: in-key pad, delay times from the tempo, anthem groove', () => {
    const d = delayTimes(src.tempo);
    const eg = s.parts.find((p) => p.instrumentId === 'electricGuitar')!;
    expect(eg.texts.some((x) => x.text === `dotted-8th delay ${d.dotted8} ms, feedback 30%`)).toBe(true);
    const drums = s.parts.find((p) => p.instrumentId === 'drums')!;
    expect(Object.values(drums.roleBySection!)).toContain('anthem groove (four on the floor)');
    expect(drums.texts.some((x) => x.text === 'snare roll build')).toBe(true);
    const pad = s.parts.find((p) => p.instrumentId === 'synthPad')!;
    const tonicLow = 48 + mod12(a.key.tonic - 48);
    expect(pad.notes.filter((n) => n.midi === tonicLow).length).toBeGreaterThan(5);
    // the band guide speaks plain words for every new role
    const g = bandGuide(s);
    expect(g.rows.some((r) => r.mood === 'FREE WORSHIP')).toBe(true);
    for (const r of g.rows) for (const p of r.players) expect(p.action.length).toBeGreaterThan(3);
  });

  it('exports valid MusicXML with every part', () => {
    const back = parseMusicXML(scoreToMusicXML(s));
    expect(back.parts.length).toBe(s.parts.length);
    expect(back.measures.length).toBe(s.measures.length);
  });

  it('options remove the bridge/final chorus and the spontaneous section', () => {
    const r = arrange(src, a, opts(FULL, { bridge: false, spontaneous: false }));
    const l = r.score.sections.map((x) => x.label);
    expect(l.some((x) => x.startsWith('Bridge') || x.startsWith('Final Chorus') || x.startsWith('Spontaneous'))).toBe(false);
    expect(l).toContain('Interlude');
    expect(qualityCheck(r.score).filter((x) => x.severity === 'error')).toEqual([]);
  });

  it('handles a minor key in 6/8 and one pass', () => {
    const m = minorCompound();
    const am = analyzeScore(m);
    expect(am.key.mode).toBe('minor');
    for (const passes of [1, 2]) {
      const r = arrange(m, am, opts(FULL, { passes }));
      expect(r.score.sections.some((x) => x.label.startsWith('Final Chorus'))).toBe(true);
      expect(qualityCheck(r.score).filter((x) => x.severity === 'error')).toEqual([]);
      for (const p of r.score.parts) {
        const inst = INSTRUMENTS[p.instrumentId];
        for (const n of p.notes) if (n.midi !== null) {
          expect(n.midi, `${p.name} at ${n.start}`).toBeGreaterThanOrEqual(inst.full[0]);
          expect(n.midi, `${p.name} at ${n.start}`).toBeLessThanOrEqual(inst.full[1]);
        }
      }
    }
  });

  it('production sheet covers every part with tempo-based delays', () => {
    const ps = productionSheet(s);
    expect(ps.rows.length).toBe(s.parts.length);
    expect(ps.dotted8).toBe(Math.round((60000 / src.tempo) * 0.75));
    expect(ps.rows.find((r) => r.instrumentId === 'electricGuitar')!.space).toContain(`${ps.dotted8} ms`);
    expect(ps.master.join(' ')).toContain('LUFS');
  });
});
