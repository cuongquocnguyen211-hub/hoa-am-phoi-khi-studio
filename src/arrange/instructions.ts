import type { Part, Score } from '../core/model';
import { chordName, keyName, tonicFromFifths } from '../core/theory';
import { INSTRUMENTS } from './instruments';
import { STYLES, type StyleId } from './styles';

export interface TimelineRow { partId: string; name: string; cells: { sectionId: string; role: string; active: boolean; events: string[] }[] }

export function buildTimeline(score: Score): TimelineRow[] {
  return score.parts.map((p) => ({
    partId: p.id, name: p.name,
    cells: score.sections.map((s) => {
      const notes = p.notes.filter((n) => n.start >= s.start - 1e-6 && n.start < s.end - 1e-6);
      const role = p.roleBySection?.[s.id] ?? (notes.length ? 'plays' : 'tacet');
      const events: string[] = [];
      const prevSec = score.sections[score.sections.indexOf(s) - 1];
      const wasActive = prevSec ? p.notes.some((n) => n.start >= prevSec.start - 1e-6 && n.start < prevSec.end - 1e-6) : false;
      if (notes.length && !wasActive) events.push(`enters m.${score.measures[s.measureFrom]?.number}`);
      if (!notes.length && wasActive) events.push('rests');
      if (p.texts.some((t) => t.text === 'fill' && t.start >= s.start && t.start < s.end)) events.push('fill → next section');
      const prevRole = prevSec ? p.roleBySection?.[prevSec.id] : undefined;
      if (notes.length && wasActive && prevRole && prevRole !== role) events.push(`changes to ${role}`);
      return { sectionId: s.id, role: notes.length ? role : 'tacet', active: notes.length > 0, events };
    }),
  }));
}

function fmtTime(q: number, tempo: number) {
  const sec = (q * 60) / tempo;
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export function performanceInstructions(score: Score, style: StyleId, notes: string[]): string {
  const st = STYLES[style];
  const lines: string[] = [];
  lines.push(`# ${score.title} – ${st.name} arrangement`);
  lines.push('');
  lines.push(`Key: ${keyName(tonicFromFifths(score.keyFifths, score.mode), score.mode, score.keyFifths)} · Meter ${score.beats}/${score.beatType} · ♩ = ${score.tempo} · ${score.measures.length} measures · ${fmtTime(score.length, score.tempo)}`);
  lines.push('');
  lines.push('## Arranger\'s notes');
  notes.forEach((n) => lines.push(`- ${n}`));
  lines.push('');
  lines.push('## Road map');
  score.sections.forEach((s) => lines.push(`- [${s.rehearsal}] ${s.label} – m. ${score.measures[s.measureFrom]?.number}–${score.measures[s.measureTo]?.number} (${fmtTime(s.start, score.tempo)}) – intensity ${'●'.repeat(s.intensity ?? 1)}${'○'.repeat(5 - (s.intensity ?? 1))}`));
  lines.push('');
  lines.push('## Instructions per musician');
  for (const p of score.parts) lines.push(...partInstructions(score, p));
  if (style === 'worship') {
    lines.push('');
    lines.push('## Worship leading notes');
    lines.push('- The melody is always clearly present for the congregation; instruments never reharmonize under the sung melody in a way that clashes.');
    lines.push('- Breakdown (low intensity) moments are intentional: let the congregation\'s voices be heard.');
    lines.push('- Leader may repeat the final verse or the ending tag freely; the band follows the leader\'s cue.');
  }
  return lines.join('\n');
}

function partInstructions(score: Score, p: Part): string[] {
  const inst = INSTRUMENTS[p.instrumentId];
  const out = [`### ${p.name}`, `- ${inst?.technique ?? ''}`];
  if (inst?.transpose && inst.transpose % 12) out.push(`- Transposing instrument: part is written ${inst.transpose > 0 ? 'up' : 'down'} ${inst.transpose} semitones from concert pitch.`);
  const plan = score.sections.map((s) => `${s.rehearsal}: ${p.roleBySection?.[s.id] ?? '—'}`).join(' · ');
  out.push(`- Section plan: ${plan}`);
  return out;
}

/** Chord chart (plain text, one line per section, bars separated by |). */
export function chordChart(score: Score): string {
  const lines = [`${score.title}`, `Key ${keyName(tonicFromFifths(score.keyFifths, score.mode), score.mode, score.keyFifths)} · ${score.beats}/${score.beatType} · ♩=${score.tempo}`, ''];
  const sections = score.sections.length ? score.sections : [{ label: 'Song', measureFrom: 0, measureTo: score.measures.length - 1, rehearsal: 'A' } as any];
  for (const s of sections) {
    const bars: string[] = [];
    for (let i = s.measureFrom; i <= s.measureTo; i++) {
      const m = score.measures[i];
      if (!m) continue;
      const cs = score.chords.filter((c) => c.start >= m.start - 1e-6 && c.start < m.start + m.length - 1e-6).map((c) => chordName(c, score.keyFifths));
      bars.push(cs.length ? cs.join(' ') : '%');
    }
    lines.push(`[${s.rehearsal ?? ''}] ${s.label}`);
    for (let i = 0; i < bars.length; i += 4) lines.push(`| ${bars.slice(i, i + 4).map((b) => b.padEnd(10)).join('| ')}|`);
    lines.push('');
  }
  return lines.join('\n');
}

/** ChordPro export (lyrics with chords) from the melody part. */
export function chordPro(score: Score): string {
  const mel = score.parts.find((p) => p.notes.some((n) => n.lyric));
  const out = [`{title: ${score.title}}`, score.composer ? `{artist: ${score.composer}}` : '', `{tempo: ${score.tempo}}`, `{time: ${score.beats}/${score.beatType}}`, ''];
  if (!mel) return out.join('\n') + '\n(no lyrics in this score)';
  let line = '';
  let ci = 0;
  const chords = score.chords;
  let lastSection = '';
  for (const n of mel.notes) {
    const sec = score.sections.find((s) => n.start >= s.start - 1e-6 && n.start < s.end - 1e-6);
    if (sec && sec.label !== lastSection) { if (line) out.push(line.trim()); line = ''; out.push(`{comment: ${sec.label}}`); lastSection = sec.label; }
    let prefix = '';
    while (ci < chords.length && chords[ci].start <= n.start + 1e-6) { prefix += `[${chordName(chords[ci], score.keyFifths)}]`; ci++; }
    if (!n.lyric) { line += prefix; continue; }
    const sep = n.lyricSyllabic === 'begin' || n.lyricSyllabic === 'middle' ? '' : ' ';
    line += `${prefix}${n.lyric}${sep}`;
  }
  if (line) out.push(line.trim());
  return out.join('\n');
}
