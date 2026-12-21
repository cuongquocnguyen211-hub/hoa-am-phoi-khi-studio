import { Midi } from '@tonejs/midi';
import type { Score } from '../core/model';
import { DRUM_MIDI, INSTRUMENTS } from '../arrange/instruments';
import { playDrum, synthVoice } from '../playback/synth';
import { scoreToMusicXML } from '../core/musicxml-write';
import JSZip from 'jszip';
import { cleanNotes, pedalPlan } from './fl-studio';

export function download(data: Blob | string, filename: string, mime = 'application/octet-stream') {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const safeName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'score';

export function scoreToMidi(score: Score, partIds?: string[]): Uint8Array {
  const midi = new Midi();
  midi.header.setTempo(score.tempo);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [score.beats, score.beatType] });
  midi.header.name = score.title;
  let ch = 0;
  score.parts.forEach((p) => {
    if (partIds && !partIds.includes(p.id)) return;
    const inst = INSTRUMENTS[p.instrumentId];
    const track = midi.addTrack();
    track.name = p.name;
    const isDrum = inst?.family === 'drums' || inst?.family === 'percussion';
    if (isDrum) track.channel = 9;
    else { track.channel = ch === 9 ? ++ch : ch; ch = (ch + 1) % 16; track.instrument.number = inst?.gmProgram ?? 0; }
    // same cleaning as the FL Studio export: no same-pitch overlaps (they cut held notes off), piano pedal
    const ppq = midi.header.ppq;
    const notes = cleanNotes(p.notes.map((n) => ({ midi: n.drum ? DRUM_MIDI[n.drum] : n.midi, start: Math.round(n.start * ppq), end: Math.round((n.start + n.dur) * ppq), vel: n.velocity ?? 80 })), isDrum, ppq);
    for (const n of notes) track.addNote({ midi: n.midi, ticks: n.start, durationTicks: n.end - n.start, velocity: n.vel / 127 });
    if (p.instrumentId === 'piano' && notes.length) for (const c of pedalPlan(score, 0, notes, ppq)) track.addCC({ number: 64, ticks: c.ticks, value: c.down ? 1 : 0 });
  });
  return midi.toArray();
}

/** Offline render with the built-in synthesizer (works without network). */
export async function renderAudio(score: Score, mix?: { volume: number; mute: boolean; solo: boolean }[], sampleRate = 44100): Promise<AudioBuffer> {
  const seconds = (score.length * 60) / score.tempo + 3;
  const OAC = (window.OfflineAudioContext || (window as any).webkitOfflineAudioContext) as typeof OfflineAudioContext;
  const ctx = new OAC(2, Math.ceil(seconds * sampleRate), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  const anySolo = mix?.some((m) => m.solo);
  const spq = 60 / score.tempo;
  score.parts.forEach((p, i) => {
    const m = mix?.[i];
    if (m && (m.mute || (anySolo && !m.solo))) return;
    const g = ctx.createGain();
    g.gain.value = m?.volume ?? 0.8;
    g.connect(master);
    const v = synthVoice(ctx, p.instrumentId, g);
    for (const n of p.notes) {
      if (n.drum) playDrum(ctx, g, n.start * spq + 0.05, n.drum, n.velocity ?? 80);
      else if (n.midi !== null) v.start(n.start * spq + 0.05, n.midi, n.dur * spq * 0.95, n.velocity ?? 80);
    }
  });
  return ctx.startRendering();
}

export function audioBufferToWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const len = buf.length * ch * 2 + 44;
  const ab = new ArrayBuffer(len);
  const dv = new DataView(ab);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, len - 8, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, buf.sampleRate, true);
  dv.setUint32(28, buf.sampleRate * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, len - 44, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < buf.length; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i])); dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}

export async function audioBufferToMp3(buf: AudioBuffer, kbps = 192): Promise<Blob> {
  const lame: any = await import('@breezystack/lamejs');
  const enc = new lame.Mp3Encoder(2, buf.sampleRate, kbps);
  const toInt = (f: Float32Array) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
  const l = toInt(buf.getChannelData(0));
  const r = toInt(buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0));
  const chunks: BlobPart[] = [];
  for (let i = 0; i < l.length; i += 1152) {
    const out = enc.encodeBuffer(l.subarray(i, i + 1152), r.subarray(i, i + 1152));
    if (out.length) chunks.push(new Uint8Array(out));
  }
  const end = enc.flush();
  if (end.length) chunks.push(new Uint8Array(end));
  return new Blob(chunks, { type: 'audio/mpeg' });
}

/** Zip with full score + every individual part as MusicXML, plus MIDI. */
export async function exportPackage(score: Score, extras: Record<string, string>): Promise<Blob> {
  const zip = new JSZip();
  const base = safeName(score.title);
  zip.file(`${base}_FullScore.musicxml`, scoreToMusicXML(score));
  zip.file(`${base}_FullScore_ConcertPitch.musicxml`, scoreToMusicXML(score, { concertPitch: true }));
  score.parts.forEach((p, i) => zip.file(`parts/${String(i + 1).padStart(2, '0')}_${safeName(p.name)}.musicxml`, scoreToMusicXML(score, { partIds: [p.id] })));
  zip.file(`${base}.mid`, scoreToMidi(score));
  for (const [name, content] of Object.entries(extras)) zip.file(name, content);
  return zip.generateAsync({ type: 'blob' });
}
