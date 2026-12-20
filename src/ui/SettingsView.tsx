import { useEffect, useState } from 'react';
import { getCloudConfig, getSession, sendMagicLink, setCloudConfig, signIn, signOut, signUp, syncNow, type SyncReport } from '../storage/sync';
import { Card } from './common';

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
      <Card title="Install the app">
        {standalone ? <p>Installed – running as an app.</p> : isIOS ? (
          <ol><li>Open this page in <strong>Safari</strong>.</li><li>Tap the <strong>Share</strong> button.</li><li>Choose <strong>Add to Home Screen</strong>.</li></ol>
        ) : installPrompt ? <button className="btn primary" onClick={installPrompt}>Install on this computer</button> : <p>In Edge or Chrome on Windows use the install icon in the address bar (or menu → Apps → Install).</p>}
        <p className="muted small">Projects you have opened stay available offline; changes made offline are synced when you reconnect.</p>
      </Card>
      <Card title="Account & cloud sync (Windows ⇄ iPhone)">
        {!cfg ? (
          <>
            <p>To use the same projects on your computer and iPhone, connect a free <a href="https://supabase.com" target="_blank" rel="noreferrer">Supabase</a> project (one-time setup, see the README). Until then projects are saved on this device only.</p>
            <label className="block">Supabase URL <input value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://xxxx.supabase.co" /></label>
            <label className="block">Anon public key <input value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder="eyJ…" /></label>
            <button className="btn primary" disabled={!url || !key} onClick={() => { setCloudConfig({ url, anonKey: key }); location.reload(); }}>Save connection</button>
          </>
        ) : user ? (
          <>
            <p>Signed in as <strong>{user}</strong>.</p>
            <div className="row wrap">
              <button className="btn primary" onClick={() => act(async () => { const r = await syncNow(); setRep(r); onSynced(); if (r.error) throw new Error(r.error); }, 'Synced.')}>Sync now</button>
              <button className="btn" onClick={() => act(signOut, 'Signed out.')}>Sign out</button>
            </div>
            {rep && <p className="muted small">Last sync: pushed {rep.pushed}, pulled {rep.pulled}, files {rep.files}{rep.conflicts ? `, ${rep.conflicts} conflict copy(ies) kept` : ''}.</p>}
          </>
        ) : (
          <>
            <label className="block">Email <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="block">Password <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <div className="row wrap">
              <button className="btn primary" onClick={() => act(() => signIn(email, pw), 'Signed in.')}>Sign in</button>
              <button className="btn" onClick={() => act(() => signUp(email, pw), 'Account created. Check your email to confirm, then sign in.')}>Create account</button>
              <button className="btn ghost" onClick={() => act(() => sendMagicLink(email), 'Sign-in link sent to your email.')}>Email me a link</button>
            </div>
          </>
        )}
        {cfg && <button className="btn ghost small" onClick={() => { setCloudConfig(null); location.reload(); }}>Disconnect cloud</button>}
        {msg && <p className="note">{msg}</p>}
      </Card>
      <Card title="About">
        <p className="muted small">Hòa Âm Phối Khí Studio v0.1 · analysis and arranging run on your device; cloud storage only holds your own projects (row-level security). References: Open Music Theory; Belkin, Artistic Orchestration & Principles of Counterpoint; MIT 21M.302 voice-leading summaries; Krumhansl key profiles; Gabrielsson & Lindström emotion cues.</p>
      </Card>
    </div>
  );
}
