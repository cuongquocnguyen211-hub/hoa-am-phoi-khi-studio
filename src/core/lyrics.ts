// Lyrics: several lines under one melody (verses, and the same verse in
// Vietnamese and English). Line 0 is stored in Note.lyric (kept for older
// projects); lines 1.. are in Note.moreLyrics.
//
// Text format used by the lyric editor (one line of lyrics = one text box):
//   - words are separated by spaces; each word or syllable gets one note
//     (Vietnamese: every word is one syllable, so "Giê-xu" is written "Giê-xu" or "Giê xu")
//   - English syllables of one word are joined with "-":  A-ma-zing grace
//   - "_" holds the previous syllable over one more note (melisma):  Glo-_-_-ri-a  or  Lord _
//   - "*" leaves a note without words (e.g. an instrumental note inside the melody)

import type { LyricLineInfo, LyricSyl, Note, Score } from './model';

export type Syllabic = LyricSyl['syllabic'];

export function getSyl(n: Note, line: number): LyricSyl | null {
  if (line === 0) return n.lyric ? { text: n.lyric, syllabic: n.lyricSyllabic ?? 'single', extend: n.lyricExtend } : null;
  return n.moreLyrics?.[line - 1] ?? null;
}

export function setSyl(n: Note, line: number, s: LyricSyl | null) {
  if (line === 0) {
    if (s) { n.lyric = s.text; n.lyricSyllabic = s.syllabic; if (s.extend) n.lyricExtend = true; else delete n.lyricExtend; }
    else { delete n.lyric; delete n.lyricSyllabic; delete n.lyricExtend; }
    return;
  }
  const arr = n.moreLyrics ? [...n.moreLyrics] : [];
  while (arr.length < line) arr.push(null);
  arr[line - 1] = s;
  while (arr.length && !arr[arr.length - 1]) arr.pop();
  if (arr.length) n.moreLyrics = arr; else delete n.moreLyrics;
}

/** Copy of the lyric fields of a note (for generators that copy the melody). */
export function lyricFields(n: Note): Pick<Note, 'lyric' | 'lyricSyllabic' | 'lyricExtend' | 'moreLyrics'> {
  const o: Pick<Note, 'lyric' | 'lyricSyllabic' | 'lyricExtend' | 'moreLyrics'> = {};
  if (n.lyric) { o.lyric = n.lyric; o.lyricSyllabic = n.lyricSyllabic; if (n.lyricExtend) o.lyricExtend = true; }
  if (n.moreLyrics?.some(Boolean)) o.moreLyrics = n.moreLyrics.map((x) => (x ? { ...x } : null));
  return o;
}

export function hasLyrics(n: Note) {
  return !!n.lyric || !!n.moreLyrics?.some(Boolean);
}

export function lineCount(notes: Note[]): number {
  let c = 0;
  for (const n of notes) {
    if (n.lyric) c = Math.max(c, 1);
    if (n.moreLyrics) for (let i = n.moreLyrics.length - 1; i >= 0; i--) if (n.moreLyrics[i]) { c = Math.max(c, i + 2); break; }
  }
  return c;
}

const VI_CHARS = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹàáèéìíòóùúýãõĩũ]/i;
const VI_WORDS = new Set(['va', 'cua', 'nguoi', 'chua', 'toi', 'con', 'ta', 'trong', 'khi', 'yeu', 'thuong', 'hat', 'ngai', 'cha', 'den', 'mot', 'nhung']);
const EN_WORDS = new Set(['the', 'and', 'of', 'to', 'my', 'you', 'your', 'lord', 'god', 'is', 'in', 'love', 'me', 'we', 'he', 'his', 'i', 'a', 'jesus', 'praise', 'how', 'great', 'be', 'all', 'with']);

