// "Export for FL Studio": a MIDI package that opens cleanly in FL Studio 20.8
// (File → Import → MIDI file, or drag onto the Channel Rack).
//
// - Standard MIDI File type 1, 480 PPQ. Track 0 (conductor) carries the song
//   name, tempo, time signature, key signature and one marker per section
//   (Intro, Verse, Chorus, Climax…); every instrument then gets its own named
//   track on its own MIDI channel with its General MIDI program, so FL's
//   "FLEX – General MIDI" channel type plays the right sound straight away.
//   Drum kit and auxiliary percussion use channel 10 (GM drum map).
// - A pickup (anacrusis) is padded so the first full bar starts exactly on an
//   FL bar line: bar N of the song is bar N+1 in FL's playlist when there is a
//   pickup, bar N otherwise (the song map in the ZIP lists the FL bar of every
//   section, which is what the user looks at in FL).
// - Names inside the MIDI are written without Vietnamese diacritics: FL reads
//   MIDI text as ANSI, so UTF-8 accents would show as garbage in channel
//   names. The guide text file (UTF-8 with BOM) keeps the accents.

import { Midi } from '@tonejs/midi';
import JSZip from 'jszip';
import type { Score } from '../core/model';
import { DRUM_MIDI, INSTRUMENTS } from '../arrange/instruments';
import { en } from '../ui/i18n';
import { safeName } from './exporters';

export const FL_PPQ = 480;

/** Strip accents and anything outside printable ASCII (FL shows MIDI names as ANSI). */
export function asciiName(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();
}

export interface FlTrack { partId: string; name: string; /** name as shown in the app (with accents) */ display: string; channel: number; program: number; drums: boolean; notes: number }
export interface FlMarker { label: string; /** label as shown in the app (with accents) */ display: string; ticks: number; flBar: number; seconds: number }
export interface FlPlan { offset: number; tracks: FlTrack[]; markers: FlMarker[] }

/** Quarter notes of empty space before the pickup so the first downbeat lands on an FL bar line. */
export function pickupPad(score: Score): number {
  const bar = (score.beats * 4) / score.beatType;
  const m0 = score.measures[0];
  if (!m0 || m0.start > 1e-6) return 0;
  const short = bar - m0.length;
  return short > 1e-6 && short < bar ? short : 0;
}

const isDrumPart = (instrumentId: string) => {
  const f = INSTRUMENTS[instrumentId]?.family;
  return f === 'drums' || f === 'percussion';
};

/** Channel / program / marker plan (shared by the MIDI writer, the song map and the tests). */
export function flPlan(score: Score, partIds?: string[], translate: (s: string) => string = (s) => s): FlPlan {
  const offset = pickupPad(score);
  const melodic = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  let next = 0;
  const tracks: FlTrack[] = [];
  for (const p of score.parts) {
    if (partIds && !partIds.includes(p.id)) continue;
    const drums = isDrumPart(p.instrumentId);
    const channel = drums ? 9 : melodic[next++ % melodic.length];
    tracks.push({ partId: p.id, name: asciiName(p.name) || p.instrumentId, display: p.name, channel, program: drums ? 0 : INSTRUMENTS[p.instrumentId]?.gmProgram ?? 0, drums, notes: p.notes.length });
  }
  const spq = 60 / score.tempo;
  const bar = (score.beats * 4) / score.beatType;
  const markers: FlMarker[] = score.sections.map((s) => {
    const q = s.start + offset;
    const display = s.climax ? `${s.label} (${translate('Climax')})` : s.label;
    return { label: asciiName(display), display, ticks: Math.round(q * FL_PPQ), flBar: Math.floor(q / bar + 1e-6) + 1, seconds: q * spq };
  });
  return { offset, tracks, markers };
}

