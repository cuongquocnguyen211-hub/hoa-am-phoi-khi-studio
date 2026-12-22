import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t, lang as initialLang, setLang, type Lang } from './i18n';
import { cloneScore, type Score } from '../core/model';
import { loadMusicXMLFile } from '../core/musicxml-parse';
import { midiToScore } from '../core/midi-import';
import { demoScore } from '../core/demo';
import { analyzeScore, type Analysis } from '../analysis/analyze';
import { arrange, type ArrangeOptions } from '../arrange/arranger';
import { fixRanges, qualityCheck } from '../arrange/qc';
import { addFile, deleteProject, getBlob, getProject, listProjects, newProject, requestPersistence, saveProject, type Arrangement, type FileMeta, type Project } from '../storage/db';
import { fetchRemoteFile, getSession, subscribeRemote, syncNow, getCloudConfig } from '../storage/sync';
import { player, type MixState } from '../playback/player';
import { uid } from '../core/model';
import { AnalysisView, EmotionView, QCView, TimelineView } from './AnalysisViews';
import { ArrangeView } from './ArrangeView';
import { ScoreTab } from './ScoreTab';
import { useExactPdfWords } from '../omr/pdf-text';
import { extractMelody } from '../analysis/form';
import { ExportView, MixerView } from './MixerExport';
import { ProjectHome, type QuickState } from './ProjectHome';
import { BandView } from './BandView';
import { LyricsView } from './LyricsView';
import { quickBandOptions } from '../arrange/quick';
import { STYLES } from '../arrange/styles';
import { getOmrUrl, recognizeSheet, canRecognize } from '../omr/client';
import { getAudioUrl, transcribeAudio } from '../audio/client';
import { SettingsView } from './SettingsView';
import { Badge, Empty, fmtTime } from './common';

type Tab = 'home' | 'band' | 'lyrics' | 'analysis' | 'emotion' | 'arrange' | 'score' | 'timeline' | 'mixer' | 'qc' | 'export' | 'settings';
const TABS: [Tab, string, string][] = [
  ['home', 'Project', '♪'], ['band', 'Worship band', '♬'], ['lyrics', 'Lyrics', '✍'], ['analysis', 'Analysis', '𝄞'], ['emotion', 'Emotion', '♡'], ['arrange', 'Arrange', '✎'], ['score', 'Score & Parts', '𝄢'],
  ['timeline', 'Timeline', '▤'], ['mixer', 'Mixer', '≡'], ['qc', 'Quality', '✓'], ['export', 'Export', '⇩'], ['settings', 'Settings', '⚙'],
];
const MOBILE_TABS: Tab[] = ['home', 'band', 'lyrics', 'score', 'mixer'];

function useMobile() {
  const q = '(max-width: 820px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  return m;
}

function parseHash(): { pid?: string; tab?: Tab } {
  const m = /^#\/p\/([^/]+)(?:\/(\w+))?/.exec(location.hash);
  return m ? { pid: m[1], tab: (m[2] as Tab) || 'home' } : {};
}

const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();

