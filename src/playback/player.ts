import { Soundfont } from 'smplr';
import type { Score } from '../core/model';
import { INSTRUMENTS } from '../arrange/instruments';
import { playDrum, SOUNDFONT_NAME, synthVoice, type Voice } from './synth';

interface Ev { t: number; d: number; midi: number | null; vel: number; drum?: string; part: number }

export interface MixState { volume: number; mute: boolean; solo: boolean }

type SF = { start: (e: { note: number; velocity?: number; time?: number; duration?: number }) => unknown; stop?: (t?: number) => void; load: Promise<unknown> };

/**
 * Score player with a look-ahead scheduler (works for long scores and on iOS).
 * Per-part gain = volume/mute/solo mixer.
 */
export class Player {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  gains: GainNode[] = [];
  voices: Voice[] = [];
  fonts: (SF | null)[] = [];
  events: Ev[] = [];
  score: Score | null = null;
  mix: MixState[] = [];
  playing = false;
  startCtxTime = 0;
  startQ = 0;
  nextIdx = 0;
  timer: number | null = null;
  realistic = true;
  onPosition?: (q: number) => void;
  onEnd?: () => void;
  raf = 0;
  loading: Promise<void> | null = null;

  private ensureCtx() {
    if (!this.ctx) {
      const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  setScore(score: Score) {
    this.stop();
    this.score = score;
    const ctx = this.ensureCtx();
    this.gains.forEach((g) => g.disconnect());
    this.gains = score.parts.map(() => { const g = ctx.createGain(); g.connect(this.master!); return g; });
    this.voices = score.parts.map((p, i) => synthVoice(ctx, p.instrumentId, this.gains[i]));
    if (this.mix.length !== score.parts.length) this.mix = score.parts.map(() => ({ volume: 0.8, mute: false, solo: false }));
    this.applyMix();
    const spq = 60 / score.tempo;
    this.events = score.parts.flatMap((p, i) => p.notes.filter((n) => n.midi !== null || n.drum).map((n) => ({ t: n.start * spq, d: n.dur * spq * (n.artic?.includes('staccato') ? 0.5 : 0.95), midi: n.midi, vel: n.velocity ?? 80, drum: n.drum, part: i })))
      .sort((a, b) => a.t - b.t);
    this.fonts = score.parts.map(() => null);
    if (this.realistic) this.loading = this.loadFonts();
  }

  async loadFonts(onProgress?: (done: number, total: number) => void) {
    const ctx = this.ensureCtx();
    if (!this.score) return;
    const total = this.score.parts.length;
    let done = 0;
    await Promise.all(this.score.parts.map(async (p, i) => {
      const name = SOUNDFONT_NAME[p.instrumentId];
      if (!name) { done++; return; }
      try {
        const sf = Soundfont(ctx, { instrument: name, destination: this.gains[i] } as any) as unknown as SF;
        await sf.load;
        this.fonts[i] = sf;
      } catch {
        this.fonts[i] = null; // offline: keep the built-in synth
      }
      onProgress?.(++done, total);
    }));
  }

  setMix(i: number, m: Partial<MixState>) {
    this.mix[i] = { ...this.mix[i], ...m };
    this.applyMix();
  }

  applyMix() {
    const anySolo = this.mix.some((m) => m.solo);
    this.gains.forEach((g, i) => {
      const m = this.mix[i] ?? { volume: 0.8, mute: false, solo: false };
      const on = !m.mute && (!anySolo || m.solo);
      g.gain.setTargetAtTime(on ? m.volume : 0, this.ctx!.currentTime, 0.02);
    });
  }

  async play(fromQ = 0) {
    if (!this.score) return;
    const ctx = this.ensureCtx();
    if (ctx.state !== 'running') await ctx.resume();
    // iOS: unlock with a silent buffer in the same gesture
    const b = ctx.createBufferSource();
    b.buffer = ctx.createBuffer(1, 1, 22050);
    b.connect(ctx.destination);
    b.start();
    this.playing = true;
    this.startQ = fromQ;
    this.startCtxTime = ctx.currentTime + 0.12;
    const spq = 60 / this.score.tempo;
    this.nextIdx = this.events.findIndex((e) => e.t >= fromQ * spq - 1e-6);
    if (this.nextIdx < 0) this.nextIdx = this.events.length;
    this.timer = window.setInterval(() => this.schedule(), 40);
    this.schedule();
    const tick = () => {
      if (!this.playing) return;
      const q = this.positionQ();
      this.onPosition?.(q);
      if (q >= this.score!.length + 0.5) { this.stop(); this.onEnd?.(); return; }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  positionQ() {
    if (!this.ctx || !this.score) return 0;
    const spq = 60 / this.score.tempo;
    return this.startQ + Math.max(0, this.ctx.currentTime - this.startCtxTime) / spq;
  }

  private schedule() {
    if (!this.ctx || !this.score) return;
    const spq = 60 / this.score.tempo;
    const horizon = this.ctx.currentTime + 0.35;
    const offset = this.startCtxTime - this.startQ * spq;
    while (this.nextIdx < this.events.length) {
      const e = this.events[this.nextIdx];
      const when = e.t + offset;
      if (when > horizon) break;
      if (when >= this.ctx.currentTime - 0.05) this.trigger(e, Math.max(when, this.ctx.currentTime));
      this.nextIdx++;
    }
  }

  private trigger(e: Ev, when: number) {
    const ctx = this.ctx!;
    if (e.drum) { playDrum(ctx, this.gains[e.part], when, e.drum as any, e.vel); return; }
    const sf = this.fonts[e.part];
    if (sf) sf.start({ note: e.midi as number, velocity: e.vel, time: when, duration: e.d });
    else this.voices[e.part].start(when, e.midi as number, e.d, e.vel);
  }

  pause() {
    const q = this.positionQ();
    this.stop();
    return q;
  }

  stop() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    cancelAnimationFrame(this.raf);
    this.fonts.forEach((f) => { try { f?.stop?.(); } catch { /* ignore */ } });
    // silence synth tails quickly
    if (this.ctx) this.gains.forEach((g, i) => {
      g.gain.cancelScheduledValues(this.ctx!.currentTime);
      g.gain.setValueAtTime(0, this.ctx!.currentTime);
      const m = this.mix[i];
      const anySolo = this.mix.some((x) => x.solo);
      const on = m && !m.mute && (!anySolo || m.solo);
      g.gain.setValueAtTime(on ? m.volume : 0, this.ctx!.currentTime + 0.05);
    });
  }
}

export const player = new Player();

export function instrumentFamily(id: string) {
  return INSTRUMENTS[id]?.family;
}
