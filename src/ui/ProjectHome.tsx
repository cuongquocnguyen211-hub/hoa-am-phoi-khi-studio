import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import type { FileMeta, Project } from '../storage/db';
import { getBlob } from '../storage/db';
import { fetchRemoteFile } from '../storage/sync';
import { analyzeAudio, type AudioAnalysis } from '../analysis/audio';
import { Badge, Card, fmtTime } from './common';
import { canRecognize, getOmrUrl, recognizeSheet, type OmrResult } from '../omr/client';
import { getAudioUrl, transcribeAudio, type AudioTxResult } from '../audio/client';

export interface QuickState { step: 'upload' | 'read' | 'arrange' | 'error'; file: string; started?: number; error?: string }

/** The one-step card: drop a sheet music PDF and get the worship band arrangement. */
function QuickCard({ quick, onQuick, onDismiss, hasBand, onOpenBand }: { quick: QuickState | null; onQuick: (f: File) => void; onDismiss: () => void; hasBand: boolean; onOpenBand: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (quick?.step !== 'read') return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [quick?.step]);
  const working = quick && quick.step !== 'error';
  const steps: [QuickState['step'], string][] = [['upload', 'Saving the file'], ['read', 'Reading the notes and lyrics'], ['arrange', 'Arranging for the band']];
  const cur = quick ? steps.findIndex((s) => s[0] === quick.step) : -1;
  return (
    <Card title={t('Drop a sheet music PDF – arrange for the worship band at once')} className="quick-card">
      <div className={`dropzone big ${drag ? 'drag' : ''} ${working ? 'busy' : ''}`} role="button" tabIndex={0}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f && !working) onQuick(f); }}
        onClick={() => !working && input.current?.click()} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !working) input.current?.click(); }}>
        <strong>{working ? t('Working on {f}…', { f: quick!.file }) : t('Tap to choose a PDF, or drop it here')}</strong>
        <span className="muted small">{t('PDF · photo (JPG/PNG) · MusicXML · MIDI · MP3/WAV')}</span>
      </div>
      <input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.musicxml,.xml,.mxl,.mid,.midi,.mp3,.wav,.m4a,application/pdf,image/*,audio/*"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onQuick(f); e.target.value = ''; }} />
      {working && <ol className="quick-steps">{steps.map(([k, label], i) => (
        <li key={k} className={i < cur ? 'done' : i === cur ? 'on' : ''}>{i < cur ? '✓' : i === cur ? '◌' : '○'} {t(label)}{i === cur && k === 'read' && quick?.started ? ` · ${fmtTime((now - quick.started) / 1000)}` : ''}</li>
      ))}</ol>}
      {quick?.step === 'read' && <p className="muted small">{t('One page usually takes 30 seconds to 2 minutes; longer if the server was asleep. Keep this page open.')}</p>}
      {quick?.step === 'error' && <div className="error small">{quick.error} <button className="btn small ghost" onClick={onDismiss}>{t('Close')}</button></div>}
      <p className="muted small">{t('You get: a guide for the band leader, a lyrics & chords sheet (Vietnamese and English), the full score and one part for every instrument with the melody and lyrics above it, as one PDF or one PDF per instrument.')}</p>
      {hasBand && !working && <button className="btn" onClick={onOpenBand}>{t('Open the band sheets')}</button>}
    </Card>
  );
}

export function ProjectHome({ project, quick, onQuick, onQuickDismiss, onOpenBand, onUpload, onUseAsSource, onRename, onSetTempo, onDeleteFile, onOmrResult, onAudioResult, onOpenSettings, sourceError }: {
  project: Project; quick: QuickState | null; onQuick: (f: File) => void; onQuickDismiss: () => void; onOpenBand: () => void;
  onUpload: (files: File[] | Blob[], names?: string[]) => void; onUseAsSource: (f: FileMeta) => void; onRename: (t: string) => void;
  onSetTempo: (bpm: number) => void; onDeleteFile: (f: FileMeta) => void; sourceError: string | null;
  onOmrResult: (from: FileMeta, r: OmrResult) => void; onAudioResult: (from: FileMeta, r: AudioTxResult) => void; onOpenSettings: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const src = project.source?.score;
  return (
    <div className="grid">
      <QuickCard quick={quick} onQuick={onQuick} onDismiss={onQuickDismiss} hasBand={project.arrangements.length > 0} onOpenBand={onOpenBand} />
      <Card title={t('Project')}>
        <label className="block">{t('Title')} <input value={project.title} onChange={(e) => onRename(e.target.value)} /></label>
        {src && <div className="row wrap">
          <span>{t('Source')}: <strong>{t(project.source?.fileName ?? src.title)}</strong></span>
          <Badge>{src.parts.length} part(s)</Badge><Badge>{src.measures.length} measures</Badge>
          <label>{t('Tempo')} ♩= <input type="number" min={30} max={240} value={src.tempo} onChange={(e) => onSetTempo(Number(e.target.value))} style={{ width: 70 }} /></label>
        </div>}
        {sourceError && <div className="error">{t(sourceError)}</div>}
        {src && src.importWarnings.length > 0 && <ul className="warn-list">{src.importWarnings.map((w, i) => <li key={i}>{t(w)}</li>)}</ul>}
      </Card>
      <Card title={t('Upload music')}>
        <div className={`dropzone ${drag ? 'drag' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); onUpload(Array.from(e.dataTransfer.files)); }} onClick={() => input.current?.click()} role="button" tabIndex={0}>
          <strong>{t('Tap to choose or drop files')}</strong>
          <span className="muted small">MusicXML (.musicxml, .xml, .mxl) · MIDI · MP3/WAV/M4A · PDF · JPG/PNG</span>
        </div>
        <input ref={input} type="file" multiple hidden accept=".musicxml,.xml,.mxl,.mid,.midi,.mp3,.wav,.m4a,.aac,.ogg,.pdf,.png,.jpg,.jpeg,.heic,audio/*,image/*,application/pdf"
          onChange={(e) => { if (e.target.files) onUpload(Array.from(e.target.files)); e.target.value = ''; }} />
        <Recorder onDone={(b) => onUpload([b], [`Recording ${new Date().toLocaleString().replace(/[/:]/g, '-')}.${b.type.includes('mp4') ? 'm4a' : 'webm'}`])} />
        <p className="muted small">{t('Recordings (MP3, WAV, M4A): press "Transcribe to notes" next to the file. The app separates voice and instruments, writes down melody, bass and chords, and marks the measures to check by ear.')}</p>
        <p className="muted small">{t('PDF and photos of printed sheet music: press "Read notes" next to the file. The app reads the notation (OMR) and marks the measures to check. MusicXML exported from MuseScore, Finale, Sibelius or Dorico is still the most exact source.')}</p>
      </Card>
      <Card title={t('Files ({n})', { n: project.files.length })}>
        {project.files.length === 0 ? <p className="muted">{t('No files yet.')}</p> : (
          <ul className="files">{project.files.map((f) => <FileRow key={f.id} project={project} f={f} isSource={project.source?.fileId === f.id} onUse={() => onUseAsSource(f)} onDelete={() => onDeleteFile(f)} onOmr={(r) => onOmrResult(f, r)} onAudio={(r) => onAudioResult(f, r)} onOpenSettings={onOpenSettings} />)}</ul>
        )}
      </Card>
    </div>
  );
}

function FileRow({ project, f, isSource, onUse, onDelete, onOmr, onAudio, onOpenSettings }: {
  project: Project; f: FileMeta; isSource: boolean; onUse: () => void; onDelete: () => void; onOmr: (r: OmrResult) => void; onAudio: (r: AudioTxResult) => void; onOpenSettings: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [aa, setAa] = useState<AudioAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const load = async () => {
    const b = (await getBlob(`${project.id}/${f.id}`)) ?? (await fetchRemoteFile(project, f.id));
    if (!b) { setErr(t('File is not on this device yet. Sign in and sync to download it.')); return null; }
    const u = URL.createObjectURL(b);
    setUrl(u);
    return b;
  };
  const toggle = async () => { if (!open && !url) await load(); setOpen(!open); };
  const runAudio = async () => {
    setBusy(true);
    try { const b = (await getBlob(`${project.id}/${f.id}`)) ?? (await fetchRemoteFile(project, f.id)); if (b) setAa(await analyzeAudio(b)); }
    catch (e) { setErr(`Could not decode audio: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const [omrBusy, setOmrBusy] = useState(false);
  const [omrSecs, setOmrSecs] = useState(0);
  const [needServer, setNeedServer] = useState(false);
  useEffect(() => {
    if (!omrBusy) return;
    const timer = setInterval(() => setOmrSecs((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [omrBusy]);
  const runOmr = async () => {
    setErr(null); setNeedServer(false);
    if (!getOmrUrl()) { setNeedServer(true); return; }
    if (!canRecognize(f.name)) { setErr(t('This picture format cannot be read. Save the photo as JPG or PNG (on iPhone: Settings → Camera → Formats → Most Compatible) and upload it again.')); return; }
    setOmrBusy(true); setOmrSecs(0);
    try {
      const b = (await getBlob(`${project.id}/${f.id}`)) ?? (await fetchRemoteFile(project, f.id));
      if (!b) throw new Error(t('File is not on this device yet. Sign in and sync to download it.'));
      onOmr(await recognizeSheet(b, f.name));
    } catch (e) {
      const m = (e as Error).message;
      setErr(m === 'UNREACHABLE' ? t('Could not reach the sheet-music reading server. If it has not been used for a while it may be waking up: wait a minute and try again.') : t('Reading failed: {e}', { e: m }));
    } finally { setOmrBusy(false); }
  };
  const [txBusy, setTxBusy] = useState(false);
  const [txSecs, setTxSecs] = useState(0);
  const [needAudioServer, setNeedAudioServer] = useState(false);
  useEffect(() => {
    if (!txBusy) return;
    const timer = setInterval(() => setTxSecs((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [txBusy]);
  const runTranscribe = async () => {
    setErr(null); setNeedAudioServer(false);
    if (!getAudioUrl()) { setNeedAudioServer(true); return; }
    setTxBusy(true); setTxSecs(0);
    try {
      const b = (await getBlob(`${project.id}/${f.id}`)) ?? (await fetchRemoteFile(project, f.id));
      if (!b) throw new Error(t('File is not on this device yet. Sign in and sync to download it.'));
      const title = project.title !== 'New project' ? project.title : f.name.replace(/\.[^.]+$/, '');
      onAudio(await transcribeAudio(b, f.name, title));
    } catch (e) {
      const m = (e as Error).message;
      setErr(m === 'UNREACHABLE' ? t('Could not reach the audio transcription server. If it has not been used for a while it may be waking up: wait a minute and try again.') : t('Transcription failed: {e}', { e: t(m) }));
    } finally { setTxBusy(false); }
  };
  const audio = f.kind === 'audio' || f.kind === 'recording';
  const sheet = f.kind === 'pdf' || f.kind === 'image';
  return (
    <li>
      <div className="file-row">
        <Badge tone={isSource ? 'good' : 'neutral'}>{f.kind}</Badge>
        <span className="fname">{f.name}</span>
        <span className="muted small">{(f.size / 1024).toFixed(0)} KB{f.localMissing ? ` · ${t('in cloud')}` : ''}</span>
        {(f.kind === 'musicxml' || f.kind === 'midi') && !isSource && <button className="btn small" onClick={onUse}>{t('Use as source')}</button>}
        {isSource && <Badge tone="good">{t('source')}</Badge>}
        {(audio || f.kind === 'pdf' || f.kind === 'image') && <button className="btn small" onClick={toggle}>{open ? t('Hide') : audio ? t('Listen') : t('View')}</button>}
        {audio && <button className="btn small primary" disabled={txBusy} onClick={runTranscribe}>{txBusy ? t('Transcribing… {t}', { t: fmtTime(txSecs) }) : t('Transcribe to notes')}</button>}
        {audio && <button className="btn small" disabled={busy} onClick={runAudio}>{busy ? t('Analysing…') : t('Quick tempo & key')}</button>}
        {sheet && <button className="btn small primary" disabled={omrBusy} onClick={runOmr}>{omrBusy ? t('Reading… {t}', { t: fmtTime(omrSecs) }) : t('Read notes')}</button>}
        <button className="btn small ghost" onClick={onDelete} aria-label={t('Remove file')}>✕</button>
      </div>
      {err && <div className="error small">{err}</div>}
      {omrBusy && <div className="note small">{t('Reading the notation. One page usually takes 30 seconds to 2 minutes; longer if the server was asleep.')}</div>}
      {txBusy && <div className="note small">{t('Separating voice and instruments, then writing down the notes. A 4-minute song takes about 3–6 minutes; longer if the server was asleep. Keep this page open.')}</div>}
      {needAudioServer && <div className="note small">{t('Transcribing recordings needs the free audio transcription server. Set it up once in Settings.')} <button className="btn small" onClick={onOpenSettings}>{t('Open Settings')}</button></div>}
      {needServer && <div className="note small">{t('Reading notes from PDF or photos needs the free sheet-music reading server. Set it up once in Settings.')} <button className="btn small" onClick={onOpenSettings}>{t('Open Settings')}</button></div>}
      {open && url && audio && <audio controls src={url} className="audio" preload="metadata" />}
      {open && url && f.kind === 'image' && <img src={url} alt={f.name} className="preview" />}
      {open && url && f.kind === 'pdf' && <object data={url} type="application/pdf" className="pdf"><a href={url} target="_blank" rel="noreferrer">Open PDF</a></object>}
      {aa && <div className="audio-an">
        <div>{t('Duration')} {fmtTime(aa.duration)} · {t('Tempo')} ≈ <strong>{aa.tempo}</strong> BPM <Badge tone={aa.tempoConfidence > 0.6 ? 'good' : 'warn'}>{Math.round(aa.tempoConfidence * 100)}%</Badge> · {t('Key')} ≈ <strong>{t(aa.key)}</strong> <Badge tone={aa.keyConfidence > 0.6 ? 'good' : 'warn'}>{Math.round(aa.keyConfidence * 100)}%</Badge></div>
        <svg viewBox="0 0 120 30" className="loud" aria-label={t('Loudness curve')}>{aa.loudnessCurve.map((v, i) => <rect key={i} x={i * 2} y={30 - v * 0.3} width={1.6} height={v * 0.3} />)}</svg>
        <ul className="muted small">{aa.notes.map((n, i) => <li key={i}>{t(n)}</li>)}</ul>
      </div>}
    </li>
  );
}

function Recorder({ onDone }: { onDone: (b: Blob) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);
  const start = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => (window as any).MediaRecorder?.isTypeSupported?.(m)) ?? '';
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); onDone(new Blob(chunks.current, { type: r.mimeType || 'audio/mp4' })); setRec(null); setSecs(0); };
      r.start();
      setRec(r);
    } catch (e) { setErr(`Microphone unavailable: ${(e as Error).message}`); }
  };
  return (
    <div className="recorder">
      {!rec ? <button className="btn" onClick={start}>{t('● Record audio')}</button> : <button className="btn rec" onClick={() => rec.stop()}>■ {t('Stop ({t})', { t: fmtTime(secs) })}</button>}
      {err && <span className="error small">{err}</span>}
    </div>
  );
}
