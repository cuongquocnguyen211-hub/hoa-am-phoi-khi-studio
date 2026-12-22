import { useEffect, useMemo, useState } from 'react';
import { t } from './i18n';
import { cloneScore, measureAt, type LyricLineInfo, type Score } from '../core/model';
import { applyLyricLine, getSyl, lineCount, lyricLineInfo, lyricLineText, setSyl, singableNotes, tokenizeLyrics } from '../core/lyrics';
import { extractMelody } from '../analysis/form';
import type { FileMeta } from '../storage/db';
import { doubtfulLyrics, fixLyricsFromPdf, lyricLikeText, readPdfText, rowTokens, textRows } from '../omr/pdf-text';
import { Badge, Card, Empty } from './common';
import { ScoreView } from './ScoreView';
import { scoreToMusicXML } from '../core/musicxml-write';
import { checkLyrics } from '../core/lyric-check';

interface Line { text: string; info: LyricLineInfo }

const LANGS: [LyricLineInfo['lang'], string][] = [['vi', 'Vietnamese'], ['en', 'English'], ['other', 'Other language']];

/** Type, paste or correct the lyrics (several verses, Vietnamese and English) and see them note by note. */
export function LyricsView({ source, arranged, files, sourceFileName, getFile, onSave, onApply }: {
  source: Score | null; arranged: Score | null; files: FileMeta[]; sourceFileName?: string; getFile: (f: FileMeta) => Promise<Blob | null>;
  onSave: (s: Score) => Promise<void>; onApply: (() => void) | null;
}) {
  const melIdx = useMemo(() => (source ? extractMelody(source).partIndex : -1), [source]);
  const initial = useMemo<Line[]>(() => {
    if (!source || melIdx < 0) return [];
    const notes = source.parts[melIdx].notes;
    const info = lyricLineInfo(source, notes);
    const n = Math.max(lineCount(notes), info.length);
    return Array.from({ length: n }, (_, l) => ({ text: lyricLineText(notes, l), info: info[l] ?? { verse: l + 1, lang: 'vi' } }));
  }, [source, melIdx]);
  const [lines, setLines] = useState<Line[]>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pdfText, setPdfText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  useEffect(() => { setLines(initial); setSaved(true); }, [initial]);

  const preview = useMemo(() => {
    if (!source || melIdx < 0) return null;
    const s = cloneScore(source);
    const notes = s.parts[melIdx].notes;
    const results = lines.map((ln, l) => applyLyricLine(notes, l, ln.text));
    for (let l = lines.length; l < lineCount(notes) + 1; l++) for (const n of notes) setSyl(n, l, null);
    const sing = singableNotes(notes);
    const bars = s.measures.map((m) => {
      const ns = sing.filter((n) => n.start >= m.start - 1e-6 && n.start < m.start + m.length - 1e-6);
      return { number: m.number, cells: lines.map((_, l) => ns.map((n) => { const x = getSyl(n, l); return x ? x.text + (x.syllabic === 'begin' || x.syllabic === 'middle' ? '-' : '') + (x.extend ? '_' : '') : '·'; }).join(' ')), count: ns.length };
    }).filter((b) => b.count > 0);
    return { score: s, results, bars, total: sing.length };
  }, [source, melIdx, lines]);

  // the melody engraved with these words (redrawn shortly after typing stops)
  const xml = useMemo(() => (preview ? scoreToMusicXML(preview.score, { partIds: [preview.score.parts[melIdx].id] }) : ''), [preview, melIdx]);
  const [shownXml, setShownXml] = useState(xml);
  useEffect(() => { const h = setTimeout(() => setShownXml(xml), 700); return () => clearTimeout(h); }, [xml]);
  const check = useMemo(() => (source && arranged ? checkLyrics(source, arranged) : null), [source, arranged]);

  const doubts = useMemo(() => (preview ? lines.map((_, l) => doubtfulLyrics(preview.score.parts[melIdx].notes, l)) : []), [preview, lines, melIdx]);
  const doubtCount = doubts.reduce((a, d) => a + d.length, 0);

  if (!source) return <Empty>{t('Upload a score first.')}</Empty>;
  if (melIdx < 0 || !preview) return <Empty>{t('No melody was found in this score.')}</Empty>;

  const update = (i: number, l: Partial<Line>) => { setLines(lines.map((x, k) => (k === i ? { ...x, ...l, info: { ...x.info, ...(l.info ?? {}) } } : x))); setSaved(false); };
  const addLine = (lang: LyricLineInfo['lang']) => {
    const verses = lines.map((l) => l.info.verse);
    const sameVerseOther = lines.find((l) => l.info.lang !== lang && !lines.some((o) => o.info.verse === l.info.verse && o.info.lang === lang));
    const verse = sameVerseOther ? sameVerseOther.info.verse : (verses.length ? Math.max(...verses) + 1 : 1);
    setLines([...lines, { text: '', info: { verse, lang } }]);
    setSaved(false);
  };
  const save = async () => {
    const over = preview.results.findIndex((r) => r.extra.length);
    if (over >= 0) {
      // saving now would lose these words
      setMsg(t('Not saved: line {n} has more words than notes, so its last words would be lost ({w}). Join syllables sung on one note with "~", remove an extra "_" or "*", or add the missing notes in Score & Parts.', { n: over + 1, w: preview.results[over].extra.slice(0, 8).join(' ') }));
      return;
    }
    const s = preview.score;
    s.lyricLines = lines.map((l) => l.info);
    await onSave(s);
    setSaved(true);
    setMsg(t('Lyrics saved. Press "Arrange again" so the band sheets get the new lyrics.'));
  };
  const pdfFiles = files.filter((f) => f.kind === 'pdf');
  const pdf = pdfFiles.find((f) => sourceFileName && sourceFileName.startsWith(f.name.replace(/\.pdf$/i, ''))) ?? pdfFiles[0];
  const fromPdf = async () => {
    if (!pdf) return;
    setBusy(true); setMsg(null); setPdfText(null);
    try {
      const blob = await getFile(pdf);
      if (!blob) throw new Error(t('File is not on this device yet. Sign in and sync to download it.'));
      const items = await readPdfText(await blob.arrayBuffer());
      const rows = textRows(items);
      const tokens = rowTokens(rows);
      if (tokens.length < 4) { setMsg(t('This PDF has no text inside (it is a scanned picture), so the lyrics cannot be copied from it. Type or paste the lyrics below.')); return; }
      setPdfText(lyricLikeText(rows));
      const s = cloneScore(source);
      const notes = s.parts[melIdx].notes;
      if (!lineCount(notes)) { setMsg(t('The notes have no lyrics yet. Copy the lyric lines from the PDF text below into the boxes.')); return; }
      const rep = fixLyricsFromPdf(notes, tokens);
      s.lyricLines = lyricLineInfo(s, notes);
      await onSave(s);
      const changed = rep.reduce((a, r) => a + r.changed + r.added, 0);
      const unmatched = rep.reduce((a, r) => a + r.unmatched, 0);
      const ex = rep.flatMap((r) => r.examples).slice(0, 6).join(', ');
      setMsg(t('Lyrics compared with the text inside the PDF: {c} syllable(s) corrected, {u} could not be matched (check those by eye).', { c: changed, u: unmatched }) + (ex ? ` ${ex}` : ''));
    } catch (e) { setMsg(t('Could not read the PDF text: {e}', { e: (e as Error).message })); } finally { setBusy(false); }
  };

  return (
    <div className="grid lyrics-view">
      <Card title={t('Lyrics')} actions={<Badge>{t('{n} notes to sing', { n: preview.total })}</Badge>}>
        <p className="muted small">{t('Vietnamese: one word = one note. English: join the syllables of a word with "-" (A-ma-zing). "_" holds the previous syllable over one more note; "*" leaves a note without words.')} {t('"~" puts two words on one note (nơi~đây). Verse numbers and "ĐK:" may be typed; they take no note.')}</p>
        {pdf && <div className="row wrap">
          <button className="btn" disabled={busy} onClick={fromPdf}>{busy ? t('Reading the PDF text…') : t('Take the exact lyrics from the text inside the PDF')}</button>
          <span className="muted small">{pdf.name}</span>
        </div>}
        {lines.length === 0 && <p className="muted">{t('No lyrics yet. Add a Vietnamese and/or an English line.')}</p>}
        {lines.map((ln, i) => {
          const r = preview.results[i];
          const toks = tokenizeLyrics(ln.text).length;
          return (
            <div key={i} className="lyric-line">
              <div className="row wrap">
                <strong>{t('Line {n}', { n: i + 1 })}</strong>
                <label>{t('Verse')} <select value={ln.info.verse} onChange={(e) => update(i, { info: { ...ln.info, verse: Number(e.target.value) } })}>{[1, 2, 3, 4, 5, 6].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
                <select value={ln.info.lang} onChange={(e) => update(i, { info: { ...ln.info, lang: e.target.value as LyricLineInfo['lang'] } })} aria-label={t('Language')}>{LANGS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select>
                <button className="btn ghost small" onClick={() => { setLines(lines.filter((_, k) => k !== i)); setSaved(false); }}>{t('Remove')}</button>
                <span className={`small ${r?.extra.length ? 'bad' : 'muted'}`}>
                  {r?.extra.length ? t('{n} word(s) more than notes: {w}', { n: r.extra.length, w: r.extra.slice(0, 8).join(' ') }) : t('{a} of {b} notes have words', { a: Math.min(toks, preview.total), b: preview.total })}
                </span>
              </div>
              <textarea lang={ln.info.lang === 'vi' ? 'vi' : ln.info.lang === 'en' ? 'en' : undefined} rows={3} value={ln.text} onChange={(e) => update(i, { text: e.target.value })} spellCheck={false} />
            </div>
          );
        })}
        <div className="row wrap">
          <button className="btn" onClick={() => addLine('vi')}>{t('+ Vietnamese line')}</button>
          <button className="btn" onClick={() => addLine('en')}>{t('+ English line')}</button>
          <button className="btn primary" disabled={saved} onClick={save}>{t('Save lyrics')}</button>
          {onApply && <button className="btn" disabled={!saved} onClick={onApply}>{t('Arrange again')}</button>}
        </div>
        <p className="muted small">{t('Lines of the same verse are sung together (e.g. Vietnamese and English under the same notes). Verse 2 is used the 2nd time through the song, verse 3 the 3rd time.')}</p>
        {msg && <div className="note small">{msg}</div>}
        {pdfText && <><h4>{t('Text found inside the PDF')}</h4><textarea readOnly rows={6} value={pdfText} /></>}
      </Card>
      {doubtCount > 0 && <Card title={t('Words to compare with the original')} actions={<Badge tone="warn">{doubtCount}</Badge>}>
        <p className="muted small">{t('These do not look like correctly spelled syllables; they were probably misread. Nothing was changed by guessing: compare them with the printed page and correct them in the line.')}</p>
        <ul>{doubts.flatMap((d, l) => d.slice(0, 60).map((x, i) => <li key={`${l}-${i}`}><span className="muted">{t('Line {n}', { n: l + 1 })} · {t('m.')}{preview.score.measures[measureAt(preview.score, x.note.start)]?.number}</span> <strong>{x.text}</strong></li>))}</ul>
      </Card>}
      {check && check.syllables > 0 && <Card title={t('Check of the arranged score')} actions={<Badge tone={check.problems.length ? 'warn' : 'good'}>{check.problems.length ? t('{n} to check', { n: check.problems.length }) : t('all correct')}</Badge>}>
        {check.problems.length === 0
          ? <p>{t('All {n} syllables of the song are printed under their own notes, in {p} vocal part(s).', { n: check.syllables, p: check.parts.length })}</p>
          : <ul>{check.problems.slice(0, 20).map((p, i) => <li key={i}>{p.measure !== undefined && <span className="muted">{t('m.')}{p.measure} </span>}{t(p.message)}</li>)}</ul>}
      </Card>}
      <Card title={t('Melody with the words, as printed')}>
        <ScoreView xml={shownXml} zoom={0.8} compact />
      </Card>
      <Card title={t('Words under each note, measure by measure')}>
        <table className="tbl lyric-tbl">
          <thead><tr><th>{t('Measure')}</th>{lines.map((l, i) => <th key={i}>{t('Line {n}', { n: i + 1 })} ({t(LANGS.find((x) => x[0] === l.info.lang)![1])})</th>)}</tr></thead>
          <tbody>{preview.bars.map((b) => <tr key={b.number}><td>{b.number}</td>{b.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
        <p className="muted small">{t('"·" = a note without words. Compare with the printed page; if a word sits on the wrong note, add or remove "_" or "*" in the line above.')}</p>
      </Card>
    </div>
  );
}
