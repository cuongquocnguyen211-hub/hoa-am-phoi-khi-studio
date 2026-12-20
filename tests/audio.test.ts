import { describe, it, expect } from 'vitest';
import fixture from './fixtures/audio-transcription.json';
import { transcriptionToScore, makeTimeMap, type Transcription } from '../src/audio/to-score';
import { embedAudioIssues, flaggedAudioMeasures } from '../src/audio/review';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange } from '../src/arrange/arranger';
import { STYLES } from '../src/arrange/styles';

// Server answer for the synthetic test song of server/audio/tests/make_test_audio.py:
// 8 bars of 4/4 at 96 BPM in C major, chords C | Am | F | G | C | F | G7 | C.
const tx = fixture as unknown as Transcription;
const MELODY = [64, 67, 72, 69, 67, 64, 65, 69, 72, 69, 67, 71, 72, 67, 69, 72, 77, 74, 71, 67, 72];
const ROOTS = [0, 9, 5, 7, 0, 5, 7, 0];

describe('audio transcription → score', () => {
  it('maps seconds to beats along the detected beat grid', () => {
    const q = makeTimeMap([1, 1.5, 2.5, 3]);
    expect(q(1)).toBe(0);
    expect(q(2)).toBe(1.5);
    expect(q(3.5)).toBe(4); // extrapolated with the last interval
    expect(q(0.5)).toBe(-1);
  });

  it('places the melody, bass and chords in the right bars', () => {
    const { score, issues } = transcriptionToScore(tx, 'Test song');
    expect(score.beats).toBe(4);
    expect(score.tempo).toBeGreaterThan(92);
    expect(score.tempo).toBeLessThan(100);
    expect(score.keyFifths).toBe(0);
    expect(score.mode).toBe('major');
    const mel = score.parts[0];
    expect(mel.instrumentId).toBe('leadVocal');
    expect(mel.notes.map((n) => n.midi)).toEqual(MELODY);
    expect(mel.notes[0].start).toBe(0);
    // bar 1 is E G C – the C is a half note on beat 3
    expect(mel.notes[2]).toMatchObject({ start: 2, midi: 72 });
    expect(mel.notes[2].dur).toBeGreaterThanOrEqual(1.75);
    expect(score.measures.filter((m) => !m.implicit).length).toBeGreaterThanOrEqual(8);
    ROOTS.forEach((r, bar) => {
      const c = score.chords.find((ch) => ch.start <= bar * 4 + 2 && ch.start + ch.dur > bar * 4 + 2);
      expect(c?.root, `bar ${bar + 1}`).toBe(r);
    });
    expect(score.chords.every((c) => c.source === 'inferred')).toBe(true);
    expect(issues[0]).toEqual({ kind: 'source', detail: 'vocals' });
    expect(flaggedAudioMeasures(issues)).toBe(0);
  });

  it('marks doubtful measures and keeps them through MusicXML', () => {
    const shaky: Transcription = { ...tx, meterConfidence: 0.3, chords: tx.chords.map((c, i) => (i === 2 ? { ...c, conf: 0.2 } : c)), melody: tx.melody.map((n, i) => (i === 5 ? { ...n, conf: 0.2 } : n)) };
    const { score, issues } = transcriptionToScore(shaky, 'Shaky');
    expect(issues.find((i) => i.kind === 'chord-low')?.measure).toBe(3);
    expect(issues.find((i) => i.kind === 'melody-low')?.measure).toBe(2);
    const xml = embedAudioIssues(scoreToMusicXML(score), issues);
    const back = parseMusicXML(xml);
    expect(back.importWarnings[0]).toMatch(/transcribed automatically from a recording/);
    expect(back.importWarnings.some((w) => /chords in measures 3/.test(w))).toBe(true);
    expect(back.importWarnings.some((w) => /melody in measures 2/.test(w))).toBe(true);
    expect(back.importWarnings.some((w) => /3 or 4/.test(w))).toBe(true);
    expect(back.chords.every((c) => c.source === 'inferred')).toBe(true);
    expect(back.chords.some((c) => (c.confidence ?? 1) < 0.45)).toBe(true);
    expect(back.parts[0].notes.filter((n) => n.midi !== null).length).toBe(MELODY.length);
  });

  it('feeds analysis and every arranging style like a notated score', () => {
    const { score, issues } = transcriptionToScore(tx, 'Test song');
    const parsed = parseMusicXML(embedAudioIssues(scoreToMusicXML(score), issues));
    const a = analyzeScore(parsed);
    expect(a.key.name).toBe('C major');
    expect(a.harmonyFindings[0]).toMatch(/detected in the recording/);
    for (const style of Object.keys(STYLES) as (keyof typeof STYLES)[]) {
      const res = arrange(parsed, a, { style, instruments: STYLES[style].defaultInstruments.map((id) => ({ instrumentId: id, skill: 'intermediate' })), passes: 1, intro: true, ending: true });
      expect(res.score.parts.length).toBeGreaterThan(1);
    }
  });

  it('starts with a pickup when the music begins after the downbeat', () => {
    // add one note a beat before the first downbeat
    const step = tx.beats[1] - tx.beats[0];
    const first = tx.melody[0].start;
    const melody = [{ start: first - step, end: first - 0.05, pitch: 60, conf: 0.8 }, ...tx.melody];
    const { score } = transcriptionToScore({ ...tx, melody }, 'Pickup');
    expect(score.measures[0]).toMatchObject({ number: 0, implicit: true, length: 1 });
    expect(score.parts[0].notes[0]).toMatchObject({ start: 0, midi: 60 });
    expect(score.parts[0].notes[1]).toMatchObject({ start: 1, midi: 64 });
  });
});
