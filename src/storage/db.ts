import { openDB, type IDBPDatabase } from 'idb';
import type { Score } from '../core/model';
import { uid } from '../core/model';
import type { ArrangeOptions } from '../arrange/arranger';

// Local-first storage (IndexedDB). Every project is fully usable offline;
// the sync module mirrors projects + files to the cloud and pulls changes
// from other devices (Windows <-> iPhone).

export type FileKind = 'musicxml' | 'midi' | 'audio' | 'pdf' | 'image' | 'recording' | 'other';

export interface FileMeta { id: string; name: string; type: string; size: number; kind: FileKind; addedAt: number; remote?: boolean; localMissing?: boolean }

export interface Arrangement {
  id: string;
  name: string;
  options: ArrangeOptions;
  score: Score;
  notes: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** increases on every local change; used for sync */
  rev: number;
  syncedRev?: number;
  remoteUpdatedAt?: string;
  source?: { score: Score; fileId?: string; fileName?: string };
  files: FileMeta[];
  arrangements: Arrangement[];
  activeArrangementId?: string;
  deleted?: boolean;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbp) dbp = openDB('hapk-studio', 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' });
      d.createObjectStore('blobs');
      d.createObjectStore('kv');
    },
  });
  return dbp;
}

export async function listProjects(includeDeleted = false): Promise<Project[]> {
  const all = (await (await db()).getAll('projects')) as Project[];
  return all.filter((p) => includeDeleted || !p.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function getProject(id: string) { return (await (await db()).get('projects', id)) as Project | undefined; }

export async function saveProject(p: Project, opts: { fromSync?: boolean } = {}) {
  if (!opts.fromSync) { p.updatedAt = Date.now(); p.rev = (p.rev ?? 0) + 1; }
  await (await db()).put('projects', p);
  if (!opts.fromSync) window.dispatchEvent(new CustomEvent('hapk-local-change', { detail: p.id }));
  return p;
}

export function newProject(title: string): Project {
  const now = Date.now();
  return { id: crypto.randomUUID ? crypto.randomUUID() : uid(), title, createdAt: now, updatedAt: now, rev: 0, files: [], arrangements: [] };
}

export async function deleteProject(id: string) {
  const p = await getProject(id);
  if (!p) return;
  p.deleted = true; // tombstone so the deletion syncs to other devices
  await saveProject(p);
}

export async function putBlob(key: string, blob: Blob) { await (await db()).put('blobs', blob, key); }
export async function getBlob(key: string) { return (await (await db()).get('blobs', key)) as Blob | undefined; }

export async function kvGet<T>(k: string): Promise<T | undefined> { return (await (await db()).get('kv', k)) as T | undefined; }
export async function kvSet(k: string, v: unknown) { await (await db()).put('kv', v, k); }

export function fileKind(name: string, type: string): FileKind {
  const n = name.toLowerCase();
  if (/\.(musicxml|xml|mxl)$/.test(n)) return 'musicxml';
  if (/\.(mid|midi)$/.test(n)) return 'midi';
  if (/\.pdf$/.test(n) || type === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g|heic|webp)$/.test(n) || type.startsWith('image/')) return 'image';
  if (/\.(mp3|wav|m4a|aac|ogg|flac|webm)$/.test(n) || type.startsWith('audio/')) return 'audio';
  return 'other';
}

export async function addFile(p: Project, file: Blob, name: string, kind?: FileKind): Promise<FileMeta> {
  const meta: FileMeta = { id: uid(), name, type: file.type || 'application/octet-stream', size: file.size, kind: kind ?? fileKind(name, file.type), addedAt: Date.now() };
  await putBlob(`${p.id}/${meta.id}`, file);
  p.files.push(meta);
  return meta;
}

/** Ask the browser to keep our data (important on iOS Safari which can evict storage). */
export async function requestPersistence() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch { /* ignore */ }
  return false;
}
