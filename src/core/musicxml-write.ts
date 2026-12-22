import { getSyl, hasLyrics } from './lyrics';
import type { Note, Part, Score } from './model';
import { DUR_NAMES, KIND_FOR_QUALITY, mod12, spellMidi, PC_NAMES_SHARP, PC_NAMES_FLAT } from './theory';
import { DRUM_DISPLAY, DRUM_MIDI, INSTRUMENTS, type Clef } from '../arrange/instruments';

const DIV = 24; // divisions per quarter

export interface WriteOptions {
  partIds?: string[];        // subset (individual part export)
  concertPitch?: boolean;    // true = C score (no transposition)
  includeChordsInAllParts?: boolean;
  markChecks?: boolean;      // colour the bars that still have to be compared with the original
}

const esc = (s: string) => s.normalize('NFC').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function clefXml(clef: Clef, number?: number) {
  const n = number ? ` number="${number}"` : '';
  switch (clef) {
    case 'treble': return `<clef${n}><sign>G</sign><line>2</line></clef>`;
    case 'bass': return `<clef${n}><sign>F</sign><line>4</line></clef>`;
    case 'alto': return `<clef${n}><sign>C</sign><line>3</line></clef>`;
    case 'treble8vb': return `<clef${n}><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>`;
    case 'percussion': return `<clef${n}><sign>percussion</sign></clef>`;
  }
}

/** written key signature for a transposing instrument */
export function writtenFifths(concertFifths: number, transpose: number) {
  const t = mod12(transpose);
  let tf = mod12(t * 7);
  if (tf > 6) tf -= 12;
  let f = concertFifths + tf;
  if (f > 6) f -= 12;
  if (f < -6) f += 12;
  return f;
}

/** Split a duration at a position into notatable pieces (quarters). */
export function splitDuration(pos: number, dur: number): number[] {
  const out: number[] = [];
  let p = pos;
  let r = dur;
  let guard = 0;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const onGrid = (x: number, g: number) => near(x / g, Math.round(x / g));
  while (r > 1e-6 && guard++ < 64) {
    let chosen = 0;
    // triplets: positions or lengths on a third (sixth) of a beat but not on the plain grid
    const third = (x: number) => onGrid(x, 1 / 6) && !onGrid(x, 0.5);
    if (third(p) || (third(r) && r < 1)) {
      const long = near(r, 2 / 3) ? onGrid(p % 2, 2 / 3) : near(r, 4 / 3) ? onGrid(p % 4, 4 / 3) : false;
      const toBeat = Math.floor(p + 1 + 1e-4) - p;
      const room = long ? r : Math.min(r, toBeat);
      const q = [4 / 3, 2 / 3, 1 / 3, 1 / 6].find((x) => x <= room + 1e-4);
      if (q && onGrid(room, 1 / 6)) { out.push(q); p += q; r -= q; continue; }
    }
    for (const [q] of DUR_NAMES) {
      if (q > r + 1e-6) continue;
      const dotted = [6, 3, 1.5, 0.75, 0.375].includes(q);
      const base = dotted ? q / 1.5 : q;
      const on = (g: number) => Math.abs(p / g - Math.round(p / g)) < 1e-6;
      const ok = dotted ? on(Math.min(2 * base, 1)) || on(q) : on(Math.min(base, 1));
      if (ok) { chosen = q; break; }
    }
    if (!chosen) {
      // off-grid (tuplets/odd quantization): take the smallest value and absorb the remainder
      chosen = r < 0.125 ? r : 0.125;
    }
    if (r - chosen < 0.1 && r - chosen > 1e-6 && !DUR_NAMES.some(([q]) => Math.abs(q - (r - chosen)) < 1e-6)) chosen = r;
    out.push(chosen);
    p += chosen;
    r -= chosen;
  }
  return out;
}

/** 3-in-the-time-of-2 value: the written note is 1.5 times as long */
const isTriplet = (q: number) => [4 / 3, 2 / 3, 1 / 3, 1 / 6].some((x) => Math.abs(x - q) < 1e-4);

