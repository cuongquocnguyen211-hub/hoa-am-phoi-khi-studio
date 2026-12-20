import { describe, it, expect } from 'vitest';
import { demoScore } from '../src/core/demo';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange } from '../src/arrange/arranger';
import { STYLES, type StyleId } from '../src/arrange/styles';
import { qualityCheck } from '../src/arrange/qc';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { buildTimeline, chordChart, chordPro, performanceInstructions } from '../src/arrange/instructions';
import { INSTRUMENTS } from '../src/arrange/instruments';

const styles = Object.keys(STYLES) as StyleId[];
describe('arranger', () => {
  for (const style of styles) {
    it(`arranges the demo in ${style}`, () => {
      const src = demoScore();
      const a = analyzeScore(src);
      const res = arrange(src, a, { style, instruments: STYLES[style].defaultInstruments.map((id) => ({ instrumentId: id, skill: 'intermediate' })), passes: 3, intro: true, ending: true });
      const s = res.score;
      expect(s.parts.length).toBe(STYLES[style].defaultInstruments.length);
      // every part has notes
      for (const p of s.parts) expect(p.notes.length, p.name).toBeGreaterThan(0);
      // parts are not copies of the melody
      const melodySig = res.plan.melody.map((n) => n.midi).join(',');
      const nonMelodic = s.parts.filter((p) => !['leadVocal', 'soprano'].includes(p.instrumentId));
      for (const p of nonMelodic) expect(p.notes.map((n) => n.midi).join(',')).not.toBe(melodySig);
      // ranges
      for (const p of s.parts) {
        const inst = INSTRUMENTS[p.instrumentId];
        for (const n of p.notes) if (n.midi !== null) {
          expect(n.midi, `${p.name} ${n.midi}`).toBeGreaterThanOrEqual(inst.full[0]);
          expect(n.midi, `${p.name} ${n.midi}`).toBeLessThanOrEqual(inst.full[1]);
        }
      }
      const xml = scoreToMusicXML(s);
      const back = parseMusicXML(xml);
      expect(back.measures.length).toBe(s.measures.length);
      // measure durations consistent in every part: parse would misalign otherwise
      const qc = qualityCheck(s);
      const errors = qc.filter((q) => q.severity === 'error');
      if (style === 'worship') {
        console.log(res.notes.join('\n'));
        console.log(qc.map((q) => `${q.severity} ${q.partName ?? ''} ${q.message}`).join('\n'));
        console.log(buildTimeline(s).map((r) => r.name.padEnd(16) + r.cells.map((c) => c.role.slice(0, 10).padEnd(11)).join('')).join('\n'));
        console.log(chordChart(s));
        console.log(chordPro(s).slice(0, 600));
        performanceInstructions(s, style, res.notes);
      }
      expect(errors, JSON.stringify(errors)).toEqual([]);
    });
  }
});
