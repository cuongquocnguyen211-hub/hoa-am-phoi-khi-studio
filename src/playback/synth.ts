import type { DrumSound } from '../core/model';
import { INSTRUMENTS } from '../arrange/instruments';

// Built-in synthesizer: works offline and in OfflineAudioContext (for WAV/MP3
// export). Realistic sampled instruments (General MIDI soundfonts) are layered
// on top by the player when the network is available.

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export interface Voice { start: (t: number, midi: number, dur: number, vel: number) => void }

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: BaseAudioContext) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

export function synthVoice(ctx: BaseAudioContext, instrumentId: string, out: AudioNode): Voice {
  const fam = INSTRUMENTS[instrumentId]?.family ?? 'keyboard';
  return {
    start(t, midi, dur, vel) {
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      const v = (vel / 127) * 0.28;
      const freq = mtof(midi);
      const oscs: OscillatorNode[] = [];
      const mk = (type: OscillatorType, mult = 1, det = 0) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq * mult;
        o.detune.value = det;
        o.connect(f);
        oscs.push(o);
      };
      let attack = 0.01, release = 0.15, sustainLevel = 0.6, decay = 0.3;
      switch (fam) {
        case 'keyboard':
          if (instrumentId === 'organ') { mk('sine'); mk('sine', 2); mk('triangle', 4); f.frequency.value = 3000; attack = 0.03; sustainLevel = 1; release = 0.08; }
          else { mk('triangle'); mk('sine', 2, 3); f.frequency.value = Math.min(9000, freq * 8); decay = 1.2; sustainLevel = 0.15; release = 0.25; }
          break;
        case 'guitar': mk('sawtooth'); f.frequency.value = Math.min(6000, freq * 5); decay = 0.6; sustainLevel = 0.1; release = 0.2; break;
        case 'bass': mk('triangle'); mk('sine', 0.5); f.frequency.value = 900; decay = 0.5; sustainLevel = 0.4; break;
        case 'strings': mk('sawtooth', 1, -6); mk('sawtooth', 1, 6); f.frequency.value = Math.min(5000, freq * 4); attack = 0.12; sustainLevel = 0.85; release = 0.35; break;
        case 'woodwinds': mk('triangle'); mk('sine', 2); f.frequency.value = 3500; attack = 0.05; sustainLevel = 0.85; release = 0.1; break;
        case 'brass': mk('sawtooth'); f.frequency.value = Math.min(4000, freq * 3); attack = 0.05; sustainLevel = 0.8; release = 0.12; break;
        case 'synth': mk('sawtooth', 1, -10); mk('sawtooth', 1, 10); f.frequency.value = 1600; attack = 0.5; sustainLevel = 0.9; release = 1.2; break;
        case 'voice': mk('sawtooth'); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 1.2; attack = 0.08; sustainLevel = 0.9; release = 0.2; break;
        default: mk('triangle');
      }
      f.connect(g);
      g.connect(out);
      const end = t + Math.max(0.05, dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + attack);
      g.gain.setTargetAtTime(v * sustainLevel, t + attack, decay / 3);
      g.gain.setValueAtTime(v * sustainLevel, end);
      g.gain.cancelScheduledValues(end);
      g.gain.setTargetAtTime(0, end, release / 3);
      for (const o of oscs) { o.start(t); o.stop(end + release * 2); }
    },
  };
}

export function playDrum(ctx: BaseAudioContext, out: AudioNode, t: number, s: DrumSound, vel: number) {
  const v = vel / 127;
  const g = ctx.createGain();
  g.connect(out);
  if (s === 'kick' || s === 'tomLow' || s === 'tomMid' || s === 'tomHi') {
    const o = ctx.createOscillator();
    const base = s === 'kick' ? 50 : s === 'tomLow' ? 90 : s === 'tomMid' ? 130 : 180;
    o.frequency.setValueAtTime(base * 2.5, t);
    o.frequency.exponentialRampToValueAtTime(base, t + 0.08);
    g.gain.setValueAtTime(v * 0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (s === 'kick' ? 0.35 : 0.5));
    o.connect(g);
    o.start(t);
    o.stop(t + 0.6);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  let len = 0.1;
  switch (s) {
    case 'snare': f.type = 'highpass'; f.frequency.value = 1200; len = 0.18; break;
    case 'rim': f.type = 'bandpass'; f.frequency.value = 2500; len = 0.04; break;
    case 'hihat': f.type = 'highpass'; f.frequency.value = 7000; len = 0.05; break;
    case 'openhat': f.type = 'highpass'; f.frequency.value = 6500; len = 0.3; break;
    case 'ride': f.type = 'bandpass'; f.frequency.value = 5000; f.Q.value = 2; len = 0.6; break;
    case 'crash': f.type = 'highpass'; f.frequency.value = 4000; len = 1.6; break;
    case 'shaker': f.type = 'highpass'; f.frequency.value = 8000; len = 0.06; break;
    case 'tambourine': f.type = 'bandpass'; f.frequency.value = 9000; len = 0.2; break;
    case 'clap': f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.5; len = 0.14; break;
  }
  g.gain.setValueAtTime(v * (s === 'crash' || s === 'ride' ? 0.25 : s === 'snare' ? 0.5 : 0.3), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(f);
  f.connect(g);
  src.start(t);
  src.stop(t + len + 0.05);
  if (s === 'snare') {
    const o = ctx.createOscillator();
    const g2 = ctx.createGain();
    o.frequency.value = 190;
    g2.gain.setValueAtTime(v * 0.4, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g2);
    g2.connect(out);
    o.start(t);
    o.stop(t + 0.12);
  }
}

/** General MIDI soundfont names (gleitz midi-js-soundfonts) for realistic playback. */
export const SOUNDFONT_NAME: Record<string, string> = {
  piano: 'acoustic_grand_piano', organ: 'church_organ', acousticGuitar: 'acoustic_guitar_steel', electricGuitar: 'electric_guitar_clean',
  bass: 'electric_bass_finger', violin: 'violin', violin2: 'violin', viola: 'viola', cello: 'cello', contrabass: 'contrabass', strings: 'string_ensemble_1',
  flute: 'flute', oboe: 'oboe', clarinet: 'clarinet', altoSax: 'alto_sax', trumpet: 'trumpet', horn: 'french_horn', trombone: 'trombone',
  synthPad: 'pad_2_warm', electricPiano: 'electric_piano_1', synthBass: 'synth_bass_1', leadGuitar: 'overdriven_guitar', rhythmGuitar: 'overdriven_guitar', atmosphere: 'pad_7_halo', leadVocal: 'voice_oohs', backingVocals: 'voice_oohs', soprano: 'choir_aahs', alto: 'choir_aahs', tenor: 'choir_aahs', baritoneBass: 'choir_aahs',
};
