import { wordJoiner } from '../core/lyrics';
import type { Part, Score } from '../core/model';
import { chordName, keyName, tonicFromFifths } from '../core/theory';
import { INSTRUMENTS } from './instruments';
import { STYLES, type StyleId } from './styles';
import { t } from '../ui/i18n';
import { productionLines } from './production';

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
      if (p.texts.some((x) => x.text === 'fill' && x.start >= s.start && x.start < s.end)) events.push('fill → next section');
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
  lines.push(`# ${score.title} – ${t('{s} arrangement', { s: st.name })}`);
  lines.push('');
  lines.push(t('Key: {k} · Meter {m} · ♩ = {bpm} · {n} measures · {d}', { k: keyName(tonicFromFifths(score.keyFifths, score.mode), score.mode, score.keyFifths), m: `${score.beats}/${score.beatType}`, bpm: score.tempo, n: score.measures.length, d: fmtTime(score.length, score.tempo) }));
  lines.push('');
  lines.push(`## ${t('Arranger\'s notes')}`);
  notes.forEach((n) => lines.push(`- ${t(n)}`));
  lines.push('');
  lines.push(`## ${t('Road map')}`);
  score.sections.forEach((s) => lines.push(`- [${s.rehearsal}] ${t(s.label)} – ${t('m.')}${score.measures[s.measureFrom]?.number}–${score.measures[s.measureTo]?.number} (${fmtTime(s.start, score.tempo)}) – ${t('intensity')} ${'●'.repeat(s.intensity ?? 1)}${'○'.repeat(5 - (s.intensity ?? 1))}`));
  lines.push('');
  lines.push(`## ${t('Instructions per musician')}`);
  for (const p of score.parts) lines.push(...partInstructions(score, p));
  if (style === 'worship') {
    lines.push('');
    lines.push(`## ${t('Worship leading notes')}`);
    lines.push(`- ${t('The melody is always clearly present for the congregation; instruments never reharmonize under the sung melody in a way that clashes.')}`);
    lines.push(`- ${t('Breakdown (low intensity) moments are intentional: let the congregation\'s voices be heard.')}`);
    lines.push(`- ${t('Leader may repeat the final verse or the ending tag freely; the band follows the leader\'s cue.')}`);
  }
  if (style === 'modernWorship') {
    lines.push('');
    lines.push(`## ${t('Worship leading notes')}`);
    lines.push(`- ${t('The lead vocal is always the clearest sound: pads and keys stay below it or far above it, fills only where the singer rests.')}`);
    lines.push(`- ${t('Intro and verse 1 are intentionally sparse (pad, one keyboard, ambient guitar): the room and the words come first.')}`);
    lines.push(`- ${t('The breakdown verse before the bridge lets the congregation\'s voices be heard.')}`);
    lines.push(`- ${t('Bridge: the same line is sung again and again; each repetition adds a layer (pedal bass → kick on every beat → snare → full band). The leader may add repeats.')}`);
    lines.push(`- ${t('Spontaneous section: the band loops the four chords softly; the leader sings or prays freely and signals the ending.')}`);
  }
  lines.push('');
  lines.push(`## ${t('Production & mix sheet')}`);
  productionLines(score, t).forEach((l) => lines.push(l.startsWith('    ') ? `  ${l.trim()}` : `- ${l}`));
  return lines.join('\n');
}

function partInstructions(score: Score, p: Part): string[] {
  const inst = INSTRUMENTS[p.instrumentId];
  const out = [`### ${t(p.name)}`, `- ${t(inst?.technique ?? '')}`];
  if (inst?.transpose && inst.transpose % 12) out.push(`- ${t(inst.transpose > 0 ? 'Transposing instrument: part is written {n} semitones above concert pitch.' : 'Transposing instrument: part is written {n} semitones below concert pitch.', { n: Math.abs(inst.transpose) })}`);
  const plan = score.sections.map((s) => `${s.rehearsal}: ${t(p.roleBySection?.[s.id] ?? '—')}`).join(' · ');
  out.push(`- ${t('Section plan: {p}', { p: plan })}`);
  return out;
}

/** Chord chart (plain text, one line per section, bars separated by |). */
export function chordChart(score: Score): string {
  const lines = [`${score.title}`, `${t('Key')} ${t(keyName(tonicFromFifths(score.keyFifths, score.mode), score.mode, score.keyFifths))} · ${score.beats}/${score.beatType} · ♩=${score.tempo}`, ''];
  const sections = score.sections.length ? score.sections : [{ label: t('Song'), measureFrom: 0, measureTo: score.measures.length - 1, rehearsal: 'A' } as any];
  for (const s of sections) {
    const bars: string[] = [];
    for (let i = s.measureFrom; i <= s.measureTo; i++) {
      const m = score.measures[i];
      if (!m) continue;
      const cs = score.chords.filter((c) => c.start >= m.start - 1e-6 && c.start < m.start + m.length - 1e-6).map((c) => chordName(c, score.keyFifths));
      bars.push(cs.length ? cs.join(' ') : '%');
    }
    lines.push(`[${s.rehearsal ?? ''}] ${t(s.label)}`);
    for (let i = 0; i < bars.length; i += 4) lines.push(`| ${bars.slice(i, i + 4).map((b) => b.padEnd(10)).join('| ')}|`);
    lines.push('');
  }
  return lines.join('\n');
}

/** ChordPro export (lyrics with chords) from the melody part. */
export function chordPro(score: Score): string {
  const mel = score.parts.find((p) => p.notes.some((n) => n.lyric));
  const out = [`{title: ${score.title}}`, score.composer ? `{artist: ${score.composer}}` : '', `{tempo: ${score.tempo}}`, `{time: ${score.beats}/${score.beatType}}`, ''];
  if (!mel) return out.join('\n') + `\n(${t('no lyrics in this score')})`;
  const joiner = wordJoiner(mel.notes, 0);
  let line = '';
  let ci = 0;
  const chords = score.chords;
  let lastSection = '';
  for (const n of mel.notes) {
    const sec = score.sections.find((s) => n.start >= s.start - 1e-6 && n.start < s.end - 1e-6);
    if (sec && sec.label !== lastSection) { if (line) out.push(line.trim()); line = ''; out.push(`{comment: ${t(sec.label)}}`); lastSection = sec.label; }
    let prefix = '';
    while (ci < chords.length && chords[ci].start <= n.start + 1e-6) { prefix += `[${chordName(chords[ci], score.keyFifths)}]`; ci++; }
    if (!n.lyric) { line += prefix; continue; }
    const sep = n.lyricSyllabic === 'begin' || n.lyricSyllabic === 'middle' ? joiner : ' ';
    line += `${prefix}${n.lyric}${sep}`;
  }
  if (line) out.push(line.trim());
  return out.join('\n');
}
