import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { getBlob, getProject, listProjects, putBlob, saveProject, type Project } from './db';

// Cloud sync through Supabase (Postgres + Auth + Storage, with row-level
// security so each user only sees their own projects). The schema is in
// supabase/schema.sql. The app stays fully usable without it (local only).

export interface CloudConfig { url: string; anonKey: string }
const CFG_KEY = 'hapk-cloud-config';

export function getCloudConfig(): CloudConfig | null {
  const env = { url: import.meta.env.VITE_SUPABASE_URL as string | undefined, anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined };
  if (env.url && env.anonKey) return { url: env.url, anonKey: env.anonKey };
  try { const raw = localStorage.getItem(CFG_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function setCloudConfig(c: CloudConfig | null) {
  if (c) localStorage.setItem(CFG_KEY, JSON.stringify(c)); else localStorage.removeItem(CFG_KEY);
  client = null;
}

let client: SupabaseClient | null = null;
export function supa(): SupabaseClient | null {
  const c = getCloudConfig();
  if (!c) return null;
  if (!client) client = createClient(c.url, c.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}

export async function getSession(): Promise<Session | null> {
  const s = supa();
  if (!s) return null;
  return (await s.auth.getSession()).data.session;
}

export async function signIn(email: string, password: string) {
  const s = supa();
  if (!s) throw new Error('Cloud sync is not configured.');
  const { error } = await s.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signUp(email: string, password: string) {
  const s = supa();
  if (!s) throw new Error('Cloud sync is not configured.');
  const { error } = await s.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}
export async function sendMagicLink(email: string) {
  const s = supa();
  if (!s) throw new Error('Cloud sync is not configured.');
  const { error } = await s.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}
export async function signOut() { await supa()?.auth.signOut(); }

export interface SyncReport { pushed: number; pulled: number; conflicts: number; files: number; at: number; error?: string }

let syncing: Promise<SyncReport> | null = null;

/** Two-way sync. Rule: the newer revision wins; if both sides changed since the last sync, the remote copy is kept and the local one is saved as a "conflict copy" so nothing is lost. */
export function syncNow(): Promise<SyncReport> {
  if (syncing) return syncing;
  syncing = doSync().finally(() => { syncing = null; });
  return syncing;
}

async function doSync(): Promise<SyncReport> {
  const rep: SyncReport = { pushed: 0, pulled: 0, conflicts: 0, files: 0, at: Date.now() };
  const s = supa();
  const session = await getSession();
  if (!s || !session) return { ...rep, error: 'Not signed in' };
  if (!navigator.onLine) return { ...rep, error: 'Offline' };
  const uidv = session.user.id;
  const { data: remote, error } = await s.from('projects').select('id, updated_at, rev, deleted').eq('user_id', uidv);
  if (error) return { ...rep, error: error.message };
  const remoteMap = new Map(remote!.map((r) => [r.id as string, r]));
  const locals = await listProjects(true);
  const localMap = new Map(locals.map((p) => [p.id, p]));

  // push local changes
  for (const p of locals) {
    const r = remoteMap.get(p.id);
    const localDirty = p.rev !== p.syncedRev;
    const remoteChanged = r && r.updated_at !== p.remoteUpdatedAt;
    if (!localDirty && !remoteChanged) continue;
    if (localDirty && remoteChanged && r) {
      // conflict: keep remote as the main copy, save local as a copy
      const copy: Project = { ...structuredClone(p), id: crypto.randomUUID(), title: `${p.title} (conflict copy)`, syncedRev: undefined, remoteUpdatedAt: undefined };
      await saveProject(copy);
      rep.conflicts++;
      continue; // remote version will be pulled below
    }
    if (localDirty) {
      await uploadFiles(s, uidv, p, rep);
      const { data, error: e2 } = await s.from('projects').upsert({ id: p.id, user_id: uidv, title: p.title, data: stripForCloud(p), rev: p.rev, deleted: !!p.deleted }).select('updated_at').single();
      if (e2) { rep.error = e2.message; continue; }
      p.syncedRev = p.rev;
      p.remoteUpdatedAt = data!.updated_at;
      await saveProject(p, { fromSync: true });
      rep.pushed++;
    }
  }
  // pull remote changes
  for (const r of remote!) {
    const l = localMap.get(r.id);
    const fresh = await getProject(r.id);
    if (fresh && fresh.remoteUpdatedAt === r.updated_at) continue;
    if (l && l.rev !== l.syncedRev && fresh?.remoteUpdatedAt !== undefined && fresh.remoteUpdatedAt === r.updated_at) continue;
    const { data, error: e3 } = await s.from('projects').select('data, updated_at, rev').eq('id', r.id).single();
    if (e3 || !data) continue;
    const proj = data.data as Project;
    proj.rev = data.rev;
    proj.syncedRev = data.rev;
    proj.remoteUpdatedAt = data.updated_at;
    // mark files we do not have locally
    for (const f of proj.files) f.localMissing = !(await getBlob(`${proj.id}/${f.id}`));
    await saveProject(proj, { fromSync: true });
    rep.pulled++;
  }
  window.dispatchEvent(new CustomEvent('hapk-synced', { detail: rep }));
  return rep;
}

function stripForCloud(p: Project) {
  const { syncedRev, remoteUpdatedAt, ...rest } = p;
  void syncedRev; void remoteUpdatedAt;
  return { ...rest, files: rest.files.map((f) => ({ ...f, remote: true, localMissing: undefined })) };
}

async function uploadFiles(s: SupabaseClient, userId: string, p: Project, rep: SyncReport) {
  for (const f of p.files) {
    if (f.remote) continue;
    const blob = await getBlob(`${p.id}/${f.id}`);
    if (!blob) continue;
    const { error } = await s.storage.from('project-files').upload(`${userId}/${p.id}/${f.id}`, blob, { upsert: true, contentType: f.type });
    if (!error) { f.remote = true; rep.files++; }
  }
}

/** Download a file that was uploaded from another device. */
export async function fetchRemoteFile(p: Project, fileId: string): Promise<Blob | undefined> {
  const local = await getBlob(`${p.id}/${fileId}`);
  if (local) return local;
  const s = supa();
  const session = await getSession();
  if (!s || !session) return undefined;
  const { data, error } = await s.storage.from('project-files').download(`${session.user.id}/${p.id}/${fileId}`);
  if (error || !data) return undefined;
  await putBlob(`${p.id}/${fileId}`, data);
  return data;
}

/** Live updates from other devices. */
export function subscribeRemote(onChange: () => void) {
  const s = supa();
  if (!s) return () => {};
  const ch = s.channel('projects-changes').on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => onChange()).subscribe();
  return () => { s.removeChannel(ch); };
}
