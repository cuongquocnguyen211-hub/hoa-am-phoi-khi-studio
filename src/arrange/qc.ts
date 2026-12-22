import type { Part, Score } from '../core/model';
import { measureAt } from '../core/model';
import { mod12, midiName } from '../core/theory';
import { INSTRUMENTS, fitRange } from './instruments';
import { checkSATB } from './satb';
import { checkLyrics } from '../core/lyric-check';

export interface QCIssue {
  severity: 'error' | 'warning' | 'info';
  category: 'range' | 'transposition' | 'voice-leading' | 'rhythm' | 'balance' | 'playability' | 'vocal' | 'emotion' | 'notation' | 'lyrics';
  partId?: string;
  partName?: string;
  measure?: number;
  message: string;
  suggestion?: string;
  fixable?: 'range';
}

export function qualityCheck(score: Score, source?: Score | null): QCIssue[] {
  const issues: QCIssue[] = [];
  if (source) {
    const ly = checkLyrics(source, score);
    for (const p of ly.problems.slice(0, 20)) issues.push({ severity: 'warning', category: 'lyrics', measure: p.measure, message: p.message, suggestion: 'Correct the words in the Lyrics tab, then press "Arrange again".' });
    if (ly.syllables && !ly.problems.length) issues.push({ severity: 'info', category: 'lyrics', message: `Lyrics: all ${ly.syllables} syllables of the song are printed under their own notes.` });
  }
  const mNum = (t: number) => score.measures[measureAt(score, t)]?.number;
  for (const p of score.parts) {
    const inst = INSTRUMENTS[p.instrumentId];
    if (!inst) continue;
    const pitched = p.notes.filter((n) => n.midi !== null && !n.drum);
    if (!p.notes.length) issues.push({ severity: 'info', category: 'balance', partId: p.id, partName: p.name, message: `${p.name} has no notes in this arrangement.`, suggestion: 'Remove the instrument or choose a style/intensity where it plays.' });
    // ranges
    let outFull = 0, outComf = 0, firstBad: number | undefined;
    for (const n of pitched) {
      const m = n.midi as number;
      if (m < inst.full[0] || m > inst.full[1]) { outFull++; firstBad ??= n.start; }
      else if (m < inst.comfortable[0] || m > inst.comfortable[1]) outComf++;
    }
    if (outFull) issues.push({ severity: 'error', category: 'range', partId: p.id, partName: p.name, measure: mNum(firstBad!), message: `${outFull} note(s) outside the playable range of the ${inst.name} (${midiName(inst.full[0])}–${midiName(inst.full[1])} sounding).`, suggestion: 'Move the notes by octave into range.', fixable: 'range' });
    if (outComf > pitched.length * 0.15 && outComf > 2) issues.push({ severity: 'warning', category: 'range', partId: p.id, partName: p.name, message: `${outComf} note(s) in the extreme register of the ${inst.name}.`, suggestion: 'Fine for advanced players; for amateurs move those passages toward the middle register.' });
    // transposition sanity (written range for transposing instruments)
    if (inst.transpose && inst.transpose % 12 !== 0) {
      const writtenHigh = Math.max(...pitched.map((n) => (n.midi as number) + inst.transpose), 0);
      if (writtenHigh > 84 + (inst.family === 'brass' ? 0 : 7)) issues.push({ severity: 'warning', category: 'transposition', partId: p.id, partName: p.name, message: `Highest written note ${midiName(writtenHigh)} is very high for ${inst.name}.`, suggestion: 'Check that the part was transposed correctly; consider lowering by an octave.' });
    }
    // breathing
    if (inst.breath) {
      let run = 0, last = -1, flagged = false;
      for (const n of [...pitched].sort((a, b) => a.start - b.start)) {
        if (last >= 0 && n.start - last > 0.24) run = 0;
        run += n.dur;
        last = n.start + n.dur;
        if (run > 32 && !flagged) { flagged = true; issues.push({ severity: 'warning', category: 'playability', partId: p.id, partName: p.name, measure: mNum(n.start), message: `${p.name} plays more than 32 beats without a rest.`, suggestion: 'Insert a breath (rest) at a phrase ending.' }); }
      }
    }
    // low-register mud (keyboard/pad parts)
    if (['keyboard', 'synth', 'strings'].includes(inst.family)) {
      const byStart = new Map<number, number[]>();
      for (const n of pitched) { const k = Math.round(n.start * 8); if (!byStart.has(k)) byStart.set(k, []); byStart.get(k)!.push(n.midi as number); }
      let mud = 0, at: number | undefined;
      for (const [k, ms] of byStart) {
        const s = [...ms].sort((a, b) => a - b);
        for (let i = 1; i < s.length; i++) if (s[i - 1] < 48 && s[i] - s[i - 1] > 0 && s[i] - s[i - 1] < 5) { mud++; at ??= k / 8; }
      }
      if (mud > 2) issues.push({ severity: 'warning', category: 'balance', partId: p.id, partName: p.name, measure: mNum(at!), message: `${mud} close intervals below C3 in ${p.name} (muddy low register).`, suggestion: 'Use open fifths/octaves in the bass register (low interval limit).' });
    }
    // overlapping notes in monophonic parts
    if (!inst.polyphonic && inst.family !== 'drums' && inst.family !== 'percussion') {
      const s = [...pitched].sort((a, b) => a.start - b.start);
      let ov = 0;
      for (let i = 1; i < s.length; i++) if (s[i].start < s[i - 1].start + s[i - 1].dur - 1e-3 && s[i].start !== s[i - 1].start) ov++;
      const chords = s.filter((n, i) => i > 0 && n.start === s[i - 1].start).length;
      if (ov) issues.push({ severity: 'warning', category: 'notation', partId: p.id, partName: p.name, message: `${ov} overlapping note(s) in a single-line instrument.`, suggestion: 'Shorten notes so each ends before the next begins.' });
      if (chords && inst.family === 'woodwinds') issues.push({ severity: 'error', category: 'playability', partId: p.id, partName: p.name, message: `${p.name} has ${chords} double-stop(s); woodwinds play one note at a time.`, suggestion: 'Keep the top note only.' });
    }
  }
  // SATB voice leading
  const sat = ['soprano', 'alto', 'tenor', 'baritoneBass'].map((id) => score.parts.find((p) => p.instrumentId === id));
  if (sat.every(Boolean)) {
    const times = [...new Set(sat[3]!.notes.map((n) => n.start))].sort((a, b) => a - b);
    const at = (p: Part, t: number) => p.notes.find((n) => n.start <= t + 1e-6 && n.start + n.dur > t + 1e-6)?.midi ?? null;
    const vs = times.map((t) => ({ t, s: at(sat[0]!, t), a: at(sat[1]!, t), te: at(sat[2]!, t), b: at(sat[3]!, t) })).filter((v) => v.s !== null && v.a !== null && v.te !== null && v.b !== null);
    const res = checkSATB(vs.map((v) => ({ s: v.s!, a: v.a!, t: v.te!, b: v.b! })), vs.map((v) => v.t));
    const grouped = new Map<string, number[]>();
    for (const r of res) { if (!grouped.has(r.msg)) grouped.set(r.msg, []); grouped.get(r.msg)!.push(mNum(r.at) ?? 0); }
    for (const [msg, ms] of grouped) issues.push({ severity: msg.startsWith('Parallel') ? 'warning' : 'info', category: 'voice-leading', message: `Choir: ${msg} (${ms.length}×, m. ${[...new Set(ms)].slice(0, 6).join(', ')}${ms.length > 6 ? '…' : ''}).`, suggestion: 'Re-voice the inner part by step or use contrary motion.' });
    if (!res.length) issues.push({ severity: 'info', category: 'voice-leading', message: 'Choir SATB: no parallel 5ths/octaves, crossings or spacing faults found.' });
  }
  // vocal clarity / doubling
  const melodyParts = score.parts.filter((p) => ['leadVocal', 'soprano'].includes(p.instrumentId));
  if (melodyParts.length) {
    const mel = melodyParts[0].notes;
    for (const p of score.parts) {
      if (melodyParts.includes(p) || ['drums', 'percussion'].includes(INSTRUMENTS[p.instrumentId]?.family)) continue;
      let doubling = 0, total = 0;
      for (const n of mel) {
        if (n.midi === null) continue;
        total++;
        if (p.notes.some((x) => x.midi !== null && Math.abs(x.start - n.start) < 1e-6 && mod12(x.midi) === mod12(n.midi as number) && Math.abs(x.midi - (n.midi as number)) <= 12 && ['woodwinds', 'brass', 'strings'].includes(INSTRUMENTS[p.instrumentId].family))) doubling++;
      }
      if (total && doubling / total > 0.6) issues.push({ severity: 'info', category: 'vocal', partId: p.id, partName: p.name, message: `${p.name} doubles the vocal melody on ${Math.round((doubling / total) * 100)}% of notes.`, suggestion: 'Intentional only for congregational support or climaxes; otherwise give it a countermelody.' });
    }
  }
  // section balance: number of active parts per section
  for (const s of score.sections) {
    const active = score.parts.filter((p) => INSTRUMENTS[p.instrumentId]?.family !== 'voice' && p.notes.some((n) => n.start >= s.start - 1e-6 && n.start < s.end - 1e-6)).length;
    if (s.intensity && s.intensity <= 2 && active > 4) issues.push({ severity: 'warning', category: 'balance', measure: score.measures[s.measureFrom]?.number, message: `${s.label}: ${active} accompanying instruments active in a quiet section.`, suggestion: 'Thin the texture so the soft section can contrast with the climax.' });
  }
  // rhythm integrity: notes past the end
  for (const p of score.parts) {
    const late = p.notes.filter((n) => n.start + n.dur > score.length + 1e-3).length;
    if (late) issues.push({ severity: 'error', category: 'rhythm', partId: p.id, partName: p.name, message: `${late} note(s) extend past the final barline.`, suggestion: 'Trim the final notes.' });
  }
  if (!issues.some((i) => i.severity !== 'info')) issues.unshift({ severity: 'info', category: 'balance', message: 'No errors or warnings found: ranges, transpositions, breathing and voice leading passed the automatic checks.' });
  return issues;
}

/** Auto-fix: move out-of-range notes by octave into the instrument's range. */
export function fixRanges(score: Score, partId?: string) {
  let fixed = 0;
  for (const p of score.parts) {
    if (partId && p.id !== partId) continue;
    const inst = INSTRUMENTS[p.instrumentId];
    if (!inst) continue;
    for (const n of p.notes) {
      if (n.midi === null || n.drum) continue;
      if (n.midi < inst.full[0] || n.midi > inst.full[1]) { n.midi = fitRange(n.midi, inst.comfortable); fixed++; }
    }
  }
  return fixed;
}
