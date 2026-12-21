// Production & mix sheet: starting points for recording, mixing, mastering
// and live sound of an arrangement, per instrument, with delay times
// computed from the song tempo. These are common professional starting
// points (to be adjusted by ear), not fixed rules. Text is English; the UI and
// the exported files translate it with t().

import type { Score } from '../core/model';
import { INSTRUMENTS } from './instruments';
import { delayTimes } from './modern-worship';

export interface MixRow { partId: string; name: string; instrumentId: string; pan: string; level: string; eq: string; dynamics: string; space: string }
export interface ProductionSheet { tempo: number; quarter: number; dotted8: number; eighth: number; preDelay: number; rows: MixRow[]; bus: string[]; master: string[]; live: string[] }

type Mix = Omit<MixRow, 'partId' | 'name' | 'instrumentId'>;

const MIX: Record<string, Mix> = {
  leadVocal: { pan: 'center', level: 'loudest element of the mix', eq: 'high-pass 80–100 Hz, cut 250–400 Hz if boxy, +2 dB presence at 3–5 kHz, air shelf at 10–12 kHz', dynamics: 'compressor 3:1, 4–6 dB gain reduction; de-esser at 5–8 kHz', space: 'plate reverb 1.6–2.0 s, pre-delay {pd} ms; quarter-note delay {q} ms, very low' },
  backingVocals: { pan: 'double-tracked: L 40 / R 40', level: '6–8 dB under the lead vocal', eq: 'high-pass 120–150 Hz, slightly darker than the lead (−2 dB at 3–5 kHz)', dynamics: 'compressor 4:1, steady level', space: 'same plate as the lead, more send' },
  soprano: { pan: 'L 50', level: 'choir together 4–6 dB under the lead vocal', eq: 'high-pass 120 Hz, cut 200–300 Hz', dynamics: 'gentle compression 2:1', space: 'hall reverb 2.2–2.6 s' },
  alto: { pan: 'L 20', level: 'choir together 4–6 dB under the lead vocal', eq: 'high-pass 120 Hz, cut 200–300 Hz', dynamics: 'gentle compression 2:1', space: 'hall reverb 2.2–2.6 s' },
  tenor: { pan: 'R 20', level: 'choir together 4–6 dB under the lead vocal', eq: 'high-pass 100 Hz, cut 200–300 Hz', dynamics: 'gentle compression 2:1', space: 'hall reverb 2.2–2.6 s' },
  baritoneBass: { pan: 'R 50', level: 'choir together 4–6 dB under the lead vocal', eq: 'high-pass 70 Hz, cut 200–300 Hz', dynamics: 'gentle compression 2:1', space: 'hall reverb 2.2–2.6 s' },
  piano: { pan: 'stereo L 60 / R 60', level: 'full in quiet sections, tucked under the guitars at the climax', eq: 'high-pass 60 Hz (100–120 Hz with the full band), cut 200–300 Hz', dynamics: 'light compression 2:1', space: 'hall reverb 2.0–2.5 s' },
  electricPiano: { pan: 'stereo tremolo / auto-pan L 40 / R 40', level: 'under the piano, warm', eq: 'high-pass 80 Hz, cut 400 Hz if muddy', dynamics: 'light compression', space: 'chorus or tremolo; room reverb 1.2 s' },
  organ: { pan: 'stereo (rotary speaker) L 30 / R 30', level: 'under the vocal and piano', eq: 'high-pass 80 Hz, cut 1–2 kHz if harsh', dynamics: 'none or very light', space: 'rotary speaker effect, short room' },
  synthPad: { pan: 'wide stereo (100%)', level: 'felt more than heard', eq: 'high-pass 150–250 Hz so the bass and kick stay clear, low-pass 8–10 kHz', dynamics: 'optional light side-chain to the kick', space: 'long hall reverb 4–6 s' },
  atmosphere: { pan: 'wide stereo (100%)', level: 'ride the volume into each lift', eq: 'high-pass 300 Hz', dynamics: 'none', space: 'shimmer reverb 6–10 s' },
  acousticGuitar: { pan: 'L 35 (or double-tracked L 70 / R 70)', level: 'rhythmic glue, under the piano in verses', eq: 'high-pass 80–100 Hz, cut 200 Hz, gentle sparkle at 10 kHz', dynamics: 'compressor 3:1, fast attack', space: 'short room or plate 1.2 s' },
  electricGuitar: { pan: 'R 40, delay repeats in stereo (ping-pong)', level: 'atmosphere, never over the vocal', eq: 'high-pass 120 Hz, cut 2–3 kHz if harsh', dynamics: 'light compression before the delay', space: 'dotted-8th delay {d8} ms, feedback 25–35%; long hall or shimmer reverb 4–8 s' },
  leadGuitar: { pan: 'R 25', level: 'up for the hook and the final chorus line, down under singing', eq: 'high-pass 100 Hz, presence 1.5–3 kHz', dynamics: 'light overdrive, compressor 3:1', space: 'quarter-note delay {q} ms, long hall reverb' },
  rhythmGuitar: { pan: 'double-tracked hard L 90 / R 90', level: 'weight under the band, below the vocal', eq: 'high-pass 100 Hz, cut 300–500 Hz', dynamics: 'amp crunch, little compression', space: 'short room only (keeps it tight)' },
  bass: { pan: 'center (mono below 120 Hz)', level: 'steady foundation locked with the kick', eq: 'high-pass 30–40 Hz, definition at 700–900 Hz', dynamics: 'compressor 4:1, steady level; light side-chain to the kick', space: 'no reverb' },
  synthBass: { pan: 'center (mono)', level: 'sub foundation, felt in the room', eq: 'high-pass 25 Hz, low-pass 2–4 kHz', dynamics: 'side-chain to the kick', space: 'no reverb' },
  drums: { pan: 'kick and snare center, hi-hat R 20, toms L 30 → R 30, overheads wide', level: 'kick and snare clear and punchy', eq: 'kick: +3 dB at 50–60 Hz, cut 300–400 Hz, click at 3–5 kHz; snare: body at 200 Hz, crack at 5 kHz', dynamics: 'drum bus compression 2–4 dB, parallel compression for energy', space: 'plate on the snare 1.2 s, short room for the kit' },
  electronicDrums: { pan: 'center, hi-hats slightly wide', level: 'under the acoustic kit when both play', eq: 'high-pass 30 Hz; hi-hats high-pass 6 kHz', dynamics: 'side-chain the pads to the loop kick (optional)', space: 'mostly dry, short room' },
  percussion: { pan: 'shaker R 50, tambourine L 40', level: 'subtle lift', eq: 'high-pass 300–400 Hz', dynamics: 'none', space: 'short room' },
  strings: { pan: 'stereo L 60 / R 60', level: 'swell in at the lifts, carry the climax', eq: 'high-pass 80 Hz, cut 2–4 kHz if harsh', dynamics: 'automation instead of compression', space: 'hall reverb 2.5–3.0 s' },
  violin: { pan: 'L 40', level: 'section balance: violins slightly on top', eq: 'high-pass 180 Hz', dynamics: 'automation', space: 'hall reverb 2.5–3.0 s' },
  violin2: { pan: 'L 20', level: 'inner voice', eq: 'high-pass 180 Hz', dynamics: 'automation', space: 'hall reverb 2.5–3.0 s' },
  viola: { pan: 'R 20', level: 'inner voice', eq: 'high-pass 120 Hz', dynamics: 'automation', space: 'hall reverb 2.5–3.0 s' },
  cello: { pan: 'R 40', level: 'warm low support', eq: 'high-pass 60 Hz, cut 250 Hz if muddy', dynamics: 'automation', space: 'hall reverb 2.5–3.0 s' },
};
const FAMILY: Record<string, Mix> = {
  woodwinds: { pan: 'L 30', level: 'solo color, below the vocal', eq: 'high-pass 150 Hz', dynamics: 'light compression', space: 'hall reverb 2.0 s' },
  brass: { pan: 'R 30', level: 'strong only at the climax', eq: 'high-pass 100 Hz, cut 1–2 kHz if harsh', dynamics: 'light compression', space: 'hall reverb 2.0 s' },
  default: { pan: 'center', level: 'balanced under the vocal', eq: 'high-pass below the instrument\'s lowest note', dynamics: 'light compression', space: 'shared hall reverb' },
};

