import { useState } from 'react';
import { t, localizeScore } from './i18n';
import type { Score } from '../core/model';
import { scoreToMusicXML } from '../core/musicxml-write';
import { audioBufferToMp3, audioBufferToWav, download, exportPackage, renderAudio, safeName, scoreToMidi } from '../export/exporters';
import { flStudioPackage } from '../export/fl-studio';
import { chordChart, chordPro, performanceInstructions } from '../arrange/instructions';
import type { StyleId } from '../arrange/styles';
import { INSTRUMENTS } from '../arrange/instruments';
import { productionSheet } from '../arrange/production';
import type { MixState } from '../playback/player';
import { Card, Empty } from './common';

export function MixerView({ score, mix, onMix, realistic, setRealistic, fontStatus }: { score: Score | null; mix: MixState[]; onMix: (i: number, m: Partial<MixState>) => void; realistic: boolean; setRealistic: (v: boolean) => void; fontStatus: string }) {
  if (!score) return <Empty>{t('Generate an arrangement to use the mixer.')}</Empty>;
  return (
    <>
    <Card title={t('Mixer')} actions={<label className="check"><input type="checkbox" checked={realistic} onChange={(e) => setRealistic(e.target.checked)} /> {t('Realistic sounds')}</label>}>
      <p className="muted small">{t(fontStatus)}</p>
      <ul className="mixer">{score.parts.map((p, i) => {
        const m = mix[i] ?? { volume: 0.8, mute: false, solo: false };
        return (
          <li key={p.id}>
            <span className="mx-name">{t(p.name)}<span className="muted small"> {t(INSTRUMENTS[p.instrumentId]?.family ?? '')}</span></span>
            <button className={`btn small ${m.solo ? 'on-solo' : ''}`} onClick={() => onMix(i, { solo: !m.solo })} aria-pressed={m.solo}>S</button>
            <button className={`btn small ${m.mute ? 'on-mute' : ''}`} onClick={() => onMix(i, { mute: !m.mute })} aria-pressed={m.mute}>M</button>
            <input type="range" min={0} max={1} step={0.01} value={m.volume} onChange={(e) => onMix(i, { volume: Number(e.target.value) })} aria-label={t('{p} volume', { p: p.name })} />
          </li>
        );
      })}</ul>
      <p className="muted small">{t('Solo several parts to hear combinations (e.g. piano + bass + drums). Mute/solo/volume also apply to WAV/MP3 export.')}</p>
    </Card>
    <ProductionCard score={score} />
    </>
  );
}

