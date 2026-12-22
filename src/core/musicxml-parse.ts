import JSZip from 'jszip';
import { barLength, uid, type ChordSymbol, type Dynamic, type LyricSyl, type Measure, type Mode, type Note, type Part, type Score } from './model';
import { expandRepeats } from './repeats';
import { compactLyricLines, hasLyrics, liftLyrics, setSyl } from './lyrics';
import { legacyEncoding, toUnicode } from './viet';
import { MUSICXML_KIND, mod12, stepAlterOctaveToMidi } from './theory';
import { INSTRUMENT_LIST } from '../arrange/instruments';
import { describeOmrIssues, readEmbeddedOmrIssues } from '../omr/review';
import { describeAudioIssues, readEmbeddedAudioIssues } from '../audio/review';

const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Accepts .musicxml/.xml text or a compressed .mxl archive. */
export async function loadMusicXMLFile(data: ArrayBuffer | string): Promise<Score> {
  if (typeof data === 'string') return parseMusicXML(data);
  const bytes = new Uint8Array(data);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const zip = await JSZip.loadAsync(data);
    let rootPath: string | undefined;
    const container = zip.file('META-INF/container.xml');
    if (container) {
      const c = await container.async('string');
      rootPath = /full-path="([^"]+)"/.exec(c)?.[1];
    }
    if (!rootPath) rootPath = Object.keys(zip.files).find((f) => /\.(musicxml|xml)$/i.test(f) && !f.startsWith('META-INF'));
    if (!rootPath) throw new Error('No MusicXML score found inside the .mxl archive.');
    return parseMusicXML(await zip.file(rootPath)!.async('string'));
  }
  return parseMusicXML(new TextDecoder().decode(bytes));
}

/** Lyric lines of a <note>: number="1".."12" is line 1..12; lines known only by a name follow, in order of first use. */
function readLyrics(n: Note, els: Element[], numbers: string[]) {
  for (const l of els) {
    const text = Array.from(l.querySelectorAll(':scope > text')).map((x) => x.textContent ?? '').join(l.querySelector('elision') ? '‿' : '').normalize('NFC').trim();
    if (!text) continue;
    const key = l.getAttribute('number') || l.getAttribute('name') || '1';
    const asNum = Number(key);
    let idx: number;
    if (Number.isInteger(asNum) && asNum >= 1 && asNum <= 12) idx = asNum - 1;
    else {
      if (!numbers.includes(key)) numbers.push(key);
      idx = 12 + numbers.indexOf(key);
    }
    const syllabic = ((l.querySelector(':scope > syllabic')?.textContent?.trim() as LyricSyl['syllabic']) || 'single');
    setSyl(n, idx, { text, syllabic, extend: l.querySelector(':scope > extend') ? true : undefined });
  }
}

/** Longest voice of every bar over all parts, so no part can spill into the next bar. */
function barExtents(parts: Element[]): number[] {
  const out: number[] = [];
  for (const p of parts) {
    let div = 1;
    Array.from(p.querySelectorAll(':scope > measure')).forEach((m, i) => {
      let at = 0, max = 0;
      for (const el of Array.from(m.children)) {
        if (el.tagName === 'attributes') div = num(txt(el, 'divisions'), div);
        const d = num(txt(el, 'duration')) / div;
        if (el.tagName === 'backup') at -= d;
        else if (el.tagName === 'forward' || (el.tagName === 'note' && !el.querySelector('chord, grace, cue'))) at += d;
        max = Math.max(max, at);
      }
      out[i] = Math.max(out[i] ?? 0, max);
    });
  }
  return out;
}

function txt(el: Element | null | undefined, sel: string): string | undefined {
  const e = el?.querySelector(sel);
  return e?.textContent?.trim() ?? undefined;
}
const num = (s: string | undefined, d = 0) => (s === undefined || s === '' || isNaN(Number(s)) ? d : Number(s));

