import { useEffect, useMemo, useState } from 'react';
import { t, lang, localizeScore } from './i18n';
import type { Note, Score } from '../core/model';
import { scoreToMusicXML } from '../core/musicxml-write';
import { midiName } from '../core/theory';
import { INSTRUMENTS } from '../arrange/instruments';
import { ScoreView } from './ScoreView';
import { Card, Empty } from './common';
import { SheetPages, originalSheet } from './SheetPages';
import type { FileMeta } from '../storage/db';
import { itemPdf } from '../export/pdf';
import { download, safeName } from '../export/exporters';

const DURS: [number, string][] = [[4, 'whole'], [3, 'dotted half'], [2, 'half'], [1.5, 'dotted quarter'], [1, 'quarter'], [0.75, 'dotted 8th'], [2 / 3, 'quarter in a triplet'], [0.5, 'eighth'], [1 / 3, 'eighth in a triplet'], [0.25, '16th'], [1 / 6, '16th in a triplet'], [0.125, '32nd']];

const CHECK_TEXT: Record<string, string> = {
  overfull: 'Too many beats: a note, dot or rest was probably misread.',
  underfull: 'Too few beats: a note, dot or rest may be missing.',
  range: 'A note is far outside the usual range.',
};

export function ScoreTab({ score: arrScore, positionQ, onChange: onArrChange, mobile, initialPart, source, onSourceChange, onRearrange, files = [], sourceFileName, getFile }: {
  score: Score | null; positionQ: number | null; onChange: (s: Score, what: string) => void; mobile: boolean; initialPart?: string;
  source?: Score | null; onSourceChange?: (s: Score) => void; onRearrange?: (() => void) | null;
  files?: FileMeta[]; sourceFileName?: string; getFile?: (f: FileMeta) => Promise<Blob | null>;
}) {
  const [which, setWhich] = useState<'arr' | 'src'>(arrScore ? 'arr' : 'src');
  const [srcEdited, setSrcEdited] = useState(false);
  const onSrc = which === 'src' || !arrScore;
  const score = onSrc ? source ?? null : arrScore;
  const onChange = (s: Score, what: string) => { if (onSrc) { onSourceChange?.(s); setSrcEdited(true); } else onArrChange(s, what); };
  const [view, setView] = useState<string>(initialPart ?? 'full');
  const [concert, setConcert] = useState(false);
  const [zoom, setZoom] = useState(mobile ? 0.6 : 0.85);
  const [editOpen, setEditOpen] = useState(false);
  const [editBar, setEditBar] = useState(0);
  const [beside, setBeside] = useState(!mobile);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [printing, setPrinting] = useState<null | 'current' | 'all'>(null);
  useEffect(() => { if (initialPart) setView(initialPart); }, [initialPart]);
  const xml = useMemo(() => {
    if (!score) return '';
    const ls = localizeScore(score);
    return view === 'full' ? scoreToMusicXML(ls, { concertPitch: concert, markChecks: onSrc }) : scoreToMusicXML(ls, { partIds: [view], markChecks: onSrc });
  }, [score, view, concert, lang, onSrc]);
  useEffect(() => { if (view !== 'full' && score && !score.parts.some((p) => p.id === view)) setView('full'); }, [score, view]);
  if (!score) return <Empty>{t('Generate an arrangement (Arrange tab) to see the conductor score and individual parts.')}</Empty>;
  const part = score.parts.find((p) => p.id === view);
  const sheet = onSrc && getFile ? originalSheet(files, sourceFileName) : undefined;
  const toCheck = onSrc ? score.measures.map((m, i) => ({ m, i })).filter(({ m }) => m.check?.length) : [];
  const confirmBar = (i: number) => onChange({ ...score, measures: score.measures.map((m, k) => { if (k !== i) return m; const { check: _done, ...rest } = m; return rest; }) }, 'confirm');
  const savePdf = async () => {
    setPdfBusy(true);
    try { download(await itemPdf(score, 'full'), `${safeName(score.title)}.pdf`, 'application/pdf'); } finally { setPdfBusy(false); }
  };
  return (
    <div className="score-tab">
      <div className="toolbar">
        {source && arrScore && <select value={which} onChange={(e) => { setWhich(e.target.value as 'arr' | 'src'); setView('full'); }} aria-label={t('Which score')}>
          <option value="arr">{t('Arrangement')}</option><option value="src">{t('Original (read from the file) – to correct wrong notes')}</option>
        </select>}
        <select value={view} onChange={(e) => setView(e.target.value)} aria-label={t('Score or part')}>
          <option value="full">{t('Full conductor score')}</option>
          {score.parts.map((p) => <option key={p.id} value={p.id}>{t('Part: {n}', { n: t(p.name) })}</option>)}
        </select>
        {view === 'full' && <label className="check"><input type="checkbox" checked={concert} onChange={(e) => setConcert(e.target.checked)} /> {t('Concert pitch')}</label>}
        <label className="zoom">{t('Zoom')} <input type="range" min={0.4} max={1.6} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
        <button className="btn" onClick={() => setEditOpen((x) => !x)}>{editOpen ? t('Close editor') : t('Edit notes')}</button>
        <button className="btn" onClick={() => setPrinting('current')}>{t('Print / PDF')}</button>
        <button className="btn" onClick={() => setPrinting('all')}>{t('All parts PDF')}</button>
      </div>
      {onSrc && <p className="note small">{t('You are looking at the original as it was read from the file. Compare it with the printed page and correct wrong notes with "Edit notes"; then press "Arrange again".')}
        {srcEdited && onRearrange && <> <button className="btn small primary" onClick={() => { onRearrange(); setSrcEdited(false); }}>{t('Arrange again')}</button></>}</p>}
      {onSrc && <Card title={toCheck.length ? t('{n} measure(s) still to compare with the original', { n: toCheck.length }) : t('No measures are marked for checking')} className="check-card">
        {toCheck.length > 0 && <>
          <p className="muted small">{t('These measures are red in the score. The reader was not sure of them and nothing was changed by guessing. Compare each with the original, correct it if needed, then confirm it.')}</p>
          <ul className="check-list">{toCheck.map(({ m, i }) => (
            <li key={i}><strong>{t('Measure')} {m.number}</strong> <span className="small">{m.check!.map((c) => t(CHECK_TEXT[c] ?? 'The reader had trouble here.')).join(' ')}</span>
              <button className="btn small" onClick={() => { setEditBar(i); setEditOpen(true); }}>{t('Edit notes')}</button>
              <button className="btn small ghost" onClick={() => confirmBar(i)}>{t('Checked, it is correct')}</button></li>))}</ul>
        </>}
        <div className="row wrap">
          {sheet && <button className="btn" onClick={() => setBeside((x) => !x)}>{beside ? t('Hide the original page') : t('Show the original page beside the score')}</button>}
          <button className="btn" disabled={pdfBusy} onClick={savePdf}>{pdfBusy ? t('Making the PDF…') : t('Download this score (PDF)')}</button>
        </div>
      </Card>}
      {part && <p className="muted small part-info">{t(INSTRUMENTS[part.instrumentId]?.name ?? '')}{INSTRUMENTS[part.instrumentId]?.transpose ? ` · ${INSTRUMENTS[part.instrumentId].transpose % 12 === 0 ? t('written one octave above sounding pitch') : t('written transposed (+{n} semitones)', { n: INSTRUMENTS[part.instrumentId].transpose })}` : ''} · {t(INSTRUMENTS[part.instrumentId]?.technique ?? '')}</p>}
      {editOpen && <NoteEditor key={editBar} startAt={editBar} score={score} partId={part?.id} onChange={onChange} />}
      <div className={sheet && beside ? 'side-by-side' : ''}>
        {sheet && beside && <SheetPages file={sheet} zoom={zoom} getFile={getFile!} />}
        <ScoreView xml={xml} zoom={zoom} positionQ={onSrc ? null : positionQ} compact={mobile} />
      </div>
      {printing && <PrintScores score={score} mode={printing} current={view} concert={concert} onDone={() => setPrinting(null)} />}
    </div>
  );
}

