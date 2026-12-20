// Talks to the OMR server (Audiveris, see server/omr). The server address is
// set once in Settings and kept on this device.

import { flaggedMeasureCount, mergeMovements, reviewOmrMusicXML, type OmrIssue } from './review';

const KEY = 'hapk-omr-url';

export function getOmrUrl(): string {
  try { return localStorage.getItem(KEY) || (import.meta.env.VITE_OMR_URL as string | undefined) || ''; } catch { return ''; }
}
export function setOmrUrl(url: string) {
  try {
    const u = url.trim().replace(/\/+$/, '');
    if (u) localStorage.setItem(KEY, u); else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}

export interface OmrHealth { ok: boolean; engine?: string; busy?: boolean }

export async function checkOmrServer(url = getOmrUrl()): Promise<OmrHealth> {
  if (!url) throw new Error('No server address set.');
  const r = await fetch(`${url}/health`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Server answered ${r.status}.`);
  return r.json();
}

export interface OmrResult {
  musicxml: string;       // reviewed MusicXML with findings embedded
  issues: OmrIssue[];
  flagged: number;        // measures to check
  seconds: number;
  engine: string;
}

const OMR_EXT = /\.(pdf|png|jpe?g|tiff?|bmp)$/i;
export const canRecognize = (name: string) => OMR_EXT.test(name);

/** Sends a PDF/image to the OMR server and returns reviewed MusicXML. */
export async function recognizeSheet(file: Blob, name: string, signal?: AbortSignal): Promise<OmrResult> {
  const url = getOmrUrl();
  if (!url) throw new Error('NO_SERVER');
  if (!canRecognize(name)) throw new Error('UNSUPPORTED');
  const form = new FormData();
  form.append('file', file, name);
  let r: Response;
  try {
    r = await fetch(`${url}/omr`, { method: 'POST', body: form, signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('UNREACHABLE');
  }
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try {
      const j = await r.json();
      const d = j.detail;
      msg = typeof d === 'string' ? d : d?.message ? `${d.message}${d.log?.length ? ' — ' + d.log.slice(-3).join(' · ') : ''}` : msg;
    } catch { /* not JSON */ }
    throw new Error(msg);
  }
  const j = (await r.json()) as { movements: { name: string; musicxml: string }[]; log: string[]; seconds: number; engine: string };
  const merged = mergeMovements(j.movements.map((m) => m.musicxml));
  // Audiveris reports problems per page ("Error visiting Measure{#5P2} in {Page#1.1}").
  // Its numbers count measures within the page, so they are shown as such, not mapped to bars.
  const engineNotes: OmrIssue[] = [];
  for (const l of j.log || []) {
    const m = /Measure\{#(\d+)[^}]*\}\s+in\s+\{Page#(\d+)/.exec(l);
    if (m) engineNotes.push({ kind: 'engine-measure', part: m[1], detail: m[2] });
  }
  if (!engineNotes.length) {
    for (const l of (j.log || []).filter((x) => /measure|staff|system|sheet|page/i.test(x)).slice(0, 5)) {
      engineNotes.push({ kind: 'engine', detail: l.replace(/^(WARN|ERROR)\s+\S+\s+\d*\s*\|\s*/, '').slice(0, 160) });
    }
  }
  const reviewed = reviewOmrMusicXML(merged.xml, [...merged.issues, ...engineNotes], name.replace(/\.[^.]+$/, ''));
  return { musicxml: reviewed.xml, issues: reviewed.issues, flagged: flaggedMeasureCount(reviewed.issues), seconds: j.seconds, engine: j.engine };
}