/** Put one bracket over each complete triplet group (marked notes that add up to half beats). */
function closeTuplets(xml: string[]): string[] {
  let sum = 0;
  let open = false;
  let last = -1;
  const T = /<!--t([\d.]+)-->/;
  const set = (i: number, tag: string) => { xml[i] = xml[i].replace(T, (m) => tag + m); };
  const done = () => { if (last >= 0 && open) set(last, '<tuplet type="stop"/>'); open = false; sum = 0; };
  xml.forEach((x, i) => {
    const m = T.exec(x);
    if (!m) { if (x.startsWith('<note') && !x.includes('<chord/>')) done(); return; }
    if (!open) { set(i, '<tuplet type="start" bracket="yes"/>'); open = true; }
    sum += Number(m[1]);
    last = i;
    if (Math.abs(sum * 2 - Math.round(sum * 2)) < 1e-3) done();
  });
  done();
  return xml.map((x) => x.replace(T, ''));
}
const TRIPLET = '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>';

function typeFor(q: number): [string, number] {
  if (isTriplet(q)) return typeFor(q * 1.5);
  if ([7, 3.5, 1.75, 0.875].some((x) => Math.abs(x - q) < 1e-6)) return [typeFor(q / 1.75)[0], 2];
  const found = DUR_NAMES.find(([d]) => Math.abs(d - q) < 1e-6);
  if (found) return [found[1], found[2]];
  // nearest lower
  const lower = DUR_NAMES.find(([d]) => d <= q) || DUR_NAMES[DUR_NAMES.length - 1];
  return [lower[1], lower[2]];
}

interface Cluster { start: number; dur: number; notes: Note[] }

