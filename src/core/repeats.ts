// Expands repeat signs, 1st/2nd endings and D.C./D.S. (al Fine / al Coda)
// in a partwise MusicXML document, so the score is read in playing order
// exactly as a band plays it. Lyrics inside a repeated passage follow the
// engraving convention: the 1st time sings lyric line 1, the 2nd time line 2…

import { detectLang } from './lyrics';

interface MeasureInfo {
  fwd: boolean;
  bwd: number;            // 0 = none, else total times the passage is played
  volta?: number[];       // ending numbers this measure belongs to
  segno: boolean;
  coda: boolean;
  toCoda: boolean;
  fine: boolean;
  daCapo: boolean;
  dalSegno: boolean;
}

export interface PlayStep { index: number; pass: number; repeated: boolean }

const words = (m: Element) => Array.from(m.querySelectorAll('direction-type > words')).map((w) => (w.textContent ?? '').trim());

function info(m: Element): MeasureInfo {
  const bars = Array.from(m.querySelectorAll(':scope > barline'));
  const rep = (dir: string) => bars.map((b) => b.querySelector('repeat')).find((r) => r?.getAttribute('direction') === dir);
  const back = rep('backward');
  const ws = words(m);
  const sound = Array.from(m.querySelectorAll('sound'));
  const has = (attr: string) => sound.some((s) => s.hasAttribute(attr));
  let volta: number[] | undefined;
  for (const b of bars) {
    const e = b.querySelector('ending');
    if (e && e.getAttribute('type') === 'start') volta = (e.getAttribute('number') ?? '1').split(/[,\s]+/).map(Number).filter((x) => x > 0);
  }
  return {
    fwd: !!rep('forward'),
    bwd: back ? Math.max(2, Number(back.getAttribute('times')) || 2) : 0,
    volta,
    segno: !!m.querySelector('direction-type > segno') || has('segno'),
    coda: !!m.querySelector('direction-type > coda') || has('coda'),
    toCoda: has('tocoda') || ws.some((w) => /to\s*coda/i.test(w)),
    fine: has('fine') || ws.some((w) => /^fine\.?$/i.test(w)),
    daCapo: has('dacapo') || ws.some((w) => /\bD\.?\s*C\.?(\s|$)|da\s*capo/i.test(w)),
    dalSegno: has('dalsegno') || ws.some((w) => /\bD\.?\s*S\.?(\s|$)|dal\s*segno/i.test(w)),
  };
}

/** Playing order of the measures of one part. */
export function playOrder(measures: Element[]): PlayStep[] {
  const n = measures.length;
  const inf = measures.map(info);
  // an ending bracket continues until a measure with an ending stop/discontinue
  let open: number[] | undefined;
  measures.forEach((m, i) => {
    if (inf[i].volta) open = inf[i].volta;
    else if (open) inf[i].volta = open;
    const stop = Array.from(m.querySelectorAll(':scope > barline > ending')).some((e) => ['stop', 'discontinue'].includes(e.getAttribute('type') ?? ''));
    if (stop) open = undefined;
  });
  const nextBwd = (i: number) => { for (let j = i; j < n; j++) { if (j > i && inf[j].fwd) return -1; if (inf[j].bwd) return j; } return -1; };
  const out: PlayStep[] = [];
  let i = 0;
  let pass = 1;
  let sectionStart = 0;
  let jumped = false;
  let guard = 0;
  const maxVolta = (v: number[]) => Math.max(...v);
  while (i < n && guard++ < 20000) {
    const m = inf[i];
    if (m.fwd && !(i === sectionStart && pass > 1)) { sectionStart = i; pass = 1; }
    if (m.volta) {
      const want = jumped ? maxVolta(m.volta) : pass;
      const allVoltas = new Set(inf.filter((x) => x.volta).flatMap((x) => x.volta!));
      if (!m.volta.includes(want) && !(jumped && !allVoltas.has(want))) { i++; continue; }
    }
    const repeated = !jumped && (nextBwd(i) >= 0 || !!m.volta);
    out.push({ index: i, pass: m.volta && !jumped ? pass : repeated ? pass : 1, repeated });
    if (jumped && m.fine) break;
    if (jumped && m.toCoda) {
      const c = inf.findIndex((x, k) => k > i && x.coda);
      if (c >= 0) { i = c; continue; }
    }
    if (m.bwd && !jumped) {
      if (pass < m.bwd) { pass++; i = sectionStart; continue; }
      pass = 1;
      sectionStart = i + 1;
    }
    if (!jumped && (m.daCapo || m.dalSegno)) {
      jumped = true;
      pass = 1;
      const s = m.dalSegno ? inf.findIndex((x) => x.segno) : 0;
      i = Math.max(0, s);
      sectionStart = i;
      continue;
    }
    i++;
  }
  return out;
}

const lineNo = (l: Element) => Number(l.getAttribute('number') || '1');

