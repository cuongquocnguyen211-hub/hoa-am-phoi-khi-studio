// Exact lyrics from the PDF's own text. A PDF exported from a notation program
// (MuseScore, Finale, Sibelius, Dorico, Encore…) stores every lyric syllable as
// real text, with correct Vietnamese letters. The notes are still read by OMR,
// but the syllables OMR recognized from the picture are replaced by the
// closest syllables of the PDF text, in order. A scanned PDF has no text layer;
// then nothing changes and the user types or pastes the lyrics instead.

import type { Note, Score } from '../core/model';
import { en } from '../ui/i18n';
import { doubtfulSyllable, legacyEncoding, toUnicode } from '../core/viet';
import { detectLang, getSyl, lyricLineInfo, lineCount, setSyl, singableNotes } from '../core/lyrics';

export interface TextItem { str: string; x: number; y: number; h: number; page: number }
export interface PdfToken { text: string; syllabic: 'single' | 'begin' | 'middle' | 'end'; row: number }

/** Read the text items of every page (pdf.js loaded on demand). */
export async function readPdfText(data: ArrayBuffer): Promise<TextItem[]> {
  const pdfjs: any = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false }).promise;
  const out: TextItem[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    for (const it of tc.items as any[]) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      out.push({ str: it.str.normalize('NFC'), x: it.transform[4], y: it.transform[5], h: Math.abs(it.transform[3]) || it.height || 10, page: p });
    }
  }
  // sheets typed in VNI or TCVN3 fonts: turn the stored characters into real Vietnamese letters
  const enc = legacyEncoding(out.map((i) => i.str).join(' '));
  if (enc) out.forEach((i) => { i.str = toUnicode(i.str, enc); });
  return out;
}

/** Group items into text rows (same page, same baseline), top to bottom, left to right. */
export function textRows(items: TextItem[]): TextItem[][] {
  const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const rows: TextItem[][] = [];
  for (const it of sorted) {
    const r = rows[rows.length - 1];
    if (r && r[0].page === it.page && Math.abs(r[0].y - it.y) <= Math.max(1.5, it.h * 0.25)) r.push(it);
    else rows.push([it]);
  }
  rows.forEach((r) => r.sort((a, b) => a.x - b.x));
  return rows;
}

/** Syllable tokens of all rows; a "-" between two syllables joins them into one word. */
export function rowTokens(rows: TextItem[][]): PdfToken[] {
  const out: PdfToken[] = [];
  rows.forEach((r, ri) => {
    let joinNext = false;
    for (const it of r) {
      const parts = it.str.split(/\s+/).filter(Boolean);
      for (const raw of parts) {
        if (/^[-–‐_]+$/.test(raw)) { joinNext = true; const prev = out[out.length - 1]; if (prev && prev.row === ri) prev.syllabic = prev.syllabic === 'single' ? 'begin' : prev.syllabic === 'end' ? 'middle' : prev.syllabic; continue; }
        const endsHyphen = /[-–‐]$/.test(raw);
        const text = raw.replace(/[-–‐_]+$/, '');
        if (!text) continue;
        const syllabic: PdfToken['syllabic'] = joinNext ? (endsHyphen ? 'middle' : 'end') : endsHyphen ? 'begin' : 'single';
        out.push({ text, syllabic, row: ri });
        joinNext = endsHyphen;
      }
    }
  });
  return out;
}

export const baseLetters = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function ratio(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/**
 * Align the recognized syllables (in note order) with the PDF syllables.
 * Skipping PDF text is cheap (it may be another verse, a title or chord
 * names); dropping a recognized syllable costs more. Returns, for every
 * recognized syllable, the index of its PDF token or -1.
 */
export function alignSyllables(ocr: string[], pdf: string[]): number[] {
  const A = ocr.map(baseLetters), B = pdf.map(baseLetters);
  const m = A.length, n = B.length;
  const SKIP_B = -0.04, SKIP_A = -0.7;
  const score = new Float64Array((m + 1) * (n + 1));
  const from = new Uint8Array((m + 1) * (n + 1)); // 1 diag, 2 up (skip A), 3 left (skip B)
  const at = (i: number, j: number) => i * (n + 1) + j;
  for (let j = 1; j <= n; j++) { score[at(0, j)] = 0; from[at(0, j)] = 3; } // free start anywhere in the PDF
  for (let i = 1; i <= m; i++) { score[at(i, 0)] = score[at(i - 1, 0)] + SKIP_A; from[at(i, 0)] = 2; }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const r = ratio(A[i - 1], B[j - 1]);
      const diag = score[at(i - 1, j - 1)] + (r >= 0.6 ? 2 * r - 0.6 : -1.2);
      const up = score[at(i - 1, j)] + SKIP_A;
      const left = score[at(i, j - 1)] + SKIP_B;
      let best = diag, f = 1;
      if (up > best) { best = up; f = 2; }
      if (left > best) { best = left; f = 3; }
      score[at(i, j)] = best; from[at(i, j)] = f;
    }
  }
  // free end: best j in the last row
  let j = 0;
  for (let k = 1; k <= n; k++) if (score[at(m, k)] > score[at(m, j)]) j = k;
  const res = new Array(m).fill(-1);
  let i = m;
  while (i > 0 && j >= 0) {
    const f = from[at(i, j)];
    if (j === 0 || f === 2) { i--; continue; }
    if (f === 1) { if (ratio(A[i - 1], B[j - 1]) >= 0.6) res[i - 1] = j - 1; i--; j--; continue; }
    j--;
  }
  return res;
}

