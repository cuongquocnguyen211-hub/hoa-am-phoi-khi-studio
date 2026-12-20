import { Midi } from '@tonejs/midi';
import { uid, type Measure, type Part, type Score } from './model';
import { guessInstrumentId } from './musicxml-parse';
import { estimateKey } from '../analysis/key';
import { fifthsForTonic } from './theory';

/** Import a Standard MIDI File. Notes are quantized to 16ths (reported). */
export function midiToScore(data: ArrayBuffer, name: string): Score {
  const midi = new Midi(data);
  const warnings: string[] = [];
  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 90);
  if (midi.header.tempos.length > 1) warnings.push('The MIDI file changes tempo; the first tempo is used.');
  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  const [beats, beatType] = ts;
  const ppq = midi.header.ppq;
  const q = (ticks: number) => Math.round((ticks / ppq) * 4) / 4;
  let quantized = 0;
  const parts: Part[] = midi.tracks.filter((t) => t.notes.length).map((t) => {
    const isDrum = t.channel === 9;
    const notes = t.notes.map((n) => {
      const start = q(n.ticks);
      const dur = Math.max(0.25, q(n.ticks + n.durationTicks) - start);
      if (Math.abs(start - n.ticks / ppq) > 0.02) quantized++;
      return { start, dur, midi: isDrum ? null : n.midi, velocity: Math.round(n.velocity * 127), drum: isDrum ? ('snare' as const) : undefined };
    });
    const nm = t.name || t.instrument.name || 'Track';
    return { id: uid(), instrumentId: isDrum ? 'drums' : guessInstrumentId(`${nm} ${t.instrument.family}`), name: nm, notes, dynamics: [], hairpins: [], texts: [] };
  });
  if (quantized) warnings.push(`${quantized} note(s) were quantized to the nearest 16th note.`);
  const end = Math.max(...parts.flatMap((p) => p.notes.map((n) => n.start + n.dur)), 4);
  const bar = (beats * 4) / beatType;
  const measures: Measure[] = [];
  for (let t = 0, i = 1; t < end - 1e-6; t += bar, i++) measures.push({ number: i, start: t, length: bar });
  const length = measures.length * bar;
  const key = estimateKey(parts.flatMap((p) => p.notes));
  warnings.push('MIDI files have no key signature spelling by default; the key was estimated from the notes.');
  return { title: name.replace(/\.(mid|midi)$/i, ''), keyFifths: fifthsForTonic(key.tonic, key.mode), mode: key.mode, beats, beatType, tempo: bpm, measures, chords: [], parts, sections: [], length, importWarnings: warnings };
}