/**
 * More lyric lines than times through usually means each verse is printed in two
 * languages. Returns, per pass, the lines sung then; null = one line per pass.
 */
function bilingualPasses(measures: Element[], passes: number): number[][] | null {
  const text = new Map<number, string[]>();
  for (const m of measures) for (const l of Array.from(m.querySelectorAll('note > lyric'))) {
    const k = lineNo(l);
    if (!text.has(k)) text.set(k, []);
    text.get(k)!.push(l.querySelector('text')?.textContent ?? '');
  }
  const nums = [...text.keys()].sort((a, b) => a - b);
  if (nums.length !== passes * 2) return null;
  const lang = nums.map((k) => detectLang(text.get(k)!.join(' ')));
  if (new Set(lang).size !== 2) return null;
  const a = nums.filter((_, i) => lang[i] === lang[0]), b = nums.filter((_, i) => lang[i] !== lang[0]);
  return a.length === b.length ? a.map((x, i) => [x, b[i]]) : null;
}

/** Keep, on every note of a repeated measure, only the lyric line(s) sung on this pass (renumbered from 1). */
function pickLyricLine(m: Element, pass: number, pairs: number[][] | null) {
  if (pairs && pairs[pass - 1]) {
    // an ending printed with one line per language has lines 1 and 2 only
    const present = new Set(Array.from(m.querySelectorAll('note > lyric')).map(lineNo));
    const want = pairs[pass - 1].some((x) => present.has(x)) ? pairs[pass - 1] : pairs[0];
    for (const l of Array.from(m.querySelectorAll('note > lyric'))) {
      const at = want.indexOf(lineNo(l));
      if (at < 0) l.remove(); else l.setAttribute('number', String(at + 1));
    }
    return;
  }
  for (const note of Array.from(m.querySelectorAll(':scope > note'))) {
    const ls = Array.from(note.querySelectorAll(':scope > lyric'));
    if (ls.length < 2 && !(ls.length === 1 && pass > 1)) continue;
    const num = lineNo;
    const keep = ls.find((l) => num(l) === pass) ?? (ls.some((l) => num(l) > 1) ? undefined : ls.find((l) => num(l) === 1));
    for (const l of ls) if (l !== keep) l.remove();
    keep?.setAttribute('number', '1');
  }
}

/**
 * Rewrites the document in playing order. Returns a warning to show the user,
 * or null when the score has no repeats or jumps.
 */
export function expandRepeats(root: Element): string[] | null {
  const parts = Array.from(root.querySelectorAll(':scope > part'));
  if (!parts.length) return null;
  const first = Array.from(parts[0].querySelectorAll(':scope > measure'));
  const order = playOrder(first);
  const identity = order.length === first.length && order.every((s, k) => s.index === k);
  if (identity) return null;
  const hadPickup = first[0]?.getAttribute('implicit') === 'yes' || first[0]?.getAttribute('number') === '0';
  let multiLine = false;
  let dropped = 0;
  const maxPass = Math.max(1, ...order.map((s) => s.pass));
  for (const part of parts) {
    const ms = Array.from(part.querySelectorAll(':scope > measure'));
    const repeatedBars = [...new Set(order.filter((s) => s.repeated).map((s) => s.index))].map((k) => ms[k]).filter(Boolean);
    const pairs = bilingualPasses(repeatedBars, maxPass);
    const lines = Math.max(0, ...repeatedBars.flatMap((m) => Array.from(m.querySelectorAll('note > lyric')).map(lineNo)));
    if (!pairs && lines > maxPass) dropped = Math.max(dropped, lines - maxPass);
    const clones = order.map((s, k) => {
      const src = ms[s.index];
      if (!src) return null;
      const c = src.cloneNode(true) as Element;
      // repeat signs, endings and jump words are now played out
      c.querySelectorAll(':scope > barline > repeat, :scope > barline > ending').forEach((e) => e.remove());
      c.querySelectorAll('sound').forEach((x) => ['dacapo', 'dalsegno', 'tocoda', 'fine', 'segno', 'coda'].forEach((a) => x.removeAttribute(a)));
      if (s.repeated) {
        if (c.querySelector('note > lyric[number="2"]')) multiLine = true;
        pickLyricLine(c, s.pass, pairs);
      }
      if (k > 0 && s.index === 0) c.removeAttribute('implicit');
      c.setAttribute('number', String(hadPickup ? k : k + 1));
      return c;
    });
    ms.forEach((m) => m.remove());
    for (const c of clones) if (c) part.appendChild(c);
  }
  const out = [`Repeat signs, endings and D.C./D.S. were written out in playing order (${first.length} printed measures → ${order.length} played measures; measures are numbered in playing order).`];
  if (multiLine) out.push('In repeated passages the 1st time uses lyric line 1 and the 2nd time lyric line 2. Check the lyrics in the Lyrics tab.');
  if (dropped) out.push(`The repeated passage has ${dropped} more lyric line(s) than times it is played; those lines were left out. Add them in the Lyrics tab.`);
  return out;
}
