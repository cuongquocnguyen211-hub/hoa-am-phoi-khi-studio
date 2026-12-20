// Talks to the audio transcription server (Demucs + Basic Pitch, see
// server/audio). Its address is set once in Settings and kept on this device.

import { scoreToMusicXML } from '../core/musicxml-write';
import { embedAudioIssues, flaggedAudioMeasures, type AudioIssue } from './review';
import { transcriptionToScore, type Transcription } from './to-score';

const KEY = 'hapk-audio-url';

export function getAudioUrl(): string {
  try { return localStorage.getItem(KEY) || (import.meta.env.VITE_AUDIO_URL as string | undefined) || ''; } catch { return ''; }
}
export function setAudioUrl(url: string) {
  try {
    const u = url.trim().replace(/\/+$/, '');
    if (u) localStorage.setItem(KEY, u); else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}

export interface AudioHealth { ok: boolean; engine?: string; separation?: string | null; busy?: boolean; maxMinutes?: number }

export async function checkAudioServer(url = getAudioUrl()): Promise<AudioHealth> {
  if (!url) throw new Error('No server address set.');
  const r = await fetch(`${url}/health`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Server answered ${r.status}.`);
  const j = await r.json();
  if (j.service !== 'audio') throw new Error('This address is not the audio transcription server.');
  return j;
}

export interface AudioTxResult {
  musicxml: string;
  issues: AudioIssue[];
  flagged: number;
  seconds: number;
  engine: string;
  raw: Transcription;
}

/** File types the server decodes; recordings without an extension get one from their MIME type. */
export const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|flac|webm|mp4|opus|aiff?)$/i;

export async function transcribeAudio(file: Blob, name: string, title: string, separate = true, signal?: AbortSignal): Promise<AudioTxResult> {
  const url = getAudioUrl();
  if (!url) throw new Error('NO_SERVER');
  const fname = AUDIO_EXT.test(name) ? name : `${name}.${file.type.includes('mp4') ? 'm4a' : file.type.includes('webm') ? 'webm' : 'mp3'}`;
  const form = new FormData();
  form.append('file', file, fname);
  form.append('separate', separate ? '1' : '0');
  let r: Response;
  try {
    r = await fetch(`${url}/transcribe`, { method: 'POST', body: form, signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('UNREACHABLE');
  }
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try { const j = await r.json(); if (typeof j.detail === 'string') msg = j.detail; } catch { /* not JSON */ }
    throw new Error(msg);
  }
  const tx = (await r.json()) as Transcription;
  const { score, issues } = transcriptionToScore(tx, title);
  const musicxml = embedAudioIssues(scoreToMusicXML(score, { includeChordsInAllParts: false }), issues);
  return { musicxml, issues, flagged: flaggedAudioMeasures(issues), seconds: tx.seconds ?? 0, engine: tx.engine ?? '', raw: tx };
}
