import { useState } from 'react';
import { t } from './i18n';
import type { Analysis } from '../analysis/analyze';
import type { Score } from '../core/model';
import { Badge, Card, Empty, Meter } from './common';
import { buildTimeline } from '../arrange/instructions';
import type { QCIssue } from '../arrange/qc';

export function AnalysisView({ analysis, score }: { analysis: Analysis | null; score: Score | null }) {
  if (!analysis || !score) return <Empty>{t('Upload or open a score (MusicXML, MIDI) to see the analysis.')}</Empty>;
  const a = analysis;
  return (
    <div className="grid">
      <Card title={t('Key, meter, tempo')}>
        <dl className="facts">
          <dt>{t('Key')}</dt><dd>{a.key.name} <Badge tone={a.key.confidence > 0.7 ? 'good' : 'warn'}>{t('confidence {n}%', { n: Math.round(a.key.confidence * 100) })}</Badge></dd>
          <dt>{t('Alternatives')}</dt><dd>{a.key.alternatives.join(', ')}</dd>
          <dt>{t('Meter')}</dt><dd>{a.meter.description}</dd>
          <dt>{t('Tempo')}</dt><dd>{a.tempo.description}</dd>
          <dt>{t('Form')}</dt><dd><strong>{a.form}</strong> {t('({n} phrases)', { n: a.phrases.length })}</dd>
          <dt>{t('Melody')}</dt><dd>{a.melody.rangeText}</dd>
        </dl>
        <h4>{t('Evidence (observations)')}</h4>
        <ul className="evidence">{a.key.evidence.concat(a.melody.text).map((e, i) => <li key={i}>{e}</li>)}</ul>
      </Card>
      {a.uncertainties.length > 0 && (
        <Card title={t('Uncertain or missing information')} className="warn-card">
          <ul>{a.uncertainties.map((u, i) => <li key={i}>{u}</li>)}</ul>
        </Card>
      )}
      <Card title={t('Phrases and cadences')}>
        <table className="tbl">
          <thead><tr><th>{t('Phrase')}</th><th>{t('Measures')}</th><th>{t('Label')}</th><th>{t('Cadence')}</th></tr></thead>
          <tbody>{a.phrases.map((p) => (
            <tr key={p.index}><td>{p.index + 1}</td><td>{score.measures[p.measureFrom]?.number}–{score.measures[p.measureTo]?.number}</td><td><strong>{p.label}</strong></td>
              <td><Badge tone={p.cadence?.type === 'PAC' ? 'good' : p.cadence?.type === 'HC' ? 'accent' : 'neutral'}>{p.cadence?.type}</Badge> <span className="muted">{p.cadence?.description}</span></td></tr>
          ))}</tbody>
        </table>
      </Card>
      <Card title={t('Harmony')}>
        <ul className="evidence">{a.harmonyFindings.map((h, i) => <li key={i}>{h}</li>)}</ul>
        <div className="chord-grid">
          {a.harmony.map((h, i) => (
            <div key={i} className={`chord-cell ${h.source}`} title={h.note ?? ''}>
              <div className="cm">m.{h.measure}{h.beat > 1 ? `·${h.beat}` : ''}</div>
              <div className="cs">{h.symbol}{h.source === 'inferred' && (h.confidence ?? 1) < 0.45 ? '?' : ''}</div>
              <div className="cr">{h.roman}</div>
            </div>
          ))}
        </div>
        <p className="muted small">{t('Blue = notated in the file · grey = inferred from the notes (confidence shown by "?") · notes on hover explain secondary dominants and borrowed chords.')}</p>
      </Card>
    </div>
  );
}