export function productionSheet(score: Score): ProductionSheet {
  const tempo = score.tempo || 72;
  const d = delayTimes(tempo);
  const preDelay = Math.max(15, Math.min(60, Math.round(d.quarter / 16)));
  const fill = (s: string) => s.replace('{pd}', String(preDelay)).replace('{q}', String(d.quarter)).replace('{d8}', String(d.dotted8));
  const rows: MixRow[] = score.parts.map((p) => {
    const inst = INSTRUMENTS[p.instrumentId];
    const m = MIX[p.instrumentId] ?? FAMILY[inst?.family ?? 'default'] ?? FAMILY.default;
    return { partId: p.id, name: p.name, instrumentId: p.instrumentId, pan: fill(m.pan), level: fill(m.level), eq: fill(m.eq), dynamics: fill(m.dynamics), space: fill(m.space) };
  });
  return {
    tempo, quarter: d.quarter, dotted8: d.dotted8, eighth: d.eighth, preDelay, rows,
    bus: [
      'Mix bus: glue compressor 2:1, 1–2 dB gain reduction, slow attack (30 ms), auto release.',
      'Make room for the vocal: cut 2–4 kHz by 1–2 dB on pads, guitars and keys (or use a dynamic EQ keyed from the vocal).',
      'Low end: only the kick and the bass live below 100 Hz; high-pass everything else.',
      'Depth: vocal and kick in front (less reverb), pads, ambient guitar and strings behind (more reverb).',
    ],
    master: [
      'Online release: about −10 to −12 LUFS integrated with true peak at or below −1 dBTP; streaming services turn songs down to about −14 LUFS, so do not crush the dynamics.',
      'Keep the difference between the quiet verse and the final chorus (at least 6–8 dB): it is the emotional arc of the arrangement.',
      'Master chain: gentle EQ, light multiband if needed, limiter with no more than 2–3 dB of gain reduction.',
    ],
    live: [
      'Live in church: the lead vocal stays 3–6 dB above the band at the mixing desk; the congregation must hear the words.',
      'Keep stage volume low (in-ear monitors or quiet amps); pads and loops come from the keys or a track computer at a fixed level.',
      'Comfortable level for a main service: about 85–95 dBA at the mixing desk; louder only for short climaxes.',
      'Click and loops at the song tempo; the dotted-8th delay of the ambient guitar is set to {d8} ms.',
    ].map(fill),
  };
}

/** Plain text version (performance instructions, FL Studio package). */
export function productionLines(score: Score, tr: (s: string, v?: Record<string, string | number>) => string = (s) => s): string[] {
  const ps = productionSheet(score);
  const out: string[] = [];
  out.push(tr('Tempo {bpm} BPM: quarter note {q} ms · dotted 8th {d8} ms · 8th note {e} ms · reverb pre-delay {pd} ms', { bpm: ps.tempo, q: ps.quarter, d8: ps.dotted8, e: ps.eighth, pd: ps.preDelay }));
  for (const r of ps.rows) {
    out.push(`${tr(r.name)}: ${tr('pan')} ${tr(r.pan)} · ${tr(r.level)}`);
    out.push(`    EQ: ${tr(r.eq)}`);
    out.push(`    ${tr('Dynamics')}: ${tr(r.dynamics)}`);
    out.push(`    ${tr('Space')}: ${tr(r.space)}`);
  }
  out.push(...ps.bus.map((x) => tr(x)), ...ps.master.map((x) => tr(x)), ...ps.live.map((x) => tr(x)));
  return out;
}
