// Proof-reading of the finished arrangement: every syllable of the song must be
// printed, spelled the same, in the same order and under the same melody note,
// and all voices singing together must have the same word at the same moment.

import { en } from '../ui/i18n';
import { INSTRUMENTS } from '../arrange/instruments';
import { extractMelody } from '../analysis/form';
import { getSyl, lineCount, singableNotes } from './lyrics';
import { measureAt, type Note, type Score } from './model';
import { mod12 } from './theory';

export interface LyricProblem { measure?: number; message: string }
export interface LyricCheck {
  /** syllables of the song compared, one by one, with the arrangement */
  syllables: number;
  /** vocal parts of the arrangement that carry words */
  parts: string[];
  problems: LyricProblem[];
}

const VOCABLE = /^(ooh|oh|aah|ah)$/i;

export function checkLyrics(source: Score, arranged: Score): LyricCheck {
  const res: LyricCheck = { syllables: 0, parts: [], problems: [] };
  const mel = extractMelody(source);
  const song = mel.notes;
  const lines = lineCount(song);
  if (!lines) return res;
  const barOf = (s: Score, n: Note) => s.measures[measureAt(s, n.start)]?.number;
  const hasWords = (notes: Note[]) => lineCount(notes) > 0;

  // words broken by a wrong or missing hyphen in the song itself
  for (let l = 0; l < lines; l++) {
    let open: Note | null = null;
    for (const n of song) {
      const s = getSyl(n, l);
      if (!s) continue;
      const continues = s.syllabic === 'middle' || s.syllabic === 'end';
      if (!!open !== continues) res.problems.push({ measure: barOf(source, open ?? n), message: en('Original, line {n}: check the hyphen at "{w}".', { n: l + 1, w: getSyl(open ?? n, l)!.text }) });
      open = s.syllabic === 'begin' || s.syllabic === 'middle' ? n : null;
    }
  }

  const vocal = arranged.parts.filter((p) => INSTRUMENTS[p.instrumentId]?.family === 'voice' && hasWords(p.notes));
  const lead = vocal.find((p) => p.instrumentId === 'leadVocal') ?? vocal.find((p) => p.instrumentId === 'soprano') ?? arranged.parts.find((p) => hasWords(p.notes));
  if (!lead) { res.problems.push({ message: en('No part of this arrangement carries the words. Add a lead vocal or a choir and arrange again.') }); return res; }
  res.parts = (vocal.includes(lead) ? vocal : [lead]).map((p) => p.name);
  const sung = singableNotes(lead.notes);
  const printedLines = lineCount(sung);

  // every line of the song must appear complete, on the same tune
  for (let l = 0; l < lines; l++) {
    const words = song.map((n) => getSyl(n, l));
    const total = words.filter(Boolean).length;
    if (!total) continue;
    res.syllables += total;
    let best = { good: -1, at: 0, line: 0 };
    for (let k = 0; k < printedLines && best.good < song.length; k++) {
      for (let at = 0; at + song.length <= sung.length && best.good < song.length; at++) {
        const shift = mod12((sung[at].midi as number) - (song[0].midi as number));
        let good = 0;
        for (let i = 0; i < song.length; i++) if (sameNote(song[i], sung[at + i], shift) && sameWord(words[i], getSyl(sung[at + i], k))) good++;
        if (good > best.good) best = { good, at, line: k };
      }
    }
    if (best.good === song.length) continue;
    const text = words.filter(Boolean).slice(0, 4).map((w) => w!.text).join(' ');
    if (best.good < song.length * 0.5) {
      res.problems.push({ message: en('Line {n} ("{w}…") is not printed in this arrangement. Choose more verses / passes, or arrange again.', { n: l + 1, w: text }) });
      continue;
    }
    const shift = mod12((sung[best.at].midi as number) - (song[0].midi as number));
    for (let i = 0; i < song.length; i++) {
      const n = sung[best.at + i];
      const got = getSyl(n, best.line);
      if (!sameWord(words[i], got)) res.problems.push({ measure: barOf(arranged, n), message: en('Line {n}: the song has "{a}" on this note, the score has "{b}".', { n: l + 1, a: words[i]?.text ?? '–', b: got?.text ?? '–' }) });
      else if (words[i] && !sameNote(song[i], n, shift)) res.problems.push({ measure: barOf(arranged, n), message: en('Line {n}: "{w}" is on a different note than in the song.', { n: l + 1, w: words[i]!.text }) });
    }
  }

  // voices that sing together must sing the same word
  const leadAt = new Map(sung.map((n) => [Math.round(n.start * 48), n]));
  for (const p of vocal) {
    if (p === lead) continue;
    for (const n of singableNotes(p.notes)) {
      const m = leadAt.get(Math.round(n.start * 48));
      if (!m) continue;
      for (let k = 0; k < printedLines; k++) {
        const a = getSyl(m, k), b = getSyl(n, k);
        if ((a && VOCABLE.test(a.text)) || (b && VOCABLE.test(b.text))) continue;
        if (!sameWord(a, b)) res.problems.push({ measure: barOf(arranged, n), message: en('{p}: "{b}" is printed where the melody sings "{a}".', { p: p.name, a: a?.text ?? '–', b: b?.text ?? '–' }) });
      }
    }
  }
  return res;
}

function sameNote(a: Note, b: Note, shift: number) { return mod12((b.midi as number) - (a.midi as number)) === shift; }
function sameWord(a: { text: string; syllabic: string } | null, b: { text: string; syllabic: string } | null) {
  return a === b || (!!a && !!b && a.text === b.text && a.syllabic === b.syllabic);
}