/** Starting points for recording, mixing and live sound (stereo position, EQ, dynamics, reverb/delay from the tempo). */
function ProductionCard({ score }: { score: Score }) {
  const ps = productionSheet(score);
  return (
    <Card title={t('Production & mix sheet')}>
      <p className="muted small">{t('Tempo {bpm} BPM: quarter note {q} ms · dotted 8th {d8} ms · 8th note {e} ms · reverb pre-delay {pd} ms', { bpm: ps.tempo, q: ps.quarter, d8: ps.dotted8, e: ps.eighth, pd: ps.preDelay })}</p>
      <div className="table-wrap">
        <table className="mix-sheet">
          <thead><tr><th>{t('Part')}</th><th>{t('pan')}</th><th>{t('Level')}</th><th>EQ</th><th>{t('Dynamics')}</th><th>{t('Space')}</th></tr></thead>
          <tbody>{ps.rows.map((r) => (
            <tr key={r.partId}><td>{t(r.name)}</td><td>{t(r.pan)}</td><td>{t(r.level)}</td><td>{t(r.eq)}</td><td>{t(r.dynamics)}</td><td>{t(r.space)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <h4>{t('Mix bus')}</h4><ul className="small">{ps.bus.map((x) => <li key={x}>{t(x)}</li>)}</ul>
      <h4>{t('Mastering')}</h4><ul className="small">{ps.master.map((x) => <li key={x}>{t(x)}</li>)}</ul>
      <h4>{t('Live sound in church')}</h4><ul className="small">{ps.live.map((x) => <li key={x}>{t(x)}</li>)}</ul>
      <p className="muted small">{t('These are professional starting points; adjust them by ear in your room and your recording software.')}</p>
    </Card>
  );
}

export function ExportView({ score, styleId, notes, mix }: { score: Score | null; styleId?: StyleId; notes: string[]; mix: MixState[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!score) return <Empty>{t('Generate an arrangement to export it.')}</Empty>;
  const base = safeName(score.title);
  const run = async (label: string, fn: () => Promise<void> | void) => {
    setBusy(label);
    try { await fn(); } catch (e) { alert(t('{l} failed: {e}', { l: label, e: (e as Error).message })); } finally { setBusy(null); }
  };
  const ls = localizeScore(score);
  const instr = performanceInstructions(ls, styleId ?? 'faithful', notes);
  return (
    <div className="grid">
      <Card title={t('Notation (editable)')}>
        <div className="btn-col">
          <button className="btn" onClick={() => download(scoreToMusicXML(ls), `${base}_FullScore.musicxml`, 'application/vnd.recordare.musicxml+xml')}>{t('Full score – MusicXML')}</button>
          <button className="btn" onClick={() => download(scoreToMusicXML(ls, { concertPitch: true }), `${base}_ConcertPitch.musicxml`, 'application/vnd.recordare.musicxml+xml')}>{t('Full score in concert pitch – MusicXML')}</button>
          <button className="btn primary" disabled={!!busy} onClick={() => run('ZIP', async () => download(await exportPackage(ls, { 'chord_chart.txt': chordChart(ls), 'song.chordpro': chordPro(ls), 'performance_instructions.md': instr }), `${base}_package.zip`))}>{t('Everything (all parts + MIDI + charts) – ZIP')}</button>
        </div>
        <h4>{t('Individual parts')}</h4>
        <ul className="part-dl">{score.parts.map((p) => (
          <li key={p.id}><span>{t(p.name)}</span>
            <button className="btn small" onClick={() => download(scoreToMusicXML(ls, { partIds: [p.id] }), `${base}_${safeName(p.name)}.musicxml`)}>MusicXML</button>
            <button className="btn small" onClick={() => download(new Blob([scoreToMidi(ls, [p.id]) as BlobPart], { type: 'audio/midi' }), `${base}_${safeName(p.name)}.mid`)}>MIDI</button>
          </li>
        ))}</ul>
        <p className="muted small">{t('PDF: use "Print / PDF" or "All parts PDF" in the Score tab (choose "Save as PDF"; on iPhone use Share → Print → pinch to save as PDF). MusicXML opens in MuseScore, Finale, Sibelius, Dorico.')}</p>
      </Card>
      <Card title={t('Audio & MIDI')}>
        <div className="btn-col">
          <button className="btn" onClick={() => download(new Blob([scoreToMidi(ls) as BlobPart], { type: 'audio/midi' }), `${base}.mid`)}>{t('Full arrangement – MIDI')}</button>
          <button className="btn" disabled={!!busy} onClick={() => run('WAV', async () => download(audioBufferToWav(await renderAudio(score, mix)), `${base}.wav`))}>{busy === 'WAV' ? t('Rendering… (can take up to a minute)') : t('WAV (current mix)')}</button>
          <button className="btn" disabled={!!busy} onClick={() => run('MP3', async () => download(await audioBufferToMp3(await renderAudio(score, mix)), `${base}.mp3`))}>{busy === 'MP3' ? t('Rendering & encoding… (up to a few minutes)') : t('MP3 (current mix)')}</button>
        </div>
        <p className="muted small">{t('Audio files are rendered with the built-in synthesizer so they work offline. For studio-quality audio import the MIDI/MusicXML into a DAW or MuseScore (realistic server rendering with FluidSynth is part of Phase 3).')}</p>
      </Card>
      <Card title={t('FL Studio')}>
        <div className="btn-col">
          <button className="btn primary" disabled={!!busy} onClick={() => run('FL Studio', async () => download(await flStudioPackage(ls, (s) => t(s)), `${base}_FL-Studio.zip`, 'application/zip'))}>{busy === 'FL Studio' ? t('Preparing the FL Studio package…') : t('Export for FL Studio (MIDI package – ZIP)')}</button>
        </div>
        <p className="muted small">{t('One MIDI file with every instrument on its own named track (correct General MIDI sound, drums on channel 10), tempo, time signature and section markers, plus one MIDI file per instrument and step-by-step instructions. In FL Studio: File → Import → MIDI file.')}</p>
      </Card>
      <Card title={t('Charts & instructions')}>
        <div className="btn-col">
          <button className="btn" onClick={() => download(chordChart(ls), `${base}_chord_chart.txt`, 'text/plain')}>{t('Chord chart (.txt)')}</button>
          <button className="btn" onClick={() => download(chordPro(ls), `${base}.chordpro`, 'text/plain')}>{t('Lyrics + chords (ChordPro)')}</button>
          <button className="btn" onClick={() => download(instr, `${base}_performance_instructions.md`, 'text/markdown')}>{t('Performance instructions (.md)')}</button>
        </div>
        <pre className="chart">{chordChart(ls)}</pre>
      </Card>
      <Card title={t('Performance instructions')}><pre className="chart">{instr}</pre></Card>
    </div>
  );
}