/** Build non-overlapping chord clusters for a single staff+voice. */
function clusters(notes: Note[]): Cluster[] {
  const byStart = new Map<number, Note[]>();
  for (const n of notes) {
    if (n.midi === null && !n.drum) continue;
    const k = Math.round(n.start * DIV) / DIV;
    if (!byStart.has(k)) byStart.set(k, []);
    byStart.get(k)!.push(n);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  return starts.map((s, i) => {
    const ns = byStart.get(s)!;
    let dur = Math.min(...ns.map((n) => n.dur));
    const next = starts[i + 1];
    if (next !== undefined && s + dur > next) dur = next - s;
    dur = Math.max(1 / DIV, Math.round(dur * DIV) / DIV);
    // de-duplicate identical pitches
    const seen = new Set<string>();
    const uniq = ns.filter((n) => { const k = n.drum ?? String(n.midi); if (seen.has(k)) return false; seen.add(k); return true; });
    return { start: s, dur, notes: uniq };
  });
}

function partStaffVoices(part: Part, staves: number) {
  // returns staff -> voice -> notes
  const map = new Map<number, Map<number, Note[]>>();
  for (let s = 1; s <= staves; s++) map.set(s, new Map());
  for (const n of part.notes) {
    const s = Math.min(staves, Math.max(1, n.staff ?? 1));
    const v = n.voice ?? 1;
    const sm = map.get(s)!;
    if (!sm.has(v)) sm.set(v, []);
    sm.get(v)!.push(n);
  }
  for (const sm of map.values()) if (sm.size === 0) sm.set(1, []);
  return map;
}

function chordSymbolXml(c: Score['chords'][number], fifthsWritten: number, transpose: number) {
  const names = fifthsWritten < 0 ? PC_NAMES_FLAT : PC_NAMES_SHARP;
  const root = mod12(c.root + transpose);
  const nm = names[root];
  const alter = nm.length > 1 ? (nm[1] === '#' ? 1 : -1) : 0;
  let bass = '';
  if (c.bass !== undefined && c.bass !== c.root) {
    const b = names[mod12(c.bass + transpose)];
    bass = `<bass><bass-step>${b[0]}</bass-step>${b.length > 1 ? `<bass-alter>${b[1] === '#' ? 1 : -1}</bass-alter>` : ''}</bass>`;
  }
  const kind = KIND_FOR_QUALITY[c.quality];
  const kindText = c.quality === 'add9' ? ' text="add9"' : c.quality === '7sus4' ? ' text="7sus4"' : c.quality === 'sus2' ? ' text="sus2"' : '';
  const degree = c.quality === 'add9' ? '<degree><degree-value>9</degree-value><degree-alter>0</degree-alter><degree-type>add</degree-type></degree>' :
    c.quality === '7sus4' ? '<degree><degree-value>4</degree-value><degree-alter>0</degree-alter><degree-type>add</degree-type></degree>' : '';
  return `<harmony><root><root-step>${nm[0]}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind${kindText}>${kind}</kind>${bass}${degree}</harmony>`;
}

export function scoreToMusicXML(score: Score, opts: WriteOptions = {}): string {
  const parts = score.parts.filter((p) => !opts.partIds || opts.partIds.includes(p.id));
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
  out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
  out.push('<score-partwise version="4.0">');
  out.push(`<work><work-title>${esc(score.title)}</work-title></work>`);
  out.push(`<identification>${score.composer ? `<creator type="composer">${esc(score.composer)}</creator>` : ''}<encoding><software>Hoa Am Phoi Khi Studio</software></encoding></identification>`);
  out.push('<part-list>');
  parts.forEach((p, i) => {
    const inst = INSTRUMENTS[p.instrumentId];
    out.push(`<score-part id="P${i + 1}"><part-name>${esc(p.name)}</part-name>`);
    if (inst?.family === 'drums' || inst?.family === 'percussion') {
      for (const [k, m] of Object.entries(DRUM_MIDI)) out.push(`<score-instrument id="P${i + 1}-${k}"><instrument-name>${k}</instrument-name></score-instrument>`);
      for (const [k, m] of Object.entries(DRUM_MIDI)) out.push(`<midi-instrument id="P${i + 1}-${k}"><midi-channel>10</midi-channel><midi-unpitched>${m + 1}</midi-unpitched></midi-instrument>`);
    } else {
      out.push(`<score-instrument id="P${i + 1}-I1"><instrument-name>${esc(inst?.name ?? p.name)}</instrument-name></score-instrument>`);
      out.push(`<midi-instrument id="P${i + 1}-I1"><midi-channel>${(i % 15) + 1 >= 10 ? (i % 15) + 2 : (i % 15) + 1}</midi-channel><midi-program>${(inst?.gmProgram ?? 0) + 1}</midi-program></midi-instrument>`);
    }
    out.push('</score-part>');
  });
  out.push('</part-list>');

  const chordFamilies = new Set(['keyboard', 'guitar', 'bass', 'synth']);
  const chordPartIndex = parts.findIndex((p) => chordFamilies.has(INSTRUMENTS[p.instrumentId]?.family));

  parts.forEach((part, pi) => {
    const inst = INSTRUMENTS[part.instrumentId] ?? INSTRUMENTS.piano;
    const isDrum = inst.family === 'drums' || inst.family === 'percussion';
    const transpose = opts.concertPitch && inst.transpose % 12 !== 0 ? (inst.transpose >= 12 ? 12 : 0) : inst.transpose;
    const octaveOnly = transpose % 12 === 0;
    const clefs = part.clefs?.length && !transpose ? part.clefs : inst.clefs;
    const staves = clefs.length;
    const showChords = opts.includeChordsInAllParts || chordFamilies.has(inst.family) || (pi === (chordPartIndex < 0 ? 0 : chordPartIndex));
    const sv = partStaffVoices(part, staves);
    // pre-cluster
    const clusterMap = new Map<string, Cluster[]>();
    for (const [s, vm] of sv) for (const [v, ns] of vm) clusterMap.set(`${s}:${v}`, clusters(ns));

    out.push(`<part id="P${pi + 1}">`);
    score.measures.forEach((m, mi) => {
      out.push(`<measure number="${m.number}"${m.implicit ? ' implicit="yes"' : ''}>`);
      if (mi === 0) {
        out.push('<attributes>');
        out.push(`<divisions>${DIV}</divisions>`);
        out.push(`<key><fifths>${octaveOnly || isDrum ? (isDrum ? 0 : m.fifths ?? score.keyFifths) : writtenFifths(m.fifths ?? score.keyFifths, transpose)}</fifths><mode>${score.mode}</mode></key>`);
        out.push(`<time><beats>${m.time?.[0] ?? score.beats}</beats><beat-type>${m.time?.[1] ?? score.beatType}</beat-type></time>`);
        if (staves > 1) out.push(`<staves>${staves}</staves>`);
        clefs.forEach((c, ci) => out.push(clefXml(c, staves > 1 ? ci + 1 : undefined)));
        if (transpose && !isDrum) {
          const oct = Math.floor(transpose / 12);
          const chrom = transpose - oct * 12;
          const diatonicMap = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
          out.push(`<transpose><diatonic>${-diatonicMap[chrom]}</diatonic><chromatic>${-chrom}</chromatic>${oct ? `<octave-change>${-oct}</octave-change>` : ''}</transpose>`);
        }
        out.push('</attributes>');
        // tempo marking on the first part only
        if (pi === 0) out.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${score.tempo}</per-minute></metronome></direction-type><sound tempo="${score.tempo}"/></direction>`);
      }
      const prev = score.measures[mi - 1];
      const time = m.time ?? [score.beats, score.beatType];
      const conc = m.fifths ?? score.keyFifths;
      if (prev) {
        const pt = prev.time ?? [score.beats, score.beatType];
        const newKey = !isDrum && conc !== (prev.fifths ?? score.keyFifths);
        const newTime = time[0] !== pt[0] || time[1] !== pt[1];
        if (newKey || newTime) out.push(`<attributes>${newKey ? `<key><fifths>${octaveOnly ? conc : writtenFifths(conc, transpose)}</fifths></key>` : ''}${newTime ? `<time><beats>${time[0]}</beats><beat-type>${time[1]}</beat-type></time>` : ''}</attributes>`);
      }
      const fifths = isDrum ? 0 : octaveOnly ? conc : writtenFifths(conc, transpose);
      const color = opts.markChecks && m.check?.length ? ' color="#C62828"' : '';
      const mEnd = m.start + m.length;
      // rehearsal marks + section labels
      const sec = score.sections.find((s) => Math.abs(s.start - m.start) < 1e-6);
      if (sec) {
        out.push(`<direction placement="above"><direction-type>${sec.rehearsal ? `<rehearsal>${esc(sec.rehearsal)}</rehearsal>` : ''}${pi === 0 || opts.partIds ? `<words font-weight="bold">${esc(sec.label)}</words>` : ''}</direction-type></direction>`);
      }
      // texts, dynamics, hairpins in this measure (as directions with offsets is fragile, so we place them before
      // the notes using <offset>)
      const dirs: string[] = [];
      for (const d of part.dynamics) if (d.start >= m.start - 1e-6 && d.start < mEnd - 1e-6) {
        dirs.push(`<direction placement="below"><direction-type><dynamics><${d.mark}/></dynamics></direction-type>${offsetXml(d.start - m.start)}${staves > 1 ? `<staff>${d.staff ?? 1}</staff>` : ''}</direction>`);
      }
      for (const h of part.hairpins) {
        if (h.start >= m.start - 1e-6 && h.start < mEnd - 1e-6) dirs.push(`<direction placement="below"><direction-type><wedge type="${h.type}" number="1"/></direction-type>${offsetXml(h.start - m.start)}</direction>`);
        if (h.end > m.start + 1e-6 && h.end <= mEnd + 1e-6) dirs.push(`<direction placement="below"><direction-type><wedge type="stop" number="1"/></direction-type>${offsetXml(Math.min(h.end, mEnd - 0.01) - m.start)}</direction>`);
      }
      for (const tx of part.texts) if (tx.start >= m.start - 1e-6 && tx.start < mEnd - 1e-6) {
        dirs.push(`<direction placement="above"><direction-type><words font-style="italic">${esc(tx.text)}</words></direction-type>${offsetXml(tx.start - m.start)}</direction>`);
      }
      out.push(...dirs);

      let first = true;
      for (const [staff, vm] of sv) {
        for (const [voice] of vm) {
          if (!first) out.push(`<backup><duration>${Math.round(m.length * DIV)}</duration></backup>`);
          const vnum = (staff - 1) * 4 + voice;
          const cls = clusterMap.get(`${staff}:${voice}`)!;
          let pos = m.start;
          const from = out.length;
          // chord symbols only in the first voice of the first staff
          const symbols = first && showChords ? score.chords.filter((c) => c.start >= m.start - 1e-6 && c.start < mEnd - 1e-6) : [];
          let symIdx = 0;
          const emitSymbolsUpTo = (tpos: number) => {
            while (symIdx < symbols.length && symbols[symIdx].start <= tpos + 1e-6) {
              out.push(chordSymbolXml(symbols[symIdx], fifths, octaveOnly ? 0 : transpose));
              symIdx++;
            }
          };
          const emitRest = (from: number, to: number) => {
            // split rests at chord-symbol positions so symbols attach correctly
            const cuts = [from, ...symbols.map((s) => s.start).filter((s) => s > from + 1e-6 && s < to - 1e-6), to];
            for (let c = 0; c < cuts.length - 1; c++) {
              emitSymbolsUpTo(cuts[c]);
              const wholeMeasure = Math.abs(cuts[c] - m.start) < 1e-6 && Math.abs(cuts[c + 1] - mEnd) < 1e-6 && !m.implicit;
              if (wholeMeasure) {
                out.push(`<note><rest measure="yes"/><duration>${Math.round(m.length * DIV)}</duration><voice>${vnum}</voice>${staves > 1 ? `<staff>${staff}</staff>` : ''}</note>`);
                continue;
              }
              let p = cuts[c] - m.start;
              for (const d of splitDuration(p, cuts[c + 1] - cuts[c])) {
                const [type, dots] = typeFor(d);
                out.push(`<note><rest/><duration>${Math.round(d * DIV)}</duration><voice>${vnum}</voice><type>${type}</type>${'<dot/>'.repeat(dots)}${isTriplet(d) ? TRIPLET : ''}${staves > 1 ? `<staff>${staff}</staff>` : ''}${isTriplet(d) ? `<notations><!--t${d}--></notations>` : ''}</note>`);
                p += d;
              }
            }
          };
          for (const cl of cls) {
            const cEnd = cl.start + cl.dur;
            if (cEnd <= m.start + 1e-6 || cl.start >= mEnd - 1e-6) continue;
            const segStart = Math.max(cl.start, m.start);
            const segEnd = Math.min(cEnd, mEnd);
            if (segStart > pos + 1e-6) emitRest(pos, segStart);
            emitSymbolsUpTo(segStart);
            const two = cl.notes[0].doubleDot && segEnd - segStart === cl.dur && [7, 3.5, 1.75, 0.875].some((x) => Math.abs(x - cl.dur) < 1e-6);
            const pieces = two ? [cl.dur] : splitDuration(segStart - m.start, segEnd - segStart);
            const tiedFromBefore = cl.start < m.start - 1e-6;
            const tiedAfter = cEnd > mEnd + 1e-6;
            let p = segStart;
            pieces.forEach((d, k) => {
              const tieStop = k > 0 || tiedFromBefore;
              const tieStart = k < pieces.length - 1 || tiedAfter;
              const [type, dots] = typeFor(d);
              const worded = cl.notes.find(hasLyrics); // the words of a chord belong to its first <note>
              cl.notes.forEach((n, ni) => {
                out.push(noteXml(n, ni > 0, d, type, dots, vnum, staves > 1 ? staff : 0, tieStart, tieStop, fifths, transpose, isDrum, pi, k === 0 && !tiedFromBefore, worded, color));
              });
              p += d;
            });
            pos = segEnd;
          }
          if (pos < mEnd - 1e-6) emitRest(pos, mEnd);
          emitSymbolsUpTo(mEnd);
          out.push(...closeTuplets(out.splice(from)));
          first = false;
        }
      }
      if (mi === score.measures.length - 1) out.push('<barline location="right"><bar-style>light-heavy</bar-style></barline>');
      out.push('</measure>');
    });
    out.push('</part>');
  });
  out.push('</score-partwise>');
  return out.join('\n');
}

function offsetXml(q: number) {
  const d = Math.round(q * DIV);
  return d ? `<offset>${d}</offset>` : '';
}

function noteXml(n: Note, chord: boolean, d: number, type: string, dots: number, voice: number, staff: number, tieStart: boolean, tieStop: boolean,
  fifths: number, transpose: number, isDrum: boolean, pi: number, firstPiece: boolean, worded?: Note, color = '') {
  const parts: string[] = [`<note${color}>`];
  if (chord) parts.push('<chord/>');
  if (isDrum) {
    const key = n.drum ?? 'snare';
    const [step, oct] = DRUM_DISPLAY[key] ?? ['C', 5];
    parts.push(`<unpitched><display-step>${step}</display-step><display-octave>${oct}</display-octave></unpitched>`);
  } else {
    const written = (n.midi ?? 60) + transpose;
    const sp = spellMidi(written, fifths);
    parts.push(`<pitch><step>${sp.step}</step>${sp.alter ? `<alter>${sp.alter}</alter>` : ''}<octave>${sp.octave}</octave></pitch>`);
  }
  parts.push(`<duration>${Math.round(d * DIV)}</duration>`);
  if (tieStop) parts.push('<tie type="stop"/>');
  if (tieStart) parts.push('<tie type="start"/>');
  if (isDrum) parts.push(`<instrument id="P${pi + 1}-${n.drum ?? 'snare'}"/>`);
  parts.push(`<voice>${voice}</voice><type>${type}</type>${'<dot/>'.repeat(dots)}${isTriplet(d) ? TRIPLET : ''}`);
  if (isDrum) {
    const head = DRUM_DISPLAY[n.drum ?? 'snare']?.[2];
    parts.push(`<stem>${['kick', 'tomLow'].includes(n.drum ?? '') ? 'down' : 'up'}</stem>`);
    if (head) parts.push(`<notehead>${head}</notehead>`);
  }
  if (staff) parts.push(`<staff>${staff}</staff>`);
  const notations: string[] = [];
  if (tieStop) notations.push('<tied type="stop"/>');
  if (tieStart) notations.push('<tied type="start"/>');
  if (firstPiece && n.artic?.length && !chord) {
    const a = n.artic.filter((x) => ['staccato', 'accent', 'tenuto', 'breath'].includes(x)).map((x) => (x === 'breath' ? '<breath-mark/>' : `<${x}/>`));
    if (n.artic.includes('marcato')) a.push('<strong-accent/>');
    if (a.length) notations.push(`<articulations>${a.join('')}</articulations>`);
  }
  if (!chord && n.artic?.includes('fermata') && !tieStart) notations.push('<fermata type="upright"/>');
  if (!chord && isTriplet(d)) notations.push(`<!--t${d}-->`);
  if (notations.length) parts.push(`<notations>${notations.join('')}</notations>`);
  if (firstPiece && !chord && worded) {
    const lines = 1 + (worded.moreLyrics?.length ?? 0);
    for (let l = 0; l < lines; l++) {
      const s = getSyl(worded, l);
      if (s) parts.push(`<lyric number="${l + 1}"><syllabic>${s.syllabic}</syllabic><text>${esc(s.text)}</text>${s.extend && (s.syllabic === 'single' || s.syllabic === 'end') ? '<extend/>' : ''}</lyric>`);
    }
  }
  parts.push('</note>');
  return parts.join('');
}