export function App() {
  const mobile = useMobile();
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [pos, setPos] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playTarget, setPlayTarget] = useState<'arr' | 'src'>('arr');
  const [mix, setMix] = useState<MixState[]>([]);
  const [realistic, setRealistic] = useState(true);
  const [fontStatus, setFontStatus] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [syncState, setSyncState] = useState<string>('local');
  const [online, setOnline] = useState(navigator.onLine);
  const installEvt = useRef<any>(null);
  const [canInstall, setCanInstall] = useState(false);
  const pausedAt = useRef(0);
  const [lang, setLangState] = useState<Lang>(initialLang);
  const toggleLang = () => { const l: Lang = lang === 'vi' ? 'en' : 'vi'; setLang(l); setLangState(l); };
  const langBtn = <button className="btn small lang-btn" onClick={toggleLang} aria-label={t('Language')} title={t('Language')}>{lang === 'vi' ? <><b>VI</b><span className="dim"> · EN</span></> : <><span className="dim">VI · </span><b>EN</b></>}</button>;

  const refreshList = useCallback(async () => setProjects(await listProjects()), []);
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(null), 3500); };

  // ---------- boot ----------
  useEffect(() => {
    requestPersistence();
    refreshList();
    const { pid, tab: t } = parseHash();
    if (pid) getProject(pid).then((p) => { if (p && !p.deleted) { setProject(p); setTab(t ?? 'home'); } });
    const onHash = () => { const h = parseHash(); if (!h.pid) setProject(null); };
    window.addEventListener('hashchange', onHash);
    const bip = (e: Event) => { e.preventDefault(); installEvt.current = e; setCanInstall(true); };
    window.addEventListener('beforeinstallprompt', bip);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('beforeinstallprompt', bip); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [refreshList]);

  useEffect(() => { if (project) history.replaceState(null, '', `#/p/${project.id}/${tab}`); else if (location.hash) history.replaceState(null, '', '#'); }, [project?.id, tab]);

  // ---------- cloud sync ----------
  const doSync = useCallback(async () => {
    if (!getCloudConfig()) { setSyncState('local'); return; }
    const s = await getSession();
    setSignedIn(!!s);
    if (!s) { setSyncState('signed-out'); return; }
    setSyncState('syncing');
    const r = await syncNow();
    setSyncState(r.error ? (r.error === 'Offline' ? 'offline' : 'error') : 'synced');
    await refreshList();
    if (r.pulled && project) { const fresh = await getProject(project.id); if (fresh && fresh.rev !== project.rev) setProject(fresh); }
    if (r.conflicts) flash(t('{n} conflicting edit(s) kept as "conflict copy" projects.', { n: r.conflicts }));
  }, [project, refreshList]);
  const syncRef = useRef(doSync);
  syncRef.current = doSync;
  useEffect(() => {
    syncRef.current();
    let t: number | undefined;
    const local = () => { clearTimeout(t); t = window.setTimeout(() => syncRef.current(), 3000); };
    const vis = () => { if (document.visibilityState === 'visible') syncRef.current(); };
    window.addEventListener('hapk-local-change', local);
    window.addEventListener('online', vis);
    document.addEventListener('visibilitychange', vis);
    const unsub = subscribeRemote(() => syncRef.current());
    const iv = window.setInterval(() => syncRef.current(), 60000);
    return () => { window.removeEventListener('hapk-local-change', local); window.removeEventListener('online', vis); document.removeEventListener('visibilitychange', vis); unsub(); clearInterval(iv); };
  }, []);

  // ---------- derived ----------
  const source = project?.source?.score ?? null;
  const analysis: Analysis | null = useMemo(() => {
    if (!source) return null;
    try { return analyzeScore(cloneScore(source)); } catch (e) { console.error(e); return null; }
  }, [source]);
  const active: Arrangement | undefined = project?.arrangements.find((a) => a.id === project.activeArrangementId) ?? project?.arrangements[project.arrangements.length - 1];
  const arrScore = active?.score ?? null;
  const qc = useMemo(() => (arrScore ? qualityCheck(arrScore, source) : null), [arrScore, source]);
  const playScore = playTarget === 'arr' && arrScore ? arrScore : source;

  // ---------- player ----------
  useEffect(() => {
    player.realistic = realistic;
    if (!playScore) return;
    player.setScore(playScore);
    setMix([...player.mix]);
    setPlaying(false);
    setPos(null);
    pausedAt.current = 0;
    if (realistic) {
      setFontStatus('Loading realistic instrument sounds…');
      player.loadFonts((d, tot) => setFontStatus(`Loading realistic instrument sounds… ${d}/${tot}`)).then(() => setFontStatus(player.fonts.some(Boolean) ? 'Realistic sampled instruments loaded (General MIDI soundfonts).' : 'Offline: using the built-in synthesizer.'));
    } else setFontStatus('Built-in synthesizer.');
    player.onPosition = (q) => setPos(q);
    player.onEnd = () => { setPlaying(false); setPos(null); pausedAt.current = 0; };
  }, [playScore, realistic]);

  const togglePlay = async () => {
    if (!playScore) return;
    if (playing) { pausedAt.current = player.pause(); setPlaying(false); return; }
    await player.play(pausedAt.current);
    setPlaying(true);
  };
  const stop = () => { player.stop(); setPlaying(false); setPos(null); pausedAt.current = 0; };
  const onMix = (i: number, m: Partial<MixState>) => { player.setMix(i, m); setMix([...player.mix]); };

  // ---------- mutations ----------
  const persist = async (p: Project) => { const saved = await saveProject({ ...p }); setProject({ ...saved }); refreshList(); };

  const openProject = async (id: string) => { const p = await getProject(id); if (p) { stop(); setProject(p); const a = p.arrangements.find((x) => x.id === p.activeArrangementId) ?? p.arrangements[p.arrangements.length - 1]; setTab(p.source ? (a ? (a.options.style === 'simpleBand' ? 'band' : 'score') : 'analysis') : 'home'); } };

  const createProject = async (withDemo = false) => {
    const p = newProject(withDemo ? 'Amazing Grace (demo)' : 'New project');
    if (withDemo) p.source = { score: demoScore(), fileName: 'Built-in demo melody' };
    await saveProject(p);
    await refreshList();
    setProject(p);
    setTab(withDemo ? 'analysis' : 'home');
  };

  const setSourceFromFile = async (p: Project, f: FileMeta, blob?: Blob) => {
    setSourceError(null);
    try {
      const b = blob ?? (await getBlob(`${p.id}/${f.id}`)) ?? (await fetchRemoteFile(p, f.id));
      if (!b) throw new Error('File not available on this device.');
      const buf = await b.arrayBuffer();
      const score: Score = f.kind === 'midi' ? midiToScore(buf, f.name) : await loadMusicXMLFile(buf);
      p.source = { score, fileId: f.id, fileName: f.name };
      if (p.title === 'New project' && score.title && score.title !== 'Untitled') p.title = score.title;
      return true;
    } catch (e) { setSourceError(t('Could not read {f}: {e}', { f: f.name, e: (e as Error).message })); return false; }
  };

  /** The words stored inside a PDF are exact; use them instead of the words read from the picture. */
  const takePdfWords = async (p: Project, name: string, pdf: Blob | null) => {
    if (!p.source || !pdf || !/\.pdf$/i.test(name)) return;
    try {
      const s = cloneScore(p.source.score);
      const mel = extractMelody(s).partIndex;
      const said = mel >= 0 ? await useExactPdfWords(s, s.parts[mel].notes, await pdf.arrayBuffer()) : null;
      if (said) p.source = { ...p.source, score: { ...s, importWarnings: [...s.importWarnings, said] } };
    } catch (e) { console.warn('PDF text', e); }
  };

  const onUpload = async (files: (File | Blob)[], names?: string[]) => {
    if (!project) return;
    const p = { ...project, files: [...project.files] };
    let newSource = false;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const name = names?.[i] ?? (f as File).name ?? 'file';
      const meta = await addFile(p, f, name, names ? 'recording' : undefined);
      if ((meta.kind === 'musicxml' || meta.kind === 'midi') && (!p.source || files.length === 1)) newSource = (await setSourceFromFile(p, meta, f)) || newSource;
    }
    await persist(p);
    flash(newSource ? 'Score imported and analysed.' : `${files.length} file(s) saved.`);
    if (newSource) setTab('analysis');
  };

  const [quick, setQuick] = useState<QuickState | null>(null);
  const getFile = async (f: FileMeta) => (project ? ((await getBlob(`${project.id}/${f.id}`)) ?? (await fetchRemoteFile(project, f.id)) ?? null) : null);

  /** Build an arrangement from a project's source (no state changes). */
  const makeArrangement = (p: Project, opts: ArrangeOptions, name: string): Arrangement => {
    const src = p.source!.score;
    const res = arrange(cloneScore(src), analyzeScore(cloneScore(src)), opts);
    return { id: uid(), name, options: opts, score: res.score, notes: res.notes, createdAt: Date.now(), updatedAt: Date.now() };
  };
  const quickName = (o: ArrangeOptions) => `${STYLES[o.style].name} (${o.instruments.length} part(s))`;

  /** Drop a PDF (or MusicXML/MIDI/recording): read the notes, arrange for the worship band, open the band page. */
  const quickArrange = async (file: File) => {
    if (!project) return;
    const p: Project = { ...project, files: [...project.files] };
    try {
      setQuick({ step: 'upload', file: file.name });
      const meta = await addFile(p, file, file.name);
      let ok = false;
      if (meta.kind === 'pdf' || meta.kind === 'image') {
        if (!getOmrUrl()) throw new Error(t('Reading notes from PDF or photos needs the free sheet-music reading server. Set it up once in Settings.'));
        if (!canRecognize(file.name)) throw new Error(t('This picture format cannot be read. Save the photo as JPG or PNG (on iPhone: Settings → Camera → Formats → Most Compatible) and upload it again.'));
        setQuick({ step: 'read', file: file.name, started: Date.now() });
        const r = await recognizeSheet(file, file.name);
        const blob = new Blob([r.musicxml], { type: 'application/vnd.recordare.musicxml+xml' });
        const m2 = await addFile(p, blob, `${file.name.replace(/\.[^.]+$/, '')} (OMR).musicxml`);
        ok = await setSourceFromFile(p, m2, blob);
        if (ok) await takePdfWords(p, file.name, file);
      } else if (meta.kind === 'audio' || meta.kind === 'recording') {
        if (!getAudioUrl()) throw new Error(t('Transcribing recordings needs the free audio transcription server. Set it up once in Settings.'));
        setQuick({ step: 'read', file: file.name, started: Date.now() });
        const r = await transcribeAudio(file, file.name, p.title !== 'New project' ? p.title : file.name.replace(/\.[^.]+$/, ''));
        const blob = new Blob([r.musicxml], { type: 'application/vnd.recordare.musicxml+xml' });
        const m2 = await addFile(p, blob, `${file.name.replace(/\.[^.]+$/, '')} (${t('from audio')}).musicxml`);
        ok = await setSourceFromFile(p, m2, blob);
      } else if (meta.kind === 'musicxml' || meta.kind === 'midi') ok = await setSourceFromFile(p, meta, file);
      else throw new Error(t('Use a PDF, a photo (JPG/PNG), MusicXML, MIDI or a recording.'));
      if (!ok || !p.source) { await persist(p); setQuick(null); return; }
      if (p.title === 'New project') p.title = file.name.replace(/\.[^.]+$/, '');
      setQuick({ step: 'arrange', file: file.name });
      await new Promise((r) => setTimeout(r, 30));
      const opts = quickBandOptions(p.source.score);
      const a = makeArrangement(p, opts, quickName(opts));
      await persist({ ...p, arrangements: [...p.arrangements, a], activeArrangementId: a.id });
      setPlayTarget('arr');
      setQuick(null);
      setTab('band');
      flash(t('Arrangement ready: {p} parts, {m} measures.', { p: a.score.parts.length, m: a.score.measures.length }));
    } catch (e) {
      console.error(e);
      const m = (e as Error).message;
      await persist(p);
      setQuick({ step: 'error', file: file.name, error: m === 'UNREACHABLE' ? t('Could not reach the sheet-music reading server. If it has not been used for a while it may be waking up: wait a minute and try again.') : m });
    }
  };

  const arrangeBandNow = () => { if (source) generate(quickBandOptions(source), quickName(quickBandOptions(source)), 'band'); };
  /** Re-run the active arrangement with the same settings (after correcting notes or lyrics in the source). */
  const rearrange = async () => {
    if (!project || !source || !active) return;
    setBusy(true);
    try {
      const a = makeArrangement(project, active.options, active.name);
      await persist({ ...project, arrangements: project.arrangements.map((x) => (x.id === active.id ? { ...a, id: active.id, createdAt: active.createdAt } : x)) });
      flash(t('Arrangement updated with the corrected notes and lyrics.'));
      setTab('band');
    } catch (e) { flash(t('Arranging failed: {e}', { e: (e as Error).message })); } finally { setBusy(false); }
  };

  const generate = (opts: ArrangeOptions, name: string, goTo: Tab = 'score') => {
    if (!project || !source || !analysis) return;
    setBusy(true);
    setTimeout(async () => {
      try {
        const res = arrange(cloneScore(source), analysis, opts);
        const a: Arrangement = { id: uid(), name, options: opts, score: res.score, notes: res.notes, createdAt: Date.now(), updatedAt: Date.now() };
        await persist({ ...project, arrangements: [...project.arrangements, a], activeArrangementId: a.id });
        setPlayTarget('arr');
        setTab(goTo);
        flash(t('Arrangement ready: {p} parts, {m} measures.', { p: res.score.parts.length, m: res.score.measures.length }));
      } catch (e) { console.error(e); flash(t('Arranging failed: {e}', { e: (e as Error).message })); } finally { setBusy(false); }
    }, 30);
  };

  const editArrangement = async (s: Score) => {
    if (!project || !active) return;
    const arrs = project.arrangements.map((a) => (a.id === active.id ? { ...a, score: s, updatedAt: Date.now() } : a));
    await persist({ ...project, arrangements: arrs });
  };

  const title = project?.title ?? 'Hòa Âm Phối Khí Studio';
  const syncBadge = !getCloudConfig() ? <Badge>{t('this device')}</Badge> : !signedIn ? <Badge tone="warn">{t('signed out')}</Badge> : !online ? <Badge tone="warn">{t('offline')}</Badge> : syncState === 'syncing' ? <Badge tone="accent">{t('syncing…')}</Badge> : syncState === 'error' ? <Badge tone="bad">{t('sync error')}</Badge> : <Badge tone="good">{t('synced')}</Badge>;
  const spq = playScore ? 60 / playScore.tempo : 0.8;
  const measureNow = playScore && pos !== null ? playScore.measures.filter((m) => m.start <= pos + 1e-6).pop()?.number : undefined;
  const transport = playScore && (
    <div className="transport">
      <button className="btn icon play" onClick={togglePlay} aria-label={playing ? t('Pause') : t('Play')}>{playing ? '❚❚' : '▶'}</button>
      <button className="btn icon" onClick={stop} aria-label={t('Stop')}>■</button>
      {arrScore && source && <select value={playTarget} onChange={(e) => { stop(); setPlayTarget(e.target.value as 'arr' | 'src'); }} aria-label={t('What to play')}>
        <option value="arr">{t('Arrangement')}</option><option value="src">{t('Original')}</option>
      </select>}
      <span className="pos">{fmtTime((pos ?? pausedAt.current) * spq)} / {fmtTime(playScore.length * spq)}{measureNow !== undefined ? ` · m.${measureNow}` : ''}</span>
    </div>
  );

  // ---------- project list (home screen) ----------
  if (!project) {
    return (
      <div className="app home-screen" key={lang}>
        <header className="home-h">
          <div className="brand"><span className="logo">♫</span><div><h1>Hòa Âm Phối Khí</h1><p>{t('AI Music Arranger · Professional Studio')}</p></div></div>
          <div className="row">{syncBadge}{langBtn}<button className="btn ghost" onClick={() => { setProject({ ...newProject('Settings'), id: '__settings' }); setTab('settings'); }}>{t('Settings')}</button></div>
        </header>
        <main className="home-main">
          {embedded && <div className="preview-note">{t('Preview mode: this embedded preview cannot download files, print, record, install or sync. Use the installed app for those.')}</div>}
          <div className="row wrap">
            <button className="btn primary big" onClick={() => createProject(false)}>{t('+ New project')}</button>
            <button className="btn big" onClick={() => createProject(true)}>{t('Try the demo (Amazing Grace)')}</button>
          </div>
          {projects.length === 0 ? <Empty>{t('No projects yet. Create one and upload a MusicXML, MIDI or audio file.')}</Empty> : (
            <ul className="proj-list">{projects.map((p) => (
              <li key={p.id}>
                <button className="proj" onClick={() => openProject(p.id)}>
                  <strong>{t(p.title)}</strong>
                  <span className="muted small">{p.source ? `${t('{n} part(s)', { n: p.source.score.parts.length })} · ${t('{n} bars', { n: p.source.score.measures.length })}` : t('no score yet')} · {t('{n} arrangement(s)', { n: p.arrangements.length })} · {new Date(p.updatedAt).toLocaleDateString()}</span>
                </button>
                <button className="btn ghost small" onClick={async () => { if (confirm(t('Delete "{t}"?', { t: p.title }))) { await deleteProject(p.id); refreshList(); } }} aria-label={t('Delete "{t}"?', { t: p.title })}>{t('Delete')}</button>
              </li>
            ))}</ul>
          )}
        </main>
        {toast && <div className="toast">{t(toast)}</div>}
      </div>
    );
  }

  const isSettingsOnly = project.id === '__settings';
  const view = (() => {
    switch (tab) {
      case 'home': return <ProjectHome project={project} quick={quick} onQuick={quickArrange} onQuickDismiss={() => setQuick(null)} onOpenBand={() => setTab('band')} sourceError={sourceError} onUpload={onUpload} onRename={(t) => persist({ ...project, title: t })}
        onSetTempo={(bpm) => source && persist({ ...project, source: { ...project.source!, score: { ...source, tempo: bpm, importWarnings: source.importWarnings.filter((w) => !w.startsWith('No tempo')) } } })}
        onUseAsSource={async (f) => { const p = { ...project }; if (await setSourceFromFile(p, f)) { await persist(p); setTab('analysis'); } }}
        onOpenSettings={() => setTab('settings')}
        onOmrResult={async (from, r) => {
          const p = { ...project, files: [...project.files] };
          const blob = new Blob([r.musicxml], { type: 'application/vnd.recordare.musicxml+xml' });
          const meta = await addFile(p, blob, `${from.name.replace(/\.[^.]+$/, '')} (OMR).musicxml`);
          const ok = await setSourceFromFile(p, meta, blob);
          if (ok) await takePdfWords(p, from.name, await getFile(from));
          await persist(p);
          if (ok) {
            flash(r.flagged ? t('Notes read. {n} measure(s) are marked for checking (see Analysis).', { n: r.flagged }) : t('Notes read. Please compare with the printed page.'));
            setTab('analysis');
          }
        }}
        onAudioResult={async (from, r) => {
          const p = { ...project, files: [...project.files] };
          const blob = new Blob([r.musicxml], { type: 'application/vnd.recordare.musicxml+xml' });
          const meta = await addFile(p, blob, `${from.name.replace(/\.[^.]+$/, '')} (${t('from audio')}).musicxml`);
          const ok = await setSourceFromFile(p, meta, blob);
          await persist(p);
          if (ok) {
            flash(r.flagged ? t('Notes transcribed. {n} measure(s) are marked for checking by ear (see Analysis).', { n: r.flagged }) : t('Notes transcribed. Please listen and compare with the recording.'));
            setTab('analysis');
          }
        }}
        onDeleteFile={(f) => persist({ ...project, files: project.files.filter((x) => x.id !== f.id), source: project.source?.fileId === f.id ? undefined : project.source })} />;
      case 'band': return <BandView score={arrScore} hasSource={!!source} busy={busy} onArrangeNow={arrangeBandNow} onRearrange={active && source ? rearrange : null} onOpenLyrics={() => setTab('lyrics')} />;
      case 'lyrics': return <LyricsView source={source} arranged={arrScore} files={project.files} sourceFileName={project.source?.fileName} getFile={getFile}
        onSave={async (s) => { await persist({ ...project, source: { ...project.source!, score: s } }); }} onApply={active && source ? rearrange : null} />;
      case 'analysis': return <AnalysisView analysis={analysis} score={source} />;
      case 'emotion': return <EmotionView analysis={analysis} />;
      case 'arrange': return <ArrangeView analysis={analysis} arrangements={project.arrangements} activeId={active?.id} busy={busy} onGenerate={generate}
        onSelect={(id) => { persist({ ...project, activeArrangementId: id }); setTab('score'); }}
        onDelete={(id) => persist({ ...project, arrangements: project.arrangements.filter((a) => a.id !== id), activeArrangementId: project.activeArrangementId === id ? undefined : project.activeArrangementId })} />;
      case 'score': return <ScoreTab score={arrScore} positionQ={playTarget === 'arr' ? pos : null} onChange={(s) => editArrangement(s)} mobile={mobile}
        files={project.files} sourceFileName={project.source?.fileName} getFile={getFile}
        source={source} onSourceChange={(s) => persist({ ...project, source: { ...project.source!, score: s } })} onRearrange={active && source ? rearrange : null} />;
      case 'timeline': return <TimelineView score={arrScore} />;
      case 'mixer': return <MixerView score={playScore} mix={mix} onMix={onMix} realistic={realistic} setRealistic={setRealistic} fontStatus={fontStatus} />;
      case 'qc': return <QCView issues={qc} onFix={(i) => { if (!arrScore) return; const s = cloneScore(arrScore); const n = fixRanges(s, i.partId); editArrangement(s); flash(t('{n} note(s) moved into range.', { n })); }} />;
      case 'export': return <ExportView score={arrScore} styleId={active?.options.style} notes={active?.notes ?? []} mix={mix} />;
      case 'settings': return <SettingsView onSynced={() => { refreshList(); doSync(); }} installPrompt={canInstall ? () => installEvt.current?.prompt() : null} />;
    }
  })();

  return (
    <div className={`app ${mobile ? 'mobile' : 'desktop'}`} data-lang={lang}>
      {!mobile && (
        <aside className="sidebar">
          <button className="brand small" onClick={() => { stop(); setProject(null); refreshList(); }}><span className="logo">♫</span><span>Hòa Âm Phối Khí</span></button>
          <nav className="side-tabs">{TABS.filter(([tb]) => !isSettingsOnly || tb === 'settings').map(([tb, label, ic]) => (
            <button key={tb} className={tab === tb ? 'on' : ''} onClick={() => setTab(tb)}><span className="ic">{ic}</span>{t(label)}</button>
          ))}</nav>
          <div className="side-projects">
            <h4>{t('Projects')}</h4>
            {projects.slice(0, 12).map((p) => <button key={p.id} className={p.id === project.id ? 'on' : ''} onClick={() => openProject(p.id)}>{t(p.title)}</button>)}
          </div>
          <div className="side-foot">{syncBadge}</div>
        </aside>
      )}
      <main className="main">
        <header className="topbar">
          {mobile && <button className="btn ghost icon" onClick={() => { stop(); setProject(null); refreshList(); }} aria-label={t('All projects')}>‹</button>}
          <h2 className="title">{isSettingsOnly ? t('Settings') : t(title)}</h2>
          {active && !mobile && <span className="muted small">{t(active.name)}</span>}
          <div className="spacer" />
          {langBtn}
          {mobile ? syncBadge : transport}
        </header>
        <section className="content">{view}</section>
        {mobile && transport && <div className="mini-player">{transport}</div>}
      </main>
      {mobile && !isSettingsOnly && (
        <nav className="tabbar">
          {MOBILE_TABS.map((tb) => { const d = TABS.find((x) => x[0] === tb)!; return <button key={tb} className={tab === tb ? 'on' : ''} onClick={() => { setTab(tb); setMoreOpen(false); }}><span className="ic">{d[2]}</span><span>{t(d[1] === 'Score & Parts' ? 'Score' : d[1] === 'Worship band' ? 'Band' : d[1])}</span></button>; })}
          <button className={moreOpen || !MOBILE_TABS.includes(tab) ? 'on' : ''} onClick={() => setMoreOpen(!moreOpen)}><span className="ic">⋯</span><span>{t('More')}</span></button>
        </nav>
      )}
      {mobile && moreOpen && (
        <div className="sheet" onClick={() => setMoreOpen(false)}>
          <div className="sheet-b" onClick={(e) => e.stopPropagation()}>
            {TABS.filter(([tb]) => !MOBILE_TABS.includes(tb)).map(([tb, label, ic]) => <button key={tb} onClick={() => { setTab(tb); setMoreOpen(false); }}><span className="ic">{ic}</span>{t(label)}</button>)}
          </div>
        </div>
      )}
      {toast && <div className="toast">{t(toast)}</div>}
    </div>
  );
}
