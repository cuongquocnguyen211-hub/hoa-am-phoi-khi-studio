import { useMemo, useState } from 'react';
import { t } from './i18n';
import type { Score } from '../core/model';
import { bandGuide, bandGuideMarkdown } from '../arrange/band-guide';
import { bookPdf, itemPdf, partsZip, pdfItems } from '../export/pdf';
import { download, safeName } from '../export/exporters';
import { Badge, Card, Empty } from './common';

const MOOD_TONE: Record<string, 'neutral' | 'good' | 'warn' | 'bad' | 'accent'> = { STILL: 'accent', GENTLE: 'good', BUILD: 'warn', STRONG: 'bad', CLIMAX: 'bad', ENDING: 'neutral' };

/** One page for the worship band: the leader's guide and the PDF downloads (one file, or one file per instrument). */
export function BandView({ score, hasSource, busy, onArrangeNow, onRearrange, onOpenLyrics }: {
  score: Score | null; hasSource: boolean; busy: boolean; onArrangeNow: () => void; onRearrange: (() => void) | null; onOpenLyrics: () => void;
}) {
  const [cue, setCue] = useState(true);
  const [work, setWork] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const guide = useMemo(() => (score ? bandGuide(score) : null), [score]);
  if (!score || !guide) {
    return hasSource ? (
      <Card title={t('Arrange for the worship band')}>
        <p>{t('One press makes simple, clear parts for vocal, keys, acoustic and electric guitar, bass, drums and pad, with the lyrics and plain-language cues for soft, building and strong moments.')}</p>
        <button className="btn primary big" disabled={busy} onClick={onArrangeNow}>{busy ? t('Arranging…') : t('Arrange for the band now')}</button>
      </Card>
    ) : <Empty>{t('Upload a sheet music PDF on the Project page first.')}</Empty>;
  }
  const base = safeName(score.title);
  const run = async (label: string, fn: (p: (d: number, n: number) => void) => Promise<void>) => {
    setErr(null);
    setWork(label);
    try { await fn((d, n) => setWork(`${label} ${d}/${n}`)); } catch (e) { console.error(e); setErr(t('PDF failed: {e}', { e: (e as Error).message })); } finally { setWork(null); }
  };
  const items = pdfItems(score);
  return (
    <div className="grid band-view">
      <Card title={t('Download sheet music (PDF)')}>
        <label className="check"><input type="checkbox" checked={cue} onChange={(e) => setCue(e.target.checked)} /> {t('Print the melody with lyrics above every instrument part')}</label>
        <div className="btn-col">
          <button className="btn primary big" disabled={!!work} onClick={() => run(t('Making the PDF…'), async (p) => download(await bookPdf(score, cue, p), `${base}_${safeName(t('Band book'))}.pdf`, 'application/pdf'))}>
            {t('One PDF file: guide + lyrics + full score + all parts')}
          </button>
          <button className="btn big" disabled={!!work} onClick={() => run(t('Making the PDFs…'), async (p) => download(await partsZip(score, cue, p), `${base}_${safeName(t('PDF parts'))}.zip`, 'application/zip'))}>
            {t('Separate PDF for each instrument (ZIP)')}
          </button>
        </div>
        {work && <div className="note small">{work}</div>}
        {err && <div className="error small">{err}</div>}
        <h4>{t('Single files')}</h4>
        <ul className="part-dl">{items.map((it) => (
          <li key={it.id}><span>{it.label}</span>
            <button className="btn small" disabled={!!work} onClick={() => run(it.label, async () => download(await itemPdf(score, it.id, cue), it.file, 'application/pdf'))}>PDF</button>
          </li>
        ))}</ul>
        <div className="row wrap">
          <button className="btn small" onClick={() => download(bandGuideMarkdown(guide, t), `${base}_${safeName(t('Band guide'))}.md`, 'text/markdown')}>{t('Guide as text (.md)')}</button>
          <button className="btn small" onClick={onOpenLyrics}>{t('Check or type the lyrics (Vietnamese / English)')}</button>
          {onRearrange && <button className="btn small" disabled={busy} onClick={onRearrange}>{t('Arrange again with the corrected notes and lyrics')}</button>}
        </div>
      </Card>
      <Card title={`${t("Band leader's guide")} · ${guide.title}`}>
        <p className="muted small">{t(guide.facts)}</p>
        <ol className="guide">{guide.rows.map((r) => (
          <li key={r.letter}>
            <div className="guide-h">
              <span className="rehearsal">{r.letter}</span>
              <strong>{t(r.label)}</strong>
              <span className="muted small">{t(r.bars)} · {r.time}</span>
              <span className="dots" aria-label={t('Level {n} of 5', { n: r.level })}>{'●'.repeat(r.level)}{'○'.repeat(5 - r.level)}</span>
              <Badge tone={MOOD_TONE[r.mood]}>{t(r.mood)}</Badge>
            </div>
            <p className="guide-cue"><strong>{t('Leader')}:</strong> {t(r.cue)}</p>
            <ul className="guide-players">{r.players.map((p) => <li key={p.name}><strong>{t(p.name)}:</strong> {t(p.action)}</li>)}</ul>
            {r.resting.length > 0 && <p className="muted small">{t('Resting')}: {r.resting.map((x) => t(x)).join(', ')}</p>}
            <p className="muted small chord-line">{t('Chords')}: {r.chords}</p>
          </li>
        ))}</ol>
        <h4>{t('How to read the parts')}</h4>
        <ul className="muted small">{guide.howTo.map((h) => <li key={h}>{t(h)}</li>)}</ul>
      </Card>
    </div>
  );
}
