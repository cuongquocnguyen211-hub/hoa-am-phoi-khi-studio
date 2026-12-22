import { describe, it, expect, afterAll } from 'vitest';
import { demoScore } from '../src/core/demo';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange } from '../src/arrange/arranger';
import { STYLES, type StyleId } from '../src/arrange/styles';
import { qualityCheck } from '../src/arrange/qc';
import { buildTimeline } from '../src/arrange/instructions';
import { recommendInstruments } from '../src/arrange/recommend';
import { INSTRUMENT_LIST } from '../src/arrange/instruments';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { setLang, t } from '../src/ui/i18n';
import { transcriptionToScore, type Transcription } from '../src/audio/to-score';
import { embedAudioIssues, describeAudioIssues, type AudioIssue } from '../src/audio/review';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { bandGuide } from '../src/arrange/band-guide';
import { flGuideLines } from '../src/export/fl-studio';
import { productionSheet } from '../src/arrange/production';
import { en } from '../src/ui/i18n';
import fixture from './fixtures/audio-transcription.json';

// A string is "translated" if the Vietnamese differs from the English, unless
// it carries no words at all (numbers, note names, chord symbols, Italian terms).
const wordy = (s: string) => /[a-z]{3,}/i.test(s.replace(/\b(Andante|Adagio|Moderato|Allegretto|Allegro|Largo|Larghetto|Vivace|Presto|Krumhansl|Kessler|SATB|Piano|Organ|Trombone|shaker|guitar|bass|solo|Amen|BPM)\b/g, ''));

