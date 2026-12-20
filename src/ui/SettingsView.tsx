import { useEffect, useState } from 'react';
import { t } from './i18n';
import { getCloudConfig, getSession, sendMagicLink, setCloudConfig, signIn, signOut, signUp, syncNow, type SyncReport } from '../storage/sync';
import { Card } from './common';
import { checkOmrServer, getOmrUrl, setOmrUrl } from '../omr/client';
import { checkAudioServer, getAudioUrl, setAudioUrl } from '../audio/client';

export function SettingsView({ onSynced, installPrompt }: { onSynced: () => void; installPrompt: (() => void) | null }) {
  const cfg = getCloudConfig();
  const [url, setUrl] = useState(cfg?.url ?? '');
  const [key, setKey] = useState(cfg?.anonKey ?? '');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [user, setUser] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [rep, setRep] = useState<SyncReport | null>(null);
  const refresh = async () => setUser((await getSession())?.user.email ?? null);
  useEffect(() => { refresh(); }, []);
  const act = async (fn: () => Promise<unknown>, ok: string) => { setMsg(null); try { await fn(); setMsg(ok); await refresh(); } catch (e) { setMsg((e as Error).message); } };
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
  return (
    <div className="grid">
      <Card title={t('Install the app')}>
        {standalone ? <p>{t('Installed – running as an app.')}</p> : isIOS ? (
          <ol><li>{t('Open this page in Safari.')}</li><li>{t('Tap the Share button.')}</li><li>{t('Choose Add to Home Screen.')}</li></ol>
        ) : installPrompt ? <button className="btn primary" onClick={installPrompt}>{t('Install on this computer')}</button> : <p>{t('In Edge or Chrome on Windows use the install icon in the address bar (or menu → Apps → Install).')}</p>}
        <p className="muted small">{t('Projects you have opened stay available offline; changes made offline are synced when you reconnect.')}</p>
      </Card>
      <Card title={t('Account & cloud sync (Windows ⇄ iPhone)')}>
        {!cfg ? (
          <>
            <p>{t('To use the same projects on your computer and iPhone, connect a free Supabase project (one-time setup, see the README). Until then projects are saved on this device only.')} <a href="https://supabase.com" target="_blank" rel="noreferrer">supabase.com</a></p>
            <label className="block">{t('Supabase URL')} <input value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://xxxx.supabase.co" /></label>
            <label className="block">{t('Anon public key')} <input value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder="eyJ…" /></label>
            <button className="btn primary" disabled={!url || !key} onClick={() => { setCloudConfig({ url, anonKey: key }); location.reload(); }}>{t('Save connection')}</button>
          </>
        ) : user ? (
          <>
            <p>{t('Signed in as')} <strong>{user}</strong>.</p>
            <div className="row wrap">
              <button className="btn primary" onClick={() => act(async () => { const r = await syncNow(); setRep(r); onSynced(); if (r.error) throw new Error(r.error); }, t('Synced.'))}>{t('Sync now')}</button>
              <button className="btn" onClick={() => act(signOut, t('Signed out.'))}>{t('Sign out')}</button>
            </div>
            {rep && <p className="muted small">{t('Last sync: pushed {a}, pulled {b}, files {c}', { a: rep.pushed, b: rep.pulled, c: rep.files })}{rep.conflicts ? `, ${rep.conflicts} conflict copy(ies) kept` : ''}.</p>}
          </>
        ) : (
          <>
            <label className="block">{t('Email')} <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="block">{t('Password')} <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <div className="row wrap">
              <button className="btn primary" onClick={() => act(() => signIn(email, pw), t('Signed in.'))}>{t('Sign in')}</button>
              <button className="btn" onClick={() => act(() => signUp(email, pw), t('Account created. Check your email to confirm, then sign in.'))}>{t('Create account')}</button>
              <button className="btn ghost" onClick={() => act(() => sendMagicLink(email), t('Sign-in link sent to your email.'))}>{t('Email me a link')}</button>
            </div>
          </>
        )}
        {cfg && <button className="btn ghost small" onClick={() => { setCloudConfig(null); location.reload(); }}>{t('Disconnect cloud')}</button>}
        {msg && <p className="note">{msg}</p>}
      </Card>
      <OmrSettings />
      <AudioSettings />
      <Card title={t('About')}>
        <p className="muted small">Hòa Âm Phối Khí Studio v0.1 · analysis and arranging run on your device; cloud storage only holds your own projects (row-level security). References: Open Music Theory; Belkin, Artistic Orchestration & Principles of Counterpoint; MIT 21M.302 voice-leading summaries; Krumhansl key profiles; Gabrielsson & Lindström emotion cues.</p>
      </Card>
    </div>
  );
}