/** Vietnamese if the text has Vietnamese letters/tones or common Vietnamese words; English if it has common English words. */
export function detectLang(text: string): LyricLineInfo['lang'] {
  const t = text.normalize('NFC');
  const words = t.toLowerCase().split(/[\s\-_*]+/).filter(Boolean);
  if (!words.length) return 'other';
  const viMarked = words.filter((w) => VI_CHARS.test(w)).length;
  if (viMarked / words.length > 0.2) return 'vi';
  const plain = words.map((w) => w.replace(/[^a-z]/g, ''));
  const en = plain.filter((w) => EN_WORDS.has(w)).length;
  const vi = plain.filter((w) => VI_WORDS.has(w)).length;
  if (en > vi && en > 0) return 'en';
  if (vi > en) return 'vi';
  return viMarked ? 'vi' : 'en';
}

/** The notes that carry syllables: pitched notes of the melody, one per onset (the top note of a chord). */
export function singableNotes(notes: Note[]): Note[] {
  const by = new Map<number, Note>();
  for (const n of notes) {
    if (n.midi === null || n.drum || (n.staff ?? 1) !== 1) continue;
    const k = Math.round(n.start * 48);
    const cur = by.get(k);
    if (!cur || (n.midi as number) > (cur.midi as number)) by.set(k, n);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
}

export type LyricToken = { kind: 'syl'; text: string; syllabic: Syllabic } | { kind: 'hold' } | { kind: 'skip' };

/** Split typed lyrics into one token per note (see the format at the top of this file). */
export function tokenizeLyrics(text: string): LyricToken[] {
  const out: LyricToken[] = [];
  const words = text.normalize('NFC').replace(/[\u2010\u2011\u2012\u2013]/g, '-').split(/\s+/).filter(Boolean);
  for (const w of words) {
    if (/^_+$/.test(w)) { for (let i = 0; i < w.length; i++) out.push({ kind: 'hold' }); continue; }
    if (/^\*+$/.test(w)) { for (let i = 0; i < w.length; i++) out.push({ kind: 'skip' }); continue; }
    // "Glo-_-_-ri-a", "Lord__", "A-ma-zing"
    const pieces = w.split('-');
    const syls: (string | '_')[] = [];
    for (const p of pieces) {
      const m = /^(.*?)(_*)$/.exec(p)!;
      if (m[1]) syls.push(m[1]);
      for (let i = 0; i < m[2].length; i++) syls.push('_');
    }
    const real = syls.filter((s) => s !== '_');
    let k = 0;
    for (const s of syls) {
      if (s === '_') { out.push({ kind: 'hold' }); continue; }
      const syllabic: Syllabic = real.length === 1 ? 'single' : k === 0 ? 'begin' : k === real.length - 1 ? 'end' : 'middle';
      out.push({ kind: 'syl', text: s, syllabic });
      k++;
    }
  }
  return out;
}

export interface ApplyResult { notes: number; syllables: number; extra: string[]; emptyNotes: number }

/** Put one line of typed lyrics on the singable notes (replacing that line). */
export function applyLyricLine(notes: Note[], line: number, text: string): ApplyResult {
  const sing = singableNotes(notes);
  const toks = tokenizeLyrics(text);
  for (const n of sing) setSyl(n, line, null);
  let i = 0;
  let last: Note | null = null;
  let syllables = 0;
  for (; i < toks.length && i < sing.length; i++) {
    const tk = toks[i];
    const n = sing[i];
    if (tk.kind === 'syl') { setSyl(n, line, { text: tk.text, syllabic: tk.syllabic }); last = n; syllables++; }
    else if (tk.kind === 'hold' && last) { const s = getSyl(last, line)!; setSyl(last, line, { ...s, extend: true }); }
    else if (tk.kind === 'skip') last = null;
  }
  const extra = toks.slice(i).map((tk) => (tk.kind === 'syl' ? tk.text : tk.kind === 'hold' ? '_' : '*'));
  return { notes: sing.length, syllables, extra, emptyNotes: Math.max(0, sing.length - toks.length) };
}

/** The text of one lyric line, in the editor's format, so it can be corrected and applied again. */
export function lyricLineText(notes: Note[], line: number): string {
  const sing = singableNotes(notes);
  let lastIdx = -1;
  sing.forEach((n, i) => { if (getSyl(n, line)) lastIdx = i; });
  const words: string[] = [];
  let cur = '';            // word being built ("A-ma-")
  let holding = false;     // previous syllable has an extend line
  let sung = false;        // the previous note carried a syllable or a hold
  const close = () => { if (cur) words.push(cur.replace(/-$/, '')); cur = ''; };
  for (let i = 0; i <= lastIdx; i++) {
    const s = getSyl(sing[i], line);
    if (s) {
      if (!cur.endsWith('-')) close();
      cur += s.text + (s.syllabic === 'begin' || s.syllabic === 'middle' ? '-' : '');
      holding = !!s.extend;
      sung = true;
      if (s.syllabic === 'single' || s.syllabic === 'end') close();
      continue;
    }
    // a note without its own syllable, straight after a sung one (no rest between) is a melisma: hold "_"
    const prev = sing[i - 1];
    const tied = prev && sing[i].start - (prev.start + prev.dur) < 1e-3;
    if (holding || (tied && sung)) { holding = true; if (cur.endsWith('-')) cur += '_-'; else words.push('_'); continue; }
    close();
    words.push('*');
    sung = false;
  }
  close();
  return words.join(' ');
}

/** Line meanings: stored ones, or a guess (two lines in different languages = one verse in two languages; otherwise one line per verse). */
export function lyricLineInfo(score: Score, notes: Note[]): LyricLineInfo[] {
  const count = lineCount(notes);
  const stored = score.lyricLines ?? [];
  if (stored.length >= count) return stored.slice(0, Math.max(count, stored.length));
  const sing = singableNotes(notes);
  const langs = Array.from({ length: count }, (_, l) => detectLang(sing.map((n) => getSyl(n, l)?.text ?? '').join(' ')));
  const out: LyricLineInfo[] = stored.slice();
  if (!stored.length && count === 2 && langs[0] !== langs[1]) return [{ verse: 1, lang: langs[0] }, { verse: 1, lang: langs[1] }];
  // pairs of lines alternating vi/en (vi1, en1, vi2, en2) = bilingual verses
  const alternating = count >= 4 && count % 2 === 0 && langs.every((l, i) => l === langs[i % 2]) && langs[0] !== langs[1];
  for (let l = stored.length; l < count; l++) out.push({ verse: alternating ? Math.floor(l / 2) + 1 : l + 1, lang: langs[l] });
  return out;
}

export function verseCount(info: LyricLineInfo[]): number {
  return new Set(info.map((i) => i.verse)).size;
}

/** Lines shown for the k-th time through the song: the lines of verse k (Vietnamese first, then English, then others). */
export function linesForPass(info: LyricLineInfo[], pass: number): number[] {
  const verses = [...new Set(info.map((i) => i.verse))].sort((a, b) => a - b);
  if (!verses.length) return [];
  const v = verses[pass % verses.length];
  const order = { vi: 0, en: 1, other: 2 } as const;
  return info.map((x, i) => ({ x, i })).filter(({ x }) => x.verse === v).sort((a, b) => order[a.x.lang] - order[b.x.lang] || a.i - b.i).map(({ i }) => i);
}

/** A note whose lyric lines are replaced by the chosen source lines (renumbered 0, 1, …). */
export function withLines<T extends Note>(n: T, lines: number[]): T {
  const out = { ...n };
  delete out.lyric; delete out.lyricSyllabic; delete out.lyricExtend; delete out.moreLyrics;
  lines.forEach((src, dst) => { const s = getSyl(n, src); if (s) setSyl(out, dst, { ...s }); });
  return out;
}

/** Renumber lyric lines so the used ones are 0, 1, 2 … (a file may number its lines 1, 3, 5). */
export function compactLyricLines(notes: Note[]) {
  const used = new Set<number>();
  const max = lineCount(notes);
  for (const n of notes) for (let l = 0; l < max; l++) if (getSyl(n, l)) used.add(l);
  const order = [...used].sort((a, b) => a - b);
  if (order.every((l, i) => l === i)) return;
  for (const n of notes) {
    const syls = order.map((l) => getSyl(n, l));
    for (let l = 0; l < max; l++) setSyl(n, l, null);
    syls.forEach((s, i) => s && setSyl(n, i, s));
  }
}