function PrintScores({ score, mode, current, concert, onDone }: { score: Score; mode: 'current' | 'all'; current: string; concert: boolean; onDone: () => void }) {
  const items = mode === 'all' ? ['full', ...score.parts.map((p) => p.id)] : [current];
  const [ready, setReady] = useState(0);
  useEffect(() => {
    if (ready >= items.length) {
      const t = setTimeout(() => { window.print(); onDone(); }, 300);
      return () => clearTimeout(t);
    }
  }, [ready, items.length, onDone]);
  return (
    <div className="print-area">
      <div className="print-overlay no-print">{t('Preparing {n} page set(s) for printing… ({r}/{n})', { n: items.length, r: ready })}</div>
      {items.map((id) => (
        <div key={id} className="print-page">
          <ScoreView xml={id === 'full' ? scoreToMusicXML(localizeScore(score), { concertPitch: concert }) : scoreToMusicXML(localizeScore(score), { partIds: [id] })} zoom={0.75} onReady={() => setReady((r) => r + 1)} />
        </div>
      ))}
    </div>
  );
}

/** Measure-based note editor. Edits change the shared model, so the conductor score and the part update together. */
function NoteEditor({ score, partId, onChange, startAt = 0 }: { startAt?: number; score: Score; partId?: string; onChange: (s: Score, what: string) => void }) {
  const [pid, setPid] = useState(partId ?? score.parts[0]?.id);
  const [mi, setMi] = useState(startAt);
  useEffect(() => { if (partId) setPid(partId); }, [partId]);
  const p = score.parts.find((x) => x.id === pid) ?? score.parts[0];
  const m = score.measures[mi];
  if (!p || !m) return null;
  const inst = INSTRUMENTS[p.instrumentId];
  const inMeasure = p.notes.map((n, i) => ({ n, i })).filter(({ n }) => n.start >= m.start - 1e-6 && n.start < m.start + m.length - 1e-6);
  const commit = (mut: (notes: Note[]) => void, what: string) => {
    const s: Score = { ...score, parts: score.parts.map((x) => (x.id === p.id ? { ...x, notes: x.notes.map((n) => ({ ...n })) } : x)) };
    const target = s.parts.find((x) => x.id === p.id)!;
    mut(target.notes);
    target.notes.sort((a, b) => a.start - b.start);
    onChange(s, what);
  };
  const isDrum = inst?.family === 'drums' || inst?.family === 'percussion';
  return (
    <Card title={t('Note editor')} className="editor">
      <div className="row wrap">
        <select value={p.id} onChange={(e) => setPid(e.target.value)} aria-label={t('Part')}>{score.parts.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</select>
        <button className="btn small" onClick={() => setMi(Math.max(0, mi - 1))} aria-label={t('Previous measure')}>◀</button>
        <label>{t('Measure')} <input type="number" min={score.measures[0].number} max={score.measures[score.measures.length - 1].number} value={m.number}
          onChange={(e) => { const k = score.measures.findIndex((x) => x.number === Number(e.target.value)); if (k >= 0) setMi(k); }} /></label>
        <button className="btn small" onClick={() => setMi(Math.min(score.measures.length - 1, mi + 1))} aria-label={t('Next measure')}>▶</button>
      </div>
      {inMeasure.length === 0 && <p className="muted">{t('Rest (no notes) in this measure.')}</p>}
      <table className="tbl edit-tbl">
        <thead><tr><th>{t('Beat')}</th><th>{isDrum ? t('Sound') : t('Pitch (concert)')}</th><th>{t('Duration')}</th><th></th></tr></thead>
        <tbody>{inMeasure.map(({ n, i }) => (
          <tr key={i}>
            <td>{Math.round(((n.start - m.start) / (4 / score.beatType)) * 100) / 100 + 1}</td>
            <td>{isDrum ? n.drum : <>
              <button className="btn small" onClick={() => commit((ns) => { ns[i].midi = (ns[i].midi as number) - 1; }, 'pitch')} aria-label={t('Down a semitone')}>−</button>
              <span className="pitch">{midiName(n.midi as number, score.keyFifths)}</span>
              <button className="btn small" onClick={() => commit((ns) => { ns[i].midi = (ns[i].midi as number) + 1; }, 'pitch')} aria-label={t('Up a semitone')}>+</button>
              <button className="btn small ghost" onClick={() => commit((ns) => { ns[i].midi = (ns[i].midi as number) - 12; }, 'octave')}>8vb</button>
              <button className="btn small ghost" onClick={() => commit((ns) => { ns[i].midi = (ns[i].midi as number) + 12; }, 'octave')}>8va</button>
              {inst && ((n.midi as number) < inst.full[0] || (n.midi as number) > inst.full[1]) && <span className="bad small"> {t('out of range')}</span>}
            </>}</td>
            <td><select value={n.dur} onChange={(e) => commit((ns) => { ns[i].dur = Number(e.target.value); }, 'duration')}>
              {DURS.some(([d]) => Math.abs(d - n.dur) < 1e-6) ? null : <option value={n.dur}>{n.dur} q</option>}
              {DURS.map(([d, l]) => <option key={d} value={d}>{t(l)}</option>)}
            </select></td>
            <td><button className="btn small ghost" onClick={() => commit((ns) => { ns.splice(i, 1); }, 'delete')} aria-label={t('Delete note')}>{t('Delete')}</button></td>
          </tr>
        ))}</tbody>
      </table>
      {!isDrum && <button className="btn small" onClick={() => commit((ns) => {
        const last = inMeasure[inMeasure.length - 1]?.n;
        const start = last ? Math.min(m.start + m.length - 0.5, last.start + last.dur) : m.start;
        ns.push({ start, dur: Math.min(1, m.start + m.length - start), midi: last?.midi ?? Math.round((inst.comfortable[0] + inst.comfortable[1]) / 2), staff: 1 });
      }, 'add')}>{t('+ Add note')}</button>}
      <p className="muted small">{t('Changes update the conductor score and this part together, and are saved and synced.')}</p>
    </Card>
  );
}