/** Type 1 MIDI for FL Studio: conductor track + one named track per instrument. */
export function flStudioMidi(score: Score, partIds?: string[], translate?: (s: string) => string): Uint8Array {
  const plan = flPlan(score, partIds, translate);
  const midi = new Midi();
  midi.header.name = asciiName(score.title) || 'Song';
  midi.header.setTempo(score.tempo);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [score.beats, score.beatType] });
  midi.header.keySignatures.push({ ticks: 0, key: keyName(score.keyFifths, score.mode), scale: score.mode });
  for (const m of plan.markers) midi.header.meta.push({ ticks: m.ticks, type: 'marker', text: m.label });
  midi.header.update();
  const off = plan.offset * FL_PPQ;
  for (const tr of plan.tracks) {
    const p = score.parts.find((x) => x.id === tr.partId)!;
    const track = midi.addTrack();
    track.name = tr.name;
    track.channel = tr.channel;
    track.instrument.number = tr.program;
    const notes = cleanNotes(p.notes.map((n) => ({ midi: n.drum ? DRUM_MIDI[n.drum] : n.midi, start: Math.round(n.start * FL_PPQ + off), end: Math.round((n.start + n.dur) * FL_PPQ + off), vel: n.velocity ?? 80 })), tr.drums);
    for (const n of notes) track.addNote({ midi: n.midi, ticks: n.start, durationTicks: n.end - n.start, velocity: n.vel / 127 });
    if (p.instrumentId === 'piano' && notes.length) for (const c of pedalPlan(score, off, notes)) track.addCC({ number: 64, ticks: c.ticks, value: c.down ? 1 : 0 });
  }
  return midi.toArray();
}

interface RawNote { midi: number | null | undefined; start: number; end: number; vel: number }
interface MidiNote { midi: number; start: number; end: number; vel: number }

/** Shortest note FL keeps audible; space left between two strikes of the same key. */
const MIN_TICKS = 30;
const RESTRIKE_GAP = 6;

/**
 * Make the note list safe for a MIDI channel. Two notes of the same pitch that
 * overlap on one channel make the first note-off silence the second (a piano
 * right hand holding G while the left hand plays G breaks off the held note),
 * which is heard as stuttering. Same-pitch notes are therefore never allowed
 * to overlap: a note struck again while it still sounds is cut just before the
 * new strike, and the new strike keeps sounding as long as either note would
 * have (one key, held). Notes struck together are merged. Drum hits are short
 * fixed-length triggers.
 */
export function cleanNotes(raw: RawNote[], drums: boolean, ppq = FL_PPQ): MidiNote[] {
  const valid: MidiNote[] = [];
  for (const n of raw) {
    if (n.midi === null || n.midi === undefined || n.midi < 0 || n.midi > 127) continue;
    const vel = Math.min(127, Math.max(1, Math.round(n.vel)));
    const end = drums ? n.start + Math.min(ppq / 2, Math.max(MIN_TICKS, n.end - n.start)) : Math.max(n.end, n.start + MIN_TICKS);
    valid.push({ midi: n.midi, start: Math.max(0, n.start), end, vel });
  }
  valid.sort((a, b) => a.midi - b.midi || a.start - b.start);
  const out: MidiNote[] = [];
  let prev: MidiNote | null = null;
  for (const n of valid) {
    if (prev && prev.midi === n.midi && n.start < prev.end + RESTRIKE_GAP) {
      if (n.start - prev.start < MIN_TICKS + RESTRIKE_GAP) {
        // struck (almost) together: one note, the longer and louder of the two
        prev.end = Math.max(prev.end, n.end);
        prev.vel = Math.max(prev.vel, n.vel);
        continue;
      }
      const hold = Math.max(prev.end, n.end);
      prev.end = n.start - RESTRIKE_GAP;
      n.end = drums ? n.end : hold;
    }
    out.push(n);
    prev = n;
  }
  return out.sort((a, b) => a.start - b.start || a.midi - b.midi);
}

/**
 * Sustain pedal (CC64) for piano, the way a pianist pedals: legato pedal that
 * changes on every chord (lift on the new chord, press again just after it),
 * or on every bar when the song has no chord symbols. Without it, broken-chord
 * accompaniment sounds dry and choppy on any sampled piano.
 */