export function EmotionView({ analysis }: { analysis: Analysis | null }) {
  const [sel, setSel] = useState(0);
  if (!analysis) return <Empty>{t('Analyse a score first.')}</Empty>;
  const e = analysis.emotion;
  const ph = e.phrases;
  const W = 640, H = 220, pad = 30;
  const x = (i: number) => pad + (ph.length <= 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (ph.length - 1));
  const y = (v: number) => H - pad - (v / 100) * (H - 2 * pad);
  const path = ph.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.intensity)}`).join(' ');
  const tension = ph.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.tension * 100)}`).join(' ');
  const cur = ph[Math.min(sel, ph.length - 1)];
  return (
    <div className="grid">
      <Card title={t('Emotional Journey Map')}>
        <svg viewBox={`0 0 ${W} ${H}`} className="journey" role="img" aria-label="Emotional intensity across phrases">
          {[0, 25, 50, 75, 100].map((v) => <line key={v} x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} className="gridline" />)}
          <path d={tension} className="tension-line" />
          <path d={path} className="journey-line" />
          {ph.map((p, i) => (
            <g key={i} onClick={() => setSel(i)} className="jp">
              <circle cx={x(i)} cy={y(p.intensity)} r={sel === i ? 9 : 6} className={sel === i ? 'sel' : ''} />
              <text x={x(i)} y={H - 8} textAnchor="middle">{i + 1}{p.label}</text>
              <text x={x(i)} y={y(p.intensity) - 12} textAnchor="middle" className="emo">{t(p.emotions[0]?.emotion ?? '')}</text>
            </g>
          ))}
        </svg>
        <div className="legend"><span className="lg-int">{t('Intensity')}</span><span className="lg-ten">{t('Harmonic/melodic tension')}</span></div>
        <p>{e.overall.summary}</p>
        <p className="muted small">{e.composerIntent}</p>
      </Card>
      {cur && (
        <Card title={t('Phrase {n} ({l})', { n: cur.phraseIndex + 1, l: cur.label })}>
          <div className="emo-tags">{cur.emotions.map((x) => <Badge key={x.emotion} tone="accent">{t(x.emotion)} {Math.round(x.score * 100)}%</Badge>)}</div>
          <p><strong>{t('Interpretation:')}</strong> {cur.interpretation}</p>
          <h4>{t('Musical evidence (observations)')}</h4>
          <ul className="evidence">{cur.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
          <p className="muted small">Valence {cur.valence} · Arousal {cur.arousal} · Tension {cur.tension} · Intensity {cur.intensity}/100</p>
        </Card>
      )}
      <Card title={t('Method')}><p className="muted small">{e.method} Observations are measured from the notes; interpretations are possibilities, not facts about the composer's intent.</p></Card>
    </div>
  );
}

export function TimelineView({ score }: { score: Score | null }) {
  if (!score) return <Empty>{t('Generate an arrangement to see its timeline.')}</Empty>;
  const rows = buildTimeline(score);
  const spq = 60 / score.tempo;
  const fmt = (q: number) => { const s = q * spq; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  return (
    <Card title={t('Arrangement timeline')}>
      <div className="timeline-wrap">
        <table className="timeline">
          <thead>
            <tr><th className="sticky">{t('Instrument')}</th>{score.sections.map((s) => (
              <th key={s.id}><div className="tl-sec"><Badge tone="accent">{s.rehearsal}</Badge> {s.label}</div><div className="muted small">m.{score.measures[s.measureFrom]?.number}–{score.measures[s.measureTo]?.number} · {fmt(s.start)}</div><Meter value={s.intensity ?? 1} /></th>
            ))}</tr>
          </thead>
          <tbody>{rows.map((r) => (
            <tr key={r.partId}><th className="sticky">{r.name}</th>{r.cells.map((c) => (
              <td key={c.sectionId} className={c.active ? `on role-${c.role.split(' ')[0].replace(/[^a-z]/gi, '')}` : 'off'}>
                <div>{c.active ? c.role : '—'}</div>{c.events.map((e, i) => <div key={i} className="tl-ev">{e}</div>)}
              </td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
    </Card>
  );
}

export function QCView({ issues, onFix }: { issues: QCIssue[] | null; onFix: (i: QCIssue) => void }) {
  if (!issues) return <Empty>{t('Generate an arrangement to run quality control.')}</Empty>;
  const counts = { error: issues.filter((i) => i.severity === 'error').length, warning: issues.filter((i) => i.severity === 'warning').length, info: issues.filter((i) => i.severity === 'info').length };
  return (
    <Card title={<>{t('Quality control')} <Badge tone={counts.error ? 'bad' : 'good'}>{t('{n} errors', { n: counts.error })}</Badge> <Badge tone={counts.warning ? 'warn' : 'good'}>{t('{n} warnings', { n: counts.warning })}</Badge></>}>
      <ul className="qc">{issues.map((i, k) => (
        <li key={k} className={`qc-${i.severity}`}>
          <div><Badge tone={i.severity === 'error' ? 'bad' : i.severity === 'warning' ? 'warn' : 'neutral'}>{i.category}</Badge> {i.partName && <strong>{i.partName}</strong>} {i.measure !== undefined && <span className="muted">m.{i.measure}</span>}</div>
          <div>{i.message}</div>
          {i.suggestion && <div className="muted small">{t('Suggestion:')} {i.suggestion}</div>}
          {i.fixable && <button className="btn small" onClick={() => onFix(i)}>{t('Fix automatically')}</button>}
        </li>
      ))}</ul>
    </Card>
  );
}
