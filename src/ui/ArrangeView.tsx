import { useMemo, useState } from 'react';
import { t } from './i18n';
import type { Analysis } from '../analysis/analyze';
import { INSTRUMENT_LIST, INSTRUMENTS, SKILL_LEVELS, type SkillLevel } from '../arrange/instruments';
import { STYLE_LIST, STYLES, type StyleId } from '../arrange/styles';
import { recommendInstruments } from '../arrange/recommend';
import type { ArrangeOptions, InstrumentChoice } from '../arrange/arranger';
import type { Arrangement } from '../storage/db';
import { Badge, Card, Empty } from './common';

export function ArrangeView({ analysis, arrangements, activeId, onGenerate, onSelect, onDelete, busy }: {
  analysis: Analysis | null; arrangements: Arrangement[]; activeId?: string; busy: boolean;
  onGenerate: (o: ArrangeOptions, name: string) => void; onSelect: (id: string) => void; onDelete: (id: string) => void;
}) {
  const [style, setStyle] = useState<StyleId>('modernWorship');
  const [picked, setPicked] = useState<InstrumentChoice[] | null>(null);
  const [passes, setPasses] = useState(3);
  const [intro, setIntro] = useState(true);
  const [ending, setEnding] = useState(true);
  const [bridge, setBridge] = useState(true);
  const [spontaneous, setSpontaneous] = useState(true);
  const [addId, setAddId] = useState('flute');
  const recs = useMemo(() => (analysis ? recommendInstruments(analysis, style) : []), [analysis, style]);
  const chosen: InstrumentChoice[] = picked ?? recs.map((r) => ({ instrumentId: r.instrumentId, skill: 'intermediate' as SkillLevel }));
  if (!analysis) return <Empty>{t('Analyse a score first; the arranger uses the analysis (key, chords, phrases, emotions).')}</Empty>;
  const st = STYLES[style];
  const setStyleAndReset = (s: StyleId) => { setStyle(s); setPicked(null); if (s === 'faithful') { setPasses(1); setIntro(false); setEnding(false); } else { setPasses(3); setIntro(true); setEnding(true); } };
  const update = (i: number, c: Partial<InstrumentChoice>) => setPicked(chosen.map((x, k) => (k === i ? { ...x, ...c } : x)));
  const remove = (i: number) => setPicked(chosen.filter((_, k) => k !== i));
  const add = () => setPicked([...chosen, { instrumentId: addId, skill: 'intermediate' }]);
  return (
    <div className="grid">
      <Card title={t('1 · Style')}>
        <div className="style-grid">
          {STYLE_LIST.map((s) => (
            <button key={s.id} className={`style-btn ${s.id === style ? 'on' : ''}`} onClick={() => setStyleAndReset(s.id)}>
              <strong>{t(s.name)}</strong><span>{t(s.summary)}</span>
            </button>
          ))}
        </div>
        <p className="muted small"><strong>{t('Harmony:')}</strong> {t(st.harmony)} <strong>{t('Texture:')}</strong> {t(st.texture)}</p>
      </Card>
      <Card title={t('2 · Instruments')} actions={<button className="btn ghost small" onClick={() => setPicked(null)}>{t('Reset to recommended')}</button>}>
        <ul className="inst-list">
          {chosen.map((c, i) => {
            const rec = recs.find((r) => r.instrumentId === c.instrumentId);
            return (
              <li key={i}>
                <div className="inst-main">
                  <select value={c.instrumentId} onChange={(e) => update(i, { instrumentId: e.target.value })} aria-label={t('Instrument')}>
                    {INSTRUMENT_LIST.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}
                  </select>
                  <select value={c.skill} onChange={(e) => update(i, { skill: e.target.value as SkillLevel })} aria-label={t('Skill level')}>
                    {SKILL_LEVELS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                  </select>
                  <button className="btn ghost small" onClick={() => remove(i)} aria-label={t('Remove')}>✕</button>
                </div>
                <div className="muted small">{rec ? <><Badge>{t(rec.role)}</Badge> {t(rec.why)} · {t('range {r}', { r: rec.register })}</> : t(INSTRUMENTS[c.instrumentId].description)}</div>
              </li>
            );
          })}
        </ul>
        <div className="row">
          <select value={addId} onChange={(e) => setAddId(e.target.value)}>{INSTRUMENT_LIST.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</select>
          <button className="btn" onClick={add}>{t('+ Add instrument')}</button>
        </div>
      </Card>
      <Card title={t('3 · Form')}>
        <div className="row wrap">
          <label>{t('Verses / passes')} <select value={passes} onChange={(e) => setPasses(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="check"><input type="checkbox" checked={intro} onChange={(e) => setIntro(e.target.checked)} /> {t('Instrumental intro')}</label>
          <label className="check"><input type="checkbox" checked={ending} onChange={(e) => setEnding(e.target.checked)} /> {t('Ending tag')}</label>
          {st.form === 'modern' && <label className="check"><input type="checkbox" checked={bridge} onChange={(e) => setBridge(e.target.checked)} /> {t('Bridge build + final chorus')}</label>}
          {st.form === 'modern' && <label className="check"><input type="checkbox" checked={spontaneous} onChange={(e) => setSpontaneous(e.target.checked)} /> {t('Spontaneous worship section')}</label>}
        </div>
        <p className="muted small">{t('Each verse gets its own intensity so the arrangement builds (e.g. worship: soft verse 1 → band verse 2 → breakdown and full final lift).')}</p>
        <button className="btn primary big" disabled={busy || !chosen.length} onClick={() => onGenerate({ style, instruments: chosen, passes, intro, ending, bridge, spontaneous }, `${st.name} (${chosen.length} part(s))`)}>
          {busy ? t('Arranging…') : t('Generate arrangement & parts')}
        </button>
      </Card>
      <Card title={t('Arrangements in this project')}>
        {arrangements.length === 0 ? <p className="muted">{t('None yet.')}</p> : (
          <ul className="arr-list">{arrangements.map((a) => (
            <li key={a.id} className={a.id === activeId ? 'on' : ''}>
              <button className="linklike" onClick={() => onSelect(a.id)}><strong>{t(a.name)}</strong></button>
              <span className="muted small"> {new Date(a.updatedAt).toLocaleString()}</span>
              <button className="btn ghost small" onClick={() => onDelete(a.id)} aria-label={t('Delete arrangement')}>{t('Delete')}</button>
            </li>
          ))}</ul>
        )}
      </Card>
    </div>
  );
}