export function pedalPlan(score: Score, off: number, notes: MidiNote[], ppq = FL_PPQ): { ticks: number; down: boolean }[] {
  const first = notes[0].start;
  const last = Math.max(...notes.map((n) => n.end));
  const src = score.chords.length ? score.chords.map((c) => c.start) : score.measures.map((m) => m.start);
  const changes = [...new Set(src.map((q) => Math.round(q * ppq + off)))].filter((t) => t > first && t < last).sort((a, b) => a - b);
  const out: { ticks: number; down: boolean }[] = [{ ticks: first + 10, down: true }];
  for (const t of changes) out.push({ ticks: t, down: false }, { ticks: t + 20, down: true });
  out.push({ ticks: last, down: false });
  return out;
}

const MAJOR_KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR_KEYS = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
function keyName(fifths: number, mode: 'major' | 'minor') {
  const i = Math.max(-7, Math.min(7, Math.round(fifths))) + 7;
  return (mode === 'minor' ? MINOR_KEYS : MAJOR_KEYS)[i];
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Song map + import steps for the text file in the ZIP (English templates;
 * the caller passes them through t() so the file follows the VI/EN toggle).
 */
export function flGuideLines(score: Score, translate?: (s: string) => string): string[] {
  const plan = flPlan(score, undefined, translate);
  const out: string[] = [];
  out.push(en('{title} – package for FL Studio 20.8', { title: score.title }));
  out.push(en('Tempo: {bpm} BPM · Time signature: {ts}', { bpm: score.tempo, ts: `${score.beats}/${score.beatType}` }));
  if (plan.offset > 0) out.push('The song starts with a pickup: FL bar 2 is the first full bar of the song.');
  out.push('', 'HOW TO OPEN IN FL STUDIO');
  out.push(
    '1. Unzip this file into a folder (right-click → Extract All).',
    '2. Open FL Studio → File → Import → MIDI file… → choose the file ending in _FL-Studio.mid.',
    '3. In the import window: tick "Start new project" and "Create one channel per track", choose channel type "FLEX" (General MIDI sounds), leave "Realign events" UNticked, then press Accept.',
    '4. Each instrument appears in the Channel Rack with its own name and a pattern in the Playlist. Tempo and time signature are already set.',
    '5. To get studio sound, replace each channel\'s instrument (right-click the channel → Replace → FL Keys, FLEX, Kontakt…). The notes stay.',
    '6. Mix in the Mixer (volume, reverb), then File → Export → MP3 or WAV.',
    'The tracks folder has one MIDI file per instrument: drag one onto a channel to load only that part.',
  );
  out.push('', 'SONG MAP (sections and FL bars)');
  for (const m of plan.markers) out.push(en('{label} – FL bar {bar} – {time}', { label: m.display, bar: m.flBar, time: mmss(m.seconds) }));
  out.push('If the section markers do not appear in the Playlist, add them yourself at these bars: Playlist menu → Time markers → Add one (Alt+T).');
  out.push('', 'INSTRUMENTS (MIDI channel · General MIDI sound)');
  for (const tr of plan.tracks) out.push(tr.drums ? en('{name} – channel 10 (drums)', { name: tr.display }) : en('{name} – channel {ch} · GM program {pg}', { name: tr.display, ch: tr.channel + 1, pg: tr.program + 1 }));
  return out;
}

/** ZIP: full type-1 MIDI + one MIDI per instrument + guide/song map text. */
export async function flStudioPackage(score: Score, translate: (s: string) => string = (s) => s): Promise<Blob> {
  const zip = new JSZip();
  const base = safeName(score.title);
  zip.file(`${base}_FL-Studio.mid`, flStudioMidi(score, undefined, translate));
  flPlan(score).tracks.forEach((tr, i) => zip.file(`tracks/${String(i + 1).padStart(2, '0')}_${safeName(tr.name)}.mid`, flStudioMidi(score, [tr.partId], translate)));
  // CRLF + BOM so Notepad on Windows shows the Vietnamese text correctly
  const text = '\ufeff' + flGuideLines(score, translate).map((l) => (l ? translate(l) : l)).join('\r\n') + '\r\n';
  zip.file(`${safeName(translate('HOW TO OPEN IN FL STUDIO'))}.txt`, text);
  return zip.generateAsync({ type: 'blob' });
}