function OmrSettings() {
  const [url, setUrl] = useState(getOmrUrl());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true); setMsg(null);
    try {
      setOmrUrl(url);
      const h = await checkOmrServer(url.trim().replace(/\/+$/, ''));
      setMsg({ ok: true, text: t('Connected: {e}. You can now press "Read notes" next to a PDF or photo.', { e: h.engine ?? 'Audiveris' }) });
    } catch (e) {
      setMsg({ ok: false, text: t('Could not connect ({e}). Check the address; a server that was asleep can take a minute to wake up, then try again.', { e: (e as Error).message }) });
    } finally { setBusy(false); }
  };
  return (
    <Card title={t('Sheet music reading (PDF & photos)')}>
      <p>{t('Reading notes from PDF or photos uses Audiveris, a free open-source program that needs more power than a phone has, so it runs on your own server (Google Cloud Run, free for light use). Your files are only processed there and are deleted right after.')}</p>
      <label className="block">{t('Server address')} <input value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://hoa-am-phoi-khi-omr-….run.app" /></label>
      <div className="row wrap">
        <button className="btn primary" disabled={!url || busy} onClick={test}>{busy ? t('Connecting…') : t('Save and test')}</button>
        {getOmrUrl() && <button className="btn ghost small" onClick={() => { setOmrUrl(''); setUrl(''); setMsg(null); }}>{t('Remove')}</button>}
      </div>
      {msg && <p className={msg.ok ? 'note' : 'error'}>{msg.text}</p>}
      <p className="muted small">{t('Tips for good results: use the original PDF or a straight, sharp, well-lit photo of one page; printed music reads well, handwriting does not.')}</p>
    </Card>
  );
}

function AudioSettings() {
  const [url, setUrl] = useState(getAudioUrl());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true); setMsg(null);
    try {
      setAudioUrl(url);
      const h = await checkAudioServer(url.trim().replace(/\/+$/, ''));
      setMsg({ ok: true, text: t('Connected: {e}. You can now press "Transcribe to notes" next to a recording.', { e: h.engine ?? 'Basic Pitch' }) });
    } catch (e) {
      setMsg({ ok: false, text: t('Could not connect ({e}). Check the address; a server that was asleep can take a minute to wake up, then try again.', { e: t((e as Error).message) }) });
    } finally { setBusy(false); }
  };
  return (
    <Card title={t('Transcription from recordings (MP3)')}>
      <p>{t('Writing down notes from a recording uses Demucs (separates voice, bass, drums and other instruments) and Basic Pitch (turns sound into notes), free open-source programs that need more power than a phone has. They run on your own server (Google Cloud Run). Your recordings are only processed there and are deleted right after.')}</p>
      <label className="block">{t('Server address')} <input value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://hoa-am-phoi-khi-audio-….run.app" /></label>
      <div className="row wrap">
        <button className="btn primary" disabled={!url || busy} onClick={test}>{busy ? t('Connecting…') : t('Save and test')}</button>
        {getAudioUrl() && <button className="btn ghost small" onClick={() => { setAudioUrl(''); setUrl(''); setMsg(null); }}>{t('Remove')}</button>}
      </div>
      {msg && <p className={msg.ok ? 'note' : 'error'}>{msg.text}</p>}
      <p className="muted small">{t('Tips for good results: a clear recording where the melody is sung or played distinctly; one song per file, up to 10 minutes. Live recordings with much echo or several singers on the melody give less exact results.')}</p>
    </Card>
  );
}
