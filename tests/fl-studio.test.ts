import { describe, it, expect, afterAll } from 'vitest';
import { Midi } from '@tonejs/midi';
import JSZip from 'jszip';
import { demoScore } from '../src/core/demo';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange } from '../src/arrange/arranger';
import { STYLES, type StyleId } from '../src/arrange/styles';
import { DRUM_MIDI, INSTRUMENTS } from '../src/arrange/instruments';
import { asciiName, cleanNotes, flGuideLines, flPlan, flStudioMidi, flStudioPackage, FL_PPQ, pickupPad } from '../src/export/fl-studio';
import { localizeScore, setLang, t } from '../src/ui/i18n';
import { VI_FL } from '../src/ui/i18n-fl';
import type { Score } from '../src/core/model';

function band(style: StyleId = 'simpleBand') {
  const src = demoScore();
  const a = analyzeScore(src);
  return arrange(src, a, { style, instruments: STYLES[style].defaultInstruments.map((id) => ({ instrumentId: id, skill: 'intermediate' })), passes: 2, intro: true, ending: true }).score;
}

describe('Export for FL Studio', () => {
  afterAll(() => setLang('en'));

  it('writes a type-1 MIDI with a conductor track and one named track per instrument', () => {
    const s = band();
    const bytes = flStudioMidi(s);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
    expect((bytes[8] << 8) | bytes[9]).toBe(1); // format 1
    expect((bytes[10] << 8) | bytes[11]).toBe(s.parts.length + 1); // conductor + parts
    expect((bytes[12] << 8) | bytes[13]).toBe(FL_PPQ);
    const m = new Midi(bytes);
    expect(Math.round(m.header.tempos[0].bpm)).toBe(s.tempo);
    expect(m.header.timeSignatures[0].timeSignature).toEqual([s.beats, s.beatType]);
    const tracks = m.tracks.filter((x) => x.notes.length);
    expect(tracks.length).toBe(s.parts.filter((p) => p.notes.length).length);
    s.parts.forEach((p) => {
      const tr = m.tracks.find((x) => x.name === asciiName(p.name))!;
      expect(tr, p.name).toBeTruthy();
      const inst = INSTRUMENTS[p.instrumentId];
      if (inst.family === 'drums' || inst.family === 'percussion') expect(tr.channel).toBe(9);
      else { expect(tr.channel).not.toBe(9); expect(tr.instrument.number).toBe(inst.gmProgram); }
      const sounding = p.notes.filter((n) => (n.drum ? DRUM_MIDI[n.drum] : n.midi) != null).length;
      // same-pitch notes struck together are merged, never added
      expect(tr.notes.length, p.name).toBeLessThanOrEqual(sounding);
      expect(tr.notes.length, p.name).toBeGreaterThan(sounding * 0.9);
    });
    // every melodic instrument gets its own channel (fewer than 16 parts)
    const melodic = m.tracks.filter((x) => x.notes.length && x.channel !== 9).map((x) => x.channel);
    expect(new Set(melodic).size).toBe(melodic.length);
  });

  it('never lets two notes of the same pitch overlap on one channel (no stutter in FL)', () => {
    for (const style of Object.keys(STYLES) as StyleId[]) {
      const m = new Midi(flStudioMidi(band(style)));
      for (const tr of m.tracks) {
        const by = new Map<number, { ticks: number; durationTicks: number }[]>();
        for (const n of tr.notes) by.set(n.midi, [...(by.get(n.midi) ?? []), n]);
        for (const [pitch, arr] of by) {
          arr.sort((a, b) => a.ticks - b.ticks);
          for (let i = 1; i < arr.length; i++) expect(arr[i].ticks, `${style} ${tr.name} ${pitch}`).toBeGreaterThanOrEqual(arr[i - 1].ticks + arr[i - 1].durationTicks);
        }
      }
    }
  });

  it('keeps a held note sounding when the other hand strikes the same key', () => {
    const notes = cleanNotes([{ midi: 55, start: 0, end: 1440, vel: 70 }, { midi: 55, start: 240, end: 480, vel: 60 }, { midi: 60, start: 0, end: 240, vel: 50 }, { midi: 60, start: 0, end: 480, vel: 80 }], false);
    expect(notes).toEqual([
      { midi: 55, start: 0, end: 234, vel: 70 }, { midi: 60, start: 0, end: 480, vel: 80 }, { midi: 55, start: 240, end: 1440, vel: 60 },
    ]);
  });

  it('pedals the piano on every chord change', () => {
    const s = band('faithful');
    const m = new Midi(flStudioMidi(s));
    const piano = m.tracks.find((x) => x.name === 'Piano')!;
    const ped = piano.controlChanges[64] ?? [];
    expect(ped.length).toBeGreaterThan(4);
    expect(ped[0].value).toBe(1);
    expect(ped[ped.length - 1].value).toBe(0);
    for (const tr of m.tracks) if (tr.name !== 'Piano') expect(tr.controlChanges[64] ?? []).toEqual([]);
  });

  it('marks every section and the climax, in order', () => {
    const s = band();
    const m = new Midi(flStudioMidi(s));
    const markers = m.header.meta.filter((e) => e.type === 'marker');
    expect(markers.length).toBe(s.sections.length);
    expect(markers[0].text).toBe('Intro');
    for (let i = 1; i < markers.length; i++) expect(markers[i].ticks).toBeGreaterThanOrEqual(markers[i - 1].ticks);
    if (s.sections.some((x) => x.climax)) expect(markers.some((x) => /\(Climax\)$/.test(x.text))).toBe(true);
  });

  it('writes Vietnamese names without accents so FL shows them correctly', () => {
    setLang('vi');
    const s = localizeScore(band());
    const m = new Midi(flStudioMidi(s, undefined, t));
    for (const tr of m.tracks) expect(tr.name).toMatch(/^[\x20-\x7e]*$/);
    const markers = m.header.meta.filter((e) => e.type === 'marker').map((e) => e.text);
    expect(markers[0]).toBe('Dao dau');
    if (s.sections.some((x) => x.climax)) expect(markers.some((x) => /\(Cao trao\)$/.test(x))).toBe(true);
    expect(asciiName('Điệp khúc – Đàn piano')).toBe('Diep khuc - Dan piano');
    setLang('en');
  });

  it('pads a pickup so the first full bar starts on an FL bar line', () => {
    const s: Score = {
      title: 'Pickup', keyFifths: 0, mode: 'major', beats: 4, beatType: 4, tempo: 90, chords: [], importWarnings: [], length: 5,
      measures: [{ number: 0, start: 0, length: 1, implicit: true }, { number: 1, start: 1, length: 4 }],
      sections: [{ id: 'a', label: 'Verse', start: 1, end: 5, measureFrom: 1, measureTo: 1 }],
      parts: [{ id: 'p', instrumentId: 'piano', name: 'Piano', notes: [{ start: 0, dur: 1, midi: 67 }, { start: 1, dur: 4, midi: 72 }], dynamics: [], hairpins: [], texts: [] }],
    };
    expect(pickupPad(s)).toBe(3);
    const m = new Midi(flStudioMidi(s));
    const notes = m.tracks.find((x) => x.notes.length)!.notes;
    expect(notes[0].ticks).toBe(3 * FL_PPQ);
    expect(notes[1].ticks).toBe(4 * FL_PPQ); // downbeat of FL bar 2
    expect(flPlan(s).markers[0].flBar).toBe(2);
  });

  it('packages the full MIDI, one MIDI per instrument and the guide', async () => {
    const s = band();
    const zip = await JSZip.loadAsync(await (await flStudioPackage(s)).arrayBuffer());
    const names = Object.keys(zip.files);
    expect(names.some((n) => n.endsWith('_FL-Studio.mid'))).toBe(true);
    expect(names.filter((n) => n.startsWith('tracks/') && n.endsWith('.mid')).length).toBe(s.parts.length);
    const guide = names.find((n) => n.endsWith('.txt'))!;
    const text = await zip.file(guide)!.async('string');
    expect(text).toMatch(/Start new project/);
    const one = new Midi(await zip.file(names.find((n) => n.startsWith('tracks/01_'))!)!.async('uint8array'));
    expect(one.tracks.filter((x) => x.notes.length).length).toBe(1);
  });

  it('has Vietnamese for every FL Studio text', () => {
    setLang('vi');
    const lines = flGuideLines(band(), t).filter(Boolean);
    const missing = lines.filter((l) => /[a-z]{3,}/i.test(l.replace(/FL Studio|FLEX|Kontakt|FL Keys|BPM|MIDI|General|tracks|Channel Rack|Playlist|Mixer|Export|Import|Replace|Accept|Extract All|Time markers|Add one|Alt|Start new project|Create one channel per track|Realign events|File|Channel type|channel|pattern|ZIP|MP3|WAV|GM|_FL-Studio\.mid/g, '')) && t(l) === l);
    expect(missing).toEqual([]);
    for (const [k, v] of Object.entries(VI_FL)) if (k !== 'FL Studio') expect(v, k).not.toBe(k);
    setLang('en');
  });
});