function collect(): string[] {
  const out: string[] = [];
  const omrXml = `<?xml version="1.0"?><score-partwise version="3.1"><identification><miscellaneous><miscellaneous-field name="omr-review">overfull|3|Voice|5/4</miscellaneous-field></miscellaneous></identification><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${
    Array.from({ length: 12 }, (_, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${
      i === 4 ? '<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>' : ''}${
      ['G', 'A', 'B', 'D'].map((st, k) => `<note><pitch><step>${(i + k) % 3 ? st : 'G'}</step><octave>4</octave></pitch><duration>1</duration></note>`).join('')}</measure>`).join('')}</part></score-partwise>`;
  const tx = fixture as unknown as Transcription;
  const shaky: Transcription = { ...tx, meterConfidence: 0.2, key: { ...tx.key, conf: 0.3 }, chords: tx.chords.map((c) => ({ ...c, conf: 0.2 })), melody: tx.melody.map((n, i) => ({ ...n, conf: i % 3 ? n.conf : 0.2 })) };
  const audioScores = [tx, shaky].map((x) => { const r = transcriptionToScore(x, 'Test'); return parseMusicXML(embedAudioIssues(scoreToMusicXML(r.score), r.issues)); });
  const allKinds: AudioIssue[] = ['vocals', 'instrumental', 'mix'].map((d) => ({ kind: 'source' as const, detail: d }));
  allKinds.push({ kind: 'separation-failed' }, { kind: 'no-melody' }, { kind: 'no-beat' }, { kind: 'meter', detail: '30' }, { kind: 'key', detail: '40' },
    { kind: 'melody-low', measure: 2 }, { kind: 'chord-low', measure: 3 }, { kind: 'tempo', measure: 4 }, { kind: 'quantized', detail: '5' }, { kind: 'short', detail: '2' });
  out.push(...describeAudioIssues(allKinds));
  const lyr = (n: number, t: string) => `<lyric number="${n}"><text>${t}</text></lyric>`;
  const rep = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>${lyr(1, 'a')}${lyr(2, 'b')}</note><barline location="right"><repeat direction="backward"/></barline></measure></part></score-partwise>`;
  out.push(...parseMusicXML(rep).importWarnings);
  for (const src of [demoScore(), parseMusicXML(omrXml), ...audioScores]) {
    out.push(...src.importWarnings);
    src.parts.forEach((p) => out.push(p.name));
    const a = analyzeScore(src);
    out.push(a.key.name, ...a.key.alternatives, ...a.key.evidence, a.meter.description, ...a.melody.text, ...a.uncertainties, ...a.harmonyFindings);
    a.harmony.forEach((h) => h.note && out.push(h.note));
    a.phrases.forEach((p) => p.cadence && out.push(p.cadence.description));
    out.push(a.emotion.overall.summary, a.emotion.composerIntent, a.emotion.method);
    a.emotion.phrases.forEach((p) => out.push(p.interpretation, ...p.observations));
    src.sections.forEach((s) => out.push(s.label));
    const runs: [StyleId, string[], number][] = (Object.keys(STYLES) as StyleId[]).map((style) => [style, STYLES[style].defaultInstruments, 3]);
    const modernAll = [...STYLES.modernWorship.defaultInstruments, 'synthBass', 'rhythmGuitar', 'electronicDrums', 'soprano', 'alto', 'tenor', 'baritoneBass', 'organ', 'violin', 'cello', 'horn'];
    runs.push(['modernWorship', modernAll, 3], ['modernWorship', modernAll, 1], ['modernWorship', ['leadVocal', 'electricPiano', 'synthBass', 'drums'], 2]);
    for (const [style, ids, passes] of runs) {
      const res = arrange(src, a, { style, instruments: ids.map((id) => ({ instrumentId: id, skill: 'intermediate' })), passes, intro: true, ending: true });
      const ps = productionSheet(res.score);
      out.push(en('Tempo {bpm} BPM: quarter note {q} ms · dotted 8th {d8} ms · 8th note {e} ms · reverb pre-delay {pd} ms', { bpm: ps.tempo, q: ps.quarter, d8: ps.dotted8, e: ps.eighth, pd: ps.preDelay }));
      ps.rows.forEach((r) => out.push(r.pan, r.level, r.eq, r.dynamics, r.space));
      out.push(...ps.bus, ...ps.master, ...ps.live);
      out.push(...res.notes);
      res.score.sections.forEach((s) => out.push(s.label));
      res.score.parts.forEach((p) => { out.push(p.name, ...Object.values(p.roleBySection ?? {}), ...p.texts.map((x) => x.text)); });
      qualityCheck(res.score, src).forEach((q) => out.push(q.category, q.message, ...(q.suggestion ? [q.suggestion] : [])));
      buildTimeline(res.score).forEach((r) => r.cells.forEach((c) => out.push(c.role, ...c.events)));
      recommendInstruments(a, style).forEach((r) => out.push(r.role, r.why));
      out.push(...flGuideLines(res.score).filter(Boolean));
      const g = bandGuide(res.score);
      out.push(g.facts, ...g.howTo);
      g.rows.forEach((r) => out.push(r.label, r.bars, r.mood, r.cue, ...r.players.map((p) => p.action)));
    }
  }
  for (const s of Object.values(STYLES)) out.push(s.name, s.summary, s.harmony, s.texture);
  for (const i of INSTRUMENT_LIST) out.push(i.name, i.description, i.technique, i.family);
  return [...new Set(out)];
}

describe('Vietnamese covers generated text', () => {
  afterAll(() => setLang('en'));
  it('translates every generated sentence', () => {
    const all = collect();
    setLang('vi');
    const missing = all.filter((s) => wordy(s) && t(s) === s);
    expect(missing).toEqual([]);
  }, 60000);
  it('fills gaps when notated chords cover only part of the piece', () => {
    setLang('en');
    const xml = `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${
      Array.from({ length: 8 }, (_, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${
        i === 4 ? '<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>' : ''}<note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration></note><note><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration></note></measure>`).join('')}</part></score-partwise>`;
    const a = analyzeScore(parseMusicXML(xml));
    expect(a.chords[0].start).toBe(0);
    expect(a.emotion.phrases[0].observations.some((o) => /Harmony: 0 chord/.test(o))).toBe(false);
    expect(a.harmonyFindings.some((h) => /were harmonized from the notes/.test(h))).toBe(true);
  });
  it('switches back to English', () => {
    setLang('vi');
    expect(t('Perfect authentic cadence (V–I, tonic in the melody): strong closure.')).toMatch(/Kết chính cách/);
    expect(t('G major')).toBe('Sol trưởng');
    setLang('en');
    expect(t('G major')).toBe('G major');
  });
});