export interface LyricFixReport { line: number; checked: number; changed: number; added: number; unmatched: number; examples: string[] }

/** Replace recognized syllables with the PDF's exact text, line by line. */
export function fixLyricsFromPdf(melody: Note[], tokens: PdfToken[]): LyricFixReport[] {
  const sing = singableNotes(melody);
  const reports: LyricFixReport[] = [];
  for (let l = 0; l < lineCount(sing); l++) {
    const carriers = sing.filter((n) => getSyl(n, l));
    const ocr = carriers.map((n) => getSyl(n, l)!.text);
    const map = alignSyllables(ocr, tokens.map((t) => t.text));
    let changed = 0, unmatched = 0, added = 0;
    const examples: string[] = [];
    carriers.forEach((n, k) => {
      const ti = map[k];
      if (ti < 0) { unmatched++; return; }
      const old = getSyl(n, l)!;
      const tk = tokens[ti];
      if (old.text !== tk.text || old.syllabic !== tk.syllabic) {
        changed++;
        if (examples.length < 6 && old.text !== tk.text) examples.push(`${old.text} → ${tk.text}`);
        setSyl(n, l, { text: tk.text, syllabic: tk.syllabic, extend: old.extend });
      }
    });
    // Between two matched syllables of the same printed row: when the PDF has exactly as many
    // syllables left as there are notes left, each belongs to one note. Otherwise nothing is guessed.
    const idx = new Map(carriers.map((n, k) => [n, map[k]]));
    const anchors = sing.map((n, i) => ({ i, t: idx.get(n) ?? -1 })).filter((a) => a.t >= 0);
    for (let k = 1; k < anchors.length; k++) {
      const a = anchors[k - 1], b = anchors[k];
      const row = tokens[a.t].row;
      const between = sing.slice(a.i + 1, b.i);
      if (b.t <= a.t + 1 || tokens[b.t].row !== row || !between.length) continue;
      const left = tokens.slice(a.t + 1, b.t);
      const worded = between.filter((n) => getSyl(n, l));
      const target = left.length === worded.length ? worded : left.length === between.length ? between : null;
      target?.forEach((n, j) => {
        const old = getSyl(n, l);
        if (old) { unmatched--; changed++; } else added++;
        if (old && examples.length < 6) examples.push(`${old.text} → ${left[j].text}`);
        setSyl(n, l, { text: left[j].text, syllabic: left[j].syllabic });
      });
    }
    reports.push({ line: l, checked: carriers.length, changed, added, unmatched, examples });
  }
  return reports;
}

/** Syllables that look misread, with their note: to be compared with the printed page, never corrected silently. */
export function doubtfulLyrics(melody: Note[], line: number): { note: Note; text: string }[] {
  const sing = singableNotes(melody).filter((n) => getSyl(n, line));
  const lang = detectLang(sing.map((n) => getSyl(n, line)!.text).join(' '));
  return sing.filter((n) => doubtfulSyllable(getSyl(n, line)!.text, lang)).map((note) => ({ note, text: getSyl(note, line)!.text }));
}

/** Rows that look like lyrics (several short words), as plain text the user can copy. */
export function lyricLikeText(rows: TextItem[][]): string {
  return rows
    .map((r) => r.map((i) => i.str).join(' ').replace(/\s*[-–‐]\s*/g, '-').replace(/\s+/g, ' ').trim())
    .filter((s) => s.split(' ').length >= 3 && !/^[A-G][#b]?(m|maj|sus|dim|aug|add|\d|\/)*(\s+[A-G][#b]?(m|maj|sus|dim|aug|add|\d|\/)*)*$/.test(s))
    .join('\n');
}

/**
 * Straight after reading a PDF: put the PDF's own words in place of the words
 * recognized from the picture. Returns a sentence for the import notes, or null
 * when the PDF is a scan (no text inside) or the notes carry no words.
 */
export async function useExactPdfWords(score: Score, melody: Note[], data: ArrayBuffer): Promise<string | null> {
  if (!lineCount(melody)) return null;
  const tokens = rowTokens(textRows(await readPdfText(data)));
  if (tokens.length < 4) return null;
  const rep = fixLyricsFromPdf(melody, tokens);
  const checked = rep.reduce((a, r) => a + r.checked, 0);
  const matched = checked - rep.reduce((a, r) => a + r.unmatched, 0);
  if (!matched) return null;
  score.lyricLines = lyricLineInfo(score, melody);
  return en('Lyrics were taken from the text inside the PDF: {m} of {n} syllables matched, {a} missing syllable(s) added. Check the others by eye.', { m: matched, n: checked, a: rep.reduce((x, r) => x + r.added, 0) });
}