export function guessInstrumentId(name: string): string {
  const n = name.toLowerCase();
  const table: [RegExp, string][] = [
    [/piano|pno/, 'piano'], [/organ/, 'organ'], [/electric guitar|e\.? ?gtr/, 'electricGuitar'], [/guitar|gtr/, 'acousticGuitar'],
    [/contrabass|double bass/, 'contrabass'], [/bass guitar|electric bass|^bass$/, 'bass'], [/drum|kit/, 'drums'], [/perc/, 'percussion'],
    [/violin ii|violin 2|vln\.? ?2/, 'violin2'], [/violin|vln/, 'violin'], [/viola|vla/, 'viola'], [/cello|vc/, 'cello'], [/string/, 'strings'],
    [/flute|fl\./, 'flute'], [/oboe/, 'oboe'], [/clarinet|cl\./, 'clarinet'], [/sax/, 'altoSax'], [/trumpet|tpt/, 'trumpet'], [/horn|hn\./, 'horn'],
    [/trombone|tbn/, 'trombone'], [/synth|pad/, 'synthPad'], [/soprano|^s\.?$/, 'soprano'], [/alto|^a\.?$/, 'alto'], [/tenor|^t\.?$/, 'tenor'],
    [/bass voice|baritone|^b\.?$/, 'baritoneBass'], [/voice|vocal|melody|lead|singer/, 'leadVocal'],
  ];
  for (const [re, id] of table) if (re.test(n)) return id;
  return INSTRUMENT_LIST[0].id === 'piano' ? 'leadVocal' : 'leadVocal';
}

