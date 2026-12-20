import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import type { FileMeta, Project } from '../storage/db';
import { getBlob } from '../storage/db';
import { fetchRemoteFile } from '../storage/sync';
import { analyzeAudio, type AudioAnalysis } from '../analysis/audio';
import { Badge, Card, fmtTime } from './common';

export function ProjectHome({ project, onUpload, onUseAsSource, onRename, onSetTempo, onDeleteFile, sourceError }: {
  project: Project; onUpload: (files: File[] | Blob[], names?: string[]) => void; onUseAsSource: (f: FileMeta) => void; onRename: (t: string) => void;
  onSetTempo: (bpm: number) => void; onDeleteFile: (f: FileMeta) => void; sourceError: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const src = project.source?.score;
  return (
    <div className="grid">
      <Card title={t('Project')}>
        <label className="block">{t('Title')} <input value={project.title} onChange={(e) => onRename(e.target.value)} /></label>
        {src && <div className="row wrap">
          <span>{t('Source')}: <strong>{project.source?.fileName ?? src.title}</strong></span>
          <Badge>{src.parts.length} part(s)</Badge><Badge>{src.measures.length} measures</Badge>
          <label>{t('Tempo')} ♩= <input type="number" min={30} max={240} value={src.tempo} onChange={(e) => onSetTempo(Number(e.target.value))} style={{ width: 70 }} /></label>
        </div>}
        {sourceError && <div className="error">{sourceError}</div>}
        {src && src.importWarnings.length > 0 && <ul className="warn-list">{src.importWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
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
        <p className="muted small">{t('Best results: export MusicXML from MuseScore, Finale, Sibelius, Dorico or a scanning app (e.g. PlayScore 2 / Newzik on iPhone). PDF and photos are stored and viewable; automatic reading of printed notation (OMR) is planned for the server-side phase and is not done yet, so the app will not guess notes from images.')}</p>
      </Card>
      <Card title={t('Files ({n})', { n: project.files.length })}>
        {project.files.length === 0 ? <p className="muted">{t('No files yet.')}</p> : (
          <ul className="files">{project.files.map((f) => <FileRow key={f.id} project={project} f={f} isSource={project.source?.fileId === f.id} onUse={() => onUseAsSource(f)} onDelete={() => onDeleteFile(f)} />)}</ul>
        )}
      </Card>
    </div>
  );
}

function FileRow({ project, f, isSource, onUse, onDelete }: { project: Project; f: FileMeta; isSource: boolean; onUse: () => void; onDelete: () => void }) {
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
  const audio = f.kind === 'audio' || f.kind === 'recording';
  return (
    <li>
      <div className="file-row">
        <Badge tone={isSource ? 'good' : 'neutral'}>{f.kind}</Badge>
        <span className="fname">{f.name}</span>
        <span className="muted small">{(f.size / 1024).toFixed(0)} KB{f.localMissing ? ` · ${t('in cloud')}` : ''}</span>
        {(f.kind === 'musicxml' || f.kind === 'midi') && !isSource && <button className="btn small" onClick={onUse}>{t('Use as source')}</button>}
        {isSource && <Badge tone="good">{t('source')}</Badge>}
        {(audio || f.kind === 'pdf' || f.kind === 'image') && <button className="btn small" onClick={toggle}>{open ? 'Hide' : audio ? 'Listen' : 'View'}</button>}
        {audio && <button className="btn small" disabled={busy} onClick={runAudio}>{busy ? 'Analysing…' : 'Analyse audio'}</button>}
        <button className="btn small ghost" onClick={onDelete} aria-label={t('Remove file')}>✕</button>
      </div>
      {err && <div className="error small">{err}</div>}
      {open && url && audio && <audio controls src={url} className="audio" preload="metadata" />}
      {open && url && f.kind === 'image' && <img src={url} alt={f.name} className="preview" />}
      {open && url && f.kind === 'pdf' && <object data={url} type="application/pdf" className="pdf"><a href={url} target="_blank" rel="noreferrer">Open PDF</a></object>}
      {aa && <div className="audio-an">
        <div>{t('Duration')} {fmtTime(aa.duration)} · {t('Tempo')} ≈ <strong>{aa.tempo}</strong> BPM <Badge tone={aa.tempoConfidence > 0.6 ? 'good' : 'warn'}>{Math.round(aa.tempoConfidence * 100)}%</Badge> · {t('Key')} ≈ <strong>{aa.key}</strong> <Badge tone={aa.keyConfidence > 0.6 ? 'good' : 'warn'}>{Math.round(aa.keyConfidence * 100)}%</Badge></div>
        <svg viewBox="0 0 120 30" className="loud" aria-label="Loudness curve">{aa.loudnessCurve.map((v, i) => <rect key={i} x={i * 2} y={30 - v * 0.3} width={1.6} height={v * 0.3} />)}</svg>
        <ul className="muted small">{aa.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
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
