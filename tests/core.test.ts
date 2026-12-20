import { describe, it, expect } from 'vitest';
import { demoScore } from '../src/core/demo';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { analyzeScore } from '../src/analysis/analyze';
import { splitDuration } from '../src/core/musicxml-write';
import { spellMidi } from '../src/core/theory';

describe('notation core', () => {
  it('splits durations into notatable values', () => {
    expect(splitDuration(0, 3)).toEqual([3]);
    expect(splitDuration(0.5, 1)).toEqual([0.5, 0.5]);
    expect(splitDuration(0, 5)).toEqual([4, 1]);
  });
  it('spells pitches in key', () => {
    expect(spellMidi(66, 1)).toMatchObject({ step: 'F', alter: 1, octave: 4 });
    expect(spellMidi(70, -1)).toMatchObject({ step: 'B', alter: -1, octave: 4 });
  });
  it('round-trips the demo through MusicXML', () => {
    const s = demoScore();
    const xml = scoreToMusicXML(s);
    const back = parseMusicXML(xml);
    expect(back.measures.length).toBe(s.measures.length);
    expect(back.measures[0].implicit).toBe(true);
    expect(back.keyFifths).toBe(1);
    expect(back.tempo).toBe(72);
    const a = s.parts[0].notes.map((n) => [n.start, n.dur, n.midi]);
    const b = back.parts[0].notes.map((n) => [n.start, n.dur, n.midi]);
    expect(b).toEqual(a);
    expect(back.chords.map((c) => c.root)).toEqual(s.chords.map((c) => c.root));
    expect(back.parts[0].notes.filter((n) => n.lyric).length).toBe(s.parts[0].notes.filter((n) => n.lyric).length);
  });
});

describe('analysis', () => {
  it('analyses the demo', () => {
    const s = demoScore();
    const a = analyzeScore(s);
    expect(a.key.name).toBe('G major');
    expect(a.phrases.length).toBeGreaterThanOrEqual(3);
    console.log(a.form, a.phrases.map((p) => `${p.measureFrom}-${p.measureTo} ${p.cadence?.type}`), a.emotion.phrases.map((p) => `${p.intensity} ${p.emotions.map((e) => e.emotion).join('/')}`));
  });
  it('infers chords for a melody without symbols', () => {
    const s = demoScore();
    const orig = s.chords.map((c) => c.root);
    s.chords = [];
    const a = analyzeScore(s);
    console.log(a.harmony.map((h) => `${h.measure}.${h.beat} ${h.symbol} ${h.roman} ${h.confidence?.toFixed(2)}`).join(' | '));
    expect(a.chords.length).toBeGreaterThan(5);
    expect(a.chords[a.chords.length - 1].root).toBe(7);
    void orig;
  });
});