export function parseMusicXML(xml: string): Score {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('The file is not valid XML.');
  const root = doc.documentElement;
  if (root.tagName === 'score-timewise') throw new Error('Timewise MusicXML is not supported yet; please export as partwise (the default in MuseScore, Finale, Sibelius, Dorico).');
  if (root.tagName !== 'score-partwise') throw new Error('Not a MusicXML score (missing <score-partwise>).');

  // findings stored by the OMR reviewer come first: they matter most
  const audioIssues = readEmbeddedAudioIssues(root);
  const warnings: string[] = [...describeOmrIssues(readEmbeddedOmrIssues(root)), ...describeAudioIssues(audioIssues)];
  // findings are filed by printed bar; pin them to the bars before repeats renumber everything
  for (const is of readEmbeddedOmrIssues(root)) if (is.measure) root.querySelectorAll(`part > measure[number="${is.measure}"]`).forEach((m) => {
    m.setAttribute('data-check', [...new Set([...(m.getAttribute('data-check') ?? '').split(' ').filter(Boolean), is.kind])].join(' '));
  });
  // text typed in old Vietnamese fonts (VNI, TCVN3) becomes Unicode
  const textEls = Array.from(root.querySelectorAll('lyric > text, work-title, movement-title, creator, credit-words, words'));
  const legacy = legacyEncoding(textEls.map((e) => e.textContent ?? '').join(' '));
  if (legacy) {
    textEls.forEach((e) => { e.textContent = toUnicode(e.textContent ?? '', legacy); });
    warnings.push(`The words were typed in an old Vietnamese font (${legacy === 'vni' ? 'VNI' : 'TCVN3'}); they were converted to Unicode.`);
  }
  const repeatNotes = expandRepeats(root);
  if (repeatNotes) warnings.push(...repeatNotes);
  const title = txt(root, 'work > work-title') || txt(root, 'movement-title') || txt(root, 'credit-words') || 'Untitled';
  const composer = Array.from(root.querySelectorAll('identification > creator')).find((c) => c.getAttribute('type') === 'composer')?.textContent?.trim();

  const partNames = new Map<string, string>();
  root.querySelectorAll('part-list > score-part').forEach((sp) => partNames.set(sp.getAttribute('id') || '', txt(sp, 'part-name') || 'Part'));

  let keyFifths = 0;
  let mode: Mode = 'major';
  let beats = 4;
  let beatType = 4;
  let tempo = 0;
  let keySet = false;
  let timeSet = false;
  const measures: Measure[] = [];
  const chords: ChordSymbol[] = [];
  let chordPart = -1;
  const parts: Part[] = [];
  let timeChanged = false;
  let keyChanged = false;
  let hasRepeats = false;
  let tupletCount = 0;

  const partEls = Array.from(root.querySelectorAll(':scope > part'));
  const extents = barExtents(partEls);
  let graceCount = 0;
  partEls.forEach((partEl, pIndex) => {
    const name = partNames.get(partEl.getAttribute('id') || '') || `Part ${pIndex + 1}`;
    const notes: Note[] = [];
    const dynamics: Dynamic[] = [];
    let divisions = 1;
    let transposeChromatic = 0;
    let t = 0; // quarter offset at measure start
    let curBeats = beats;
    let curBeatType = beatType;
    let curFifths = keyFifths;
    const openTies = new Map<string, Note>();
    let isPercussion = false;
    const clefs: NonNullable<Part['clefs']> = [];
    const lyricNumbers: string[] = []; // lyric "number" attributes in order of first use -> line index

    Array.from(partEl.querySelectorAll(':scope > measure')).forEach((mEl, mIndex) => {
      let cursor = 0; // within measure, quarters
      let maxCursor = 0;
      let lastStart = 0;
      for (const el of Array.from(mEl.children)) {
        switch (el.tagName) {
          case 'attributes': {
            divisions = num(txt(el, 'divisions'), divisions);
            const fifths = txt(el, 'key > fifths');
            if (fifths !== undefined) {
              const f = num(fifths);
              const md = (txt(el, 'key > mode') as Mode) || 'major';
              if (pIndex === 0) {
                if (keySet && (f !== keyFifths)) keyChanged = true;
                curFifths = f;
                if (!keySet) { keyFifths = f; mode = md === 'minor' ? 'minor' : 'major'; keySet = true; }
              }
            }
            const b = txt(el, 'time > beats');
            if (b !== undefined) {
              curBeats = num(b.split('+')[0], 4);
              curBeatType = num(txt(el, 'time > beat-type'), 4);
              if (pIndex === 0) {
                if (timeSet && (curBeats !== beats || curBeatType !== beatType)) timeChanged = true;
                if (!timeSet) { beats = curBeats; beatType = curBeatType; timeSet = true; }
              }
            }
            const tc = txt(el, 'transpose > chromatic');
            if (tc !== undefined) transposeChromatic = num(tc) + 12 * num(txt(el, 'transpose > octave-change'));
            if (txt(el, 'clef > sign') === 'percussion') isPercussion = true;
            for (const c of Array.from(el.querySelectorAll(':scope > clef'))) {
              const at = num(c.getAttribute('number') ?? undefined, 1) - 1;
              const sign = txt(c, 'sign');
              if (!clefs[at]) clefs[at] = sign === 'F' ? 'bass' : sign === 'C' ? 'alto' : sign === 'percussion' ? 'percussion' : num(txt(c, 'clef-octave-change')) === -1 ? 'treble8vb' : 'treble';
            }
            for (let k = 0; k < num(txt(el, 'staves')); k++) clefs[k] ??= k ? 'bass' : 'treble';
            break;
          }
          case 'backup': cursor -= num(txt(el, 'duration')) / divisions; break;
          case 'forward': cursor += num(txt(el, 'duration')) / divisions; maxCursor = Math.max(maxCursor, cursor); break;
          case 'direction': {
            const offset = num(txt(el, 'offset')) / divisions;
            const sTempo = el.querySelector('sound')?.getAttribute('tempo');
            const perMin = txt(el, 'metronome > per-minute');
            if (!tempo && (sTempo || perMin)) {
              let bpm = num(sTempo ?? undefined) || num(perMin);
              const unit = txt(el, 'metronome > beat-unit');
              if (!sTempo && unit === 'half') bpm *= 2;
              if (!sTempo && unit === 'eighth') bpm /= 2;
              if (!sTempo && el.querySelector('metronome > beat-unit-dot') && unit === 'quarter') bpm *= 1.5;
              tempo = Math.round(bpm);
            }
            const dyn = el.querySelector('direction-type > dynamics > *');
            if (dyn && ['pp', 'p', 'mp', 'mf', 'f', 'ff'].includes(dyn.tagName)) {
              dynamics.push({ start: t + cursor + offset, mark: dyn.tagName as Dynamic['mark'] });
            }
            break;
          }
          case 'harmony': {
            // only take chord symbols from the first part that has them; later duplicates are ignored
            if (chordPart >= 0 && pIndex !== chordPart) break;
            chordPart = pIndex;
            const step = txt(el, 'root > root-step');
            if (!step) break;
            const alter = num(txt(el, 'root > root-alter'));
            const kindText = txt(el, 'kind') || 'major';
            const kindEl = el.querySelector('kind');
            let quality = MUSICXML_KIND[kindText] || 'maj';
            const kt = kindEl?.getAttribute('text') || '';
            if (/sus2/.test(kt)) quality = 'sus2';
            if (/add9|add2/.test(kt) || el.querySelector('degree > degree-value')?.textContent === '9') quality = quality === 'maj' ? 'add9' : quality;
            const bassStep = txt(el, 'bass > bass-step');
            const offset = num(txt(el, 'offset')) / divisions;
            chords.push({
              start: t + cursor + offset, dur: 0, root: mod12(STEP_PC[step] + alter), quality,
              bass: bassStep ? mod12(STEP_PC[bassStep] + num(txt(el, 'bass > bass-alter'))) : undefined, source: 'notated',
            });
            break;
          }
          case 'barline':
            if (el.querySelector('repeat') || el.querySelector('ending')) hasRepeats = true;
            break;
          case 'note': {
            if (el.querySelector('grace') || el.querySelector('cue')) { if (el.querySelector('grace')) graceCount++; break; }
            const isChord = !!el.querySelector('chord');
            const dur = num(txt(el, 'duration')) / divisions;
            if (el.querySelector('time-modification') && txt(el, 'time-modification > actual-notes') !== '3') tupletCount++; // triplets are written exactly
            const start = isChord ? lastStart : cursor;
            const staff = num(txt(el, 'staff'), 1);
            const voice = num(txt(el, 'voice'), 1);
            let midi: number | null = null;
            const pitch = el.querySelector('pitch');
            if (pitch) {
              midi = stepAlterOctaveToMidi(txt(pitch, 'step') || 'C', num(txt(pitch, 'alter')), num(txt(pitch, 'octave'), 4)) + transposeChromatic;
            } else if (el.querySelector('unpitched')) {
              const u = el.querySelector('unpitched')!;
              midi = stepAlterOctaveToMidi(txt(u, 'display-step') || 'C', 0, num(txt(u, 'display-octave'), 5));
              isPercussion = true;
            }
            const ties = Array.from(el.querySelectorAll(':scope > tie')).map((x) => x.getAttribute('type'));
            const lyricEls = Array.from(el.querySelectorAll(':scope > lyric'));
            if (midi !== null) {
              const key = `${midi}:${staff}:${voice}`;
              const open = openTies.get(key);
              if (open && ties.includes('stop') && Math.abs(open.start + open.dur - (t + start)) < 1e-3) {
                open.dur += dur;
                delete open.doubleDot;
                if (lyricEls.length && !hasLyrics(open)) readLyrics(open, lyricEls, lyricNumbers); // words written under the tied note
                if (!ties.includes('start')) openTies.delete(key);
              } else {
                const n: Note = { start: t + start, dur, midi, staff, voice };
                if (el.querySelectorAll(':scope > dot').length === 2) n.doubleDot = true;
                readLyrics(n, lyricEls, lyricNumbers);
                const artics = Array.from(el.querySelectorAll('articulations > *')).map((a) => a.tagName);
                const out: NonNullable<Note['artic']> = [];
                if (artics.includes('staccato')) out.push('staccato');
                if (artics.includes('accent')) out.push('accent');
                if (artics.includes('tenuto')) out.push('tenuto');
                if (el.querySelector('fermata')) out.push('fermata');
                if (artics.includes('breath-mark')) out.push('breath');
                if (out.length) n.artic = out;
                notes.push(n);
                if (ties.includes('start')) openTies.set(key, n);
              }
            }
            lastStart = start;
            if (!isChord) cursor += dur;
            maxCursor = Math.max(maxCursor, cursor);
            break;
          }
        }
      }
      if (pIndex === 0) {
        const nominal = barLength(curBeats, curBeatType);
        const implicit = mEl.getAttribute('implicit') === 'yes';
        const length = implicit || (mIndex === 0 && maxCursor > 0 && maxCursor < nominal - 1e-6) ? Math.max(maxCursor, extents[mIndex]) : Math.max(nominal, extents[mIndex]);
        const numberAttr = mEl.getAttribute('number') || String(mIndex + 1);
        measures.push({ number: Number(numberAttr.replace(/\D/g, '')) || mIndex + 1, start: t, length, implicit: implicit || length < nominal - 1e-6, time: [curBeats, curBeatType], fifths: curFifths, check: mEl.getAttribute('data-check')?.split(' ') });
        t += length;
      } else {
        const m = measures[mIndex];
        t = m ? m.start + m.length : t + maxCursor;
      }
    });

    compactLyricLines(notes);
    liftLyrics(notes);
    const instrumentId = isPercussion ? 'drums' : guessInstrumentId(name);
    const printed = !isPercussion && !transposeChromatic && clefs.length ? { clefs: Array.from(clefs, (c) => c ?? 'treble') } : {};
    parts.push({ id: uid(), instrumentId, name, ...printed, notes: notes.sort((a, b) => a.start - b.start || (b.midi ?? 0) - (a.midi ?? 0)), dynamics, hairpins: [], texts: [] });
  });

  // meter and key are kept per bar only when they really change
  for (const m of measures) {
    if (!timeChanged) delete m.time;
    if (!keyChanged) delete m.fifths;
    if (!m.check) delete m.check;
  }
  if (graceCount) warnings.push(`${graceCount} grace note(s) in the original are not copied; add them by hand if they are needed.`);

  // finalize chord durations
  chords.sort((a, b) => a.start - b.start);
  const length = measures.length ? measures[measures.length - 1].start + measures[measures.length - 1].length : 0;
  chords.forEach((c, i) => (c.dur = (chords[i + 1]?.start ?? length) - c.start));

  if (!keySet) warnings.push('No key signature found; assumed C major (the analysis will estimate the key from the notes).');
  if (!timeSet) warnings.push('No time signature found; assumed 4/4.');
  if (!tempo) { tempo = 80; warnings.push('No tempo marking found; assumed ♩ = 80. Set the real tempo in Project settings.'); }
  if (timeChanged) warnings.push('The score changes time signature; this version analyses and arranges using the first time signature only.');
  if (keyChanged) warnings.push('The score changes key signature; the analysis reports the main key and marks chromatic areas, but modulations are not yet fully tracked.');
  if (hasRepeats) warnings.push('Repeat signs/endings were found but are not expanded; the music is read straight through once.');
  if (tupletCount) warnings.push(`${tupletCount} tuplet notes found; they are kept for playback but may be quantized in generated notation.`);
  if (!parts.some((p) => p.notes.length)) warnings.push('No notes were found in the score.');

  if (audioIssues.length) {
    // chords transcribed from a recording are estimates, not the composer's symbols
    const doubtful = new Set(audioIssues.filter((i) => i.kind === 'chord-low').map((i) => i.measure));
    for (const c of chords) {
      let num = measures[0]?.number ?? 1;
      for (const m of measures) if (m.start <= c.start + 1e-6) num = m.number;
      c.source = 'inferred';
      c.confidence = doubtful.has(num) ? 0.35 : 0.75;
    }
  }
  return { title, composer, keyFifths, mode, beats, beatType, tempo, measures, chords, parts, sections: [], length, importWarnings: warnings };
}
