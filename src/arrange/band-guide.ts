// Band leader's guide: the whole arrangement on one page, in plain words, so a
// worship leader who does not read music theory can lead the band through the
// quiet, building, strong and climax moments. Text is English; the UI and the
// PDF translate it with t().

import type { Score } from '../core/model';
import { chordName, keyName, tonicFromFifths } from '../core/theory';
import { INSTRUMENTS } from './instruments';
import { moodOf, plainAction } from './arranger';

export interface GuidePlayer { name: string; instrumentId: string; action: string }
export interface GuideRow {
  letter: string;
  label: string;
  bars: string;            // "m. 5–12"
  time: string;            // "0:15"
  level: number;           // 1..5
  mood: string;            // STILL / GENTLE / BUILD / STRONG / CLIMAX / ENDING
  cue: string;             // what the leader does going into this section
  players: GuidePlayer[];
  resting: string[];
  chords: string;          // chords of the section, bar by bar
}
export interface BandGuide { title: string; facts: string; rows: GuideRow[]; howTo: string[] }

const fmt = (q: number, tempo: number) => { const s = Math.round((q * 60) / tempo); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function leaderCue(prev: number | null, cur: number, kind: string, climax: boolean): string {
  if (prev === null) return kind === 'intro' ? 'Count in softly (1-2-3-4); the keys start alone.' : 'Count in softly (1-2-3-4) and start together.';
  if (kind === 'ending') return 'Slow down a little at the end; hold the last chord until the leader closes it.';
  if (kind === 'spontaneous') return 'Spontaneous worship: the leader sings freely; the band loops the four chords and follows the leader (repeat as long as the leader wants).';
  if (kind === 'bridge') return 'Bridge: repeat the line and build a little more each time; watch the leader for extra repeats.';
  if (climax) return 'Climax: everyone plays strong. Lift your hand high; the drums play a fill into it.';
  if (cur > prev + 1) return 'Big lift: raise your hand; the drums play a fill and the whole band comes in.';
  if (cur > prev) return 'Build: raise your hand a little; play a bit louder.';
  if (cur < prev - 1) return 'Bring it down: palm down; only the keys and the pad keep playing softly.';
  if (cur < prev) return 'Get softer: palm down slowly.';
  return 'Keep the same feel.';
}

export function bandGuide(score: Score): BandGuide {
  const key = keyName(tonicFromFifths(score.keyFifths, score.mode), score.mode, score.keyFifths);
  const rows: GuideRow[] = [];
  let prev: number | null = null;
  score.sections.forEach((s) => {
    const kind = s.id === 'intro' ? 'intro' : s.id === 'ending' ? 'ending' : s.id.startsWith('spont-') ? 'spontaneous' : 'pass';
    const cueKind = s.id === 'spont-0' ? 'spontaneous' : s.id === 'bridge-0' ? 'bridge' : kind === 'spontaneous' ? 'pass' : kind;
    const level = s.intensity ?? 3;
    const climax = !!s.climax;
    const mood = moodOf({ intensity: level, kind, isClimax: climax });
    const players: GuidePlayer[] = [];
    const resting: string[] = [];
    for (const p of score.parts) {
      const role = p.roleBySection?.[s.id] ?? 'tacet';
      const plays = role !== 'tacet' && p.notes.some((n) => n.start >= s.start - 1e-6 && n.start < s.end - 1e-6);
      if (!plays) { resting.push(p.name); continue; }
      players.push({ name: p.name, instrumentId: p.instrumentId, action: plainAction(p.instrumentId, role, level, kind) });
    }
    const bars: string[] = [];
    for (let i = s.measureFrom; i <= s.measureTo; i++) {
      const m = score.measures[i];
      if (!m) continue;
      const cs = score.chords.filter((c) => c.start >= m.start - 1e-6 && c.start < m.start + m.length - 1e-6).map((c) => chordName(c, score.keyFifths));
      bars.push(cs.length ? cs.join(' ') : '%');
    }
    rows.push({
      letter: s.rehearsal ?? '', label: s.label, bars: `m. ${score.measures[s.measureFrom]?.number}–${score.measures[s.measureTo]?.number}`, time: fmt(s.start, score.tempo),
      level, mood, cue: leaderCue(prev, level, cueKind, mood === 'CLIMAX'), players, resting, chords: bars.join(' | '),
    });
    prev = level;
  });
  return {
    title: score.title,
    facts: `Key ${key} · ${score.beats}/${score.beatType} · ♩ = ${score.tempo} · ${score.measures.length} measures · ${fmt(score.length, score.tempo)}`,
    rows,
    howTo: [
      'Each section has a letter (A, B, C…) printed in a box on every part. Call the letter to restart from there in rehearsal.',
      'Level ●○○○○ to ●●●●● shows how full and loud the band plays: 1–2 still and soft, 3 building, 4 strong, 5 climax.',
      'Every part has the same mood words at the same places (STILL, GENTLE, BUILD, STRONG, CLIMAX), so the whole band moves together.',
      'p = soft, mp = medium soft, mf = medium loud, f = loud, ff = very loud. A long open wedge (<) = get louder; a closing wedge (>) = get softer.',
      'The melody with the lyrics is printed above every instrument part, so every player can follow the singers.',
      'The bird\'s-eye sign over the last note (fermata) = hold until the leader closes.',
    ],
  };
}

export function partNameWithFamily(id: string) {
  return INSTRUMENTS[id]?.name ?? id;
}

/** The guide as Markdown (for sharing in chat apps or printing). */
export function bandGuideMarkdown(g: BandGuide, t: (s: string, v?: Record<string, string | number>) => string): string {
  const out = [`# ${g.title} – ${t('Band leader\'s guide')}`, '', t(g.facts), ''];
  for (const r of g.rows) {
    out.push(`## [${r.letter}] ${t(r.label)} · ${t(r.bars)} · ${r.time} · ${'●'.repeat(r.level)}${'○'.repeat(5 - r.level)} ${t(r.mood)}`);
    out.push(`- **${t('Leader')}:** ${t(r.cue)}`);
    for (const p of r.players) out.push(`- **${t(p.name)}:** ${t(p.action)}`);
    if (r.resting.length) out.push(`- ${t('Resting')}: ${r.resting.map((x) => t(x)).join(', ')}`);
    out.push(`- ${t('Chords')}: ${r.chords}`, '');
  }
  out.push(`## ${t('How to read the parts')}`);
  g.howTo.forEach((h) => out.push(`- ${t(h)}`));
  return out.join('\n');
}
