// Checks MusicXML produced by optical music recognition (OMR) and records the
// passages a musician should verify against the printed page. Nothing here
// changes notes: the app never "repairs" OMR output by guessing; it only marks
// measures whose content is internally inconsistent.
//
// The findings are stored inside the MusicXML itself as
// <identification><miscellaneous><miscellaneous-field name="omr-review">…
// so they survive saving, syncing and re-opening the file, and the parser turns
// them back into import warnings.

import { en } from '../ui/i18n';

export type OmrIssueKind = 'overfull' | 'underfull' | 'range' | 'empty-part' | 'merge' | 'lyrics' | 'engine' | 'engine-measure';

export interface OmrIssue {
  kind: OmrIssueKind;
  measure?: number;     // printed measure number (1-based, sequential after merge)
  part?: string;        // part name
  detail?: string;      // e.g. "3.5/4"
}

const FIELD = 'omr-review';

function directChildren(el: Element, tag: string): Element[] {
  return Array.from(el.children).filter((c) => c.tagName === tag);
}
function childText(el: Element, tag: string): string | undefined {
  return directChildren(el, tag)[0]?.textContent?.trim();
}

/** Joins several Audiveris "movements" (one per page break or score break) into one score. */
export function mergeMovements(xmls: string[]): { xml: string; issues: OmrIssue[] } {
  if (xmls.length <= 1) return { xml: xmls[0] ?? '', issues: [] };
  const parser = new DOMParser();
  const docs = xmls.map((x) => parser.parseFromString(x, 'application/xml'));
  const base = docs[0];
  const baseParts = Array.from(base.documentElement.querySelectorAll(':scope > part'));
  const issues: OmrIssue[] = [];
  docs.slice(1).forEach((d, i) => {
    const parts = Array.from(d.documentElement.querySelectorAll(':scope > part'));
    if (parts.length !== baseParts.length) {
      issues.push({ kind: 'merge', detail: `${i + 2}` });
      return;
    }
    parts.forEach((p, k) => {
      directChildren(p, 'measure').forEach((m) => baseParts[k].appendChild(base.importNode(m, true)));
    });
  });
  // sequential numbering so warnings point at the right bar
  baseParts.forEach((p) => directChildren(p, 'measure').forEach((m, i) => m.setAttribute('number', String(i + 1))));
  return { xml: new XMLSerializer().serializeToString(base), issues };
}

/**
 * Inspects recognized MusicXML. Returns the same MusicXML with the findings
 * embedded, plus the findings themselves.
 */
export function reviewOmrMusicXML(xml: string, extra: OmrIssue[] = [], fileTitle?: string): { xml: string; issues: OmrIssue[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('The recognized score is not valid MusicXML.');
  const root = doc.documentElement;
  // Audiveris names the movement after the (ASCII-only) uploaded file name;
  // put back the real title with its Vietnamese accents.
  if (fileTitle && !root.querySelector(':scope > work > work-title')) {
    let mt = root.querySelector(':scope > movement-title');
    const ascii = fileTitle.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
    const cur = mt?.textContent?.trim() ?? '';
    if (!cur || cur === ascii || /^[A-Za-z0-9-]*_[A-Za-z0-9_-]*$/.test(cur)) {
      if (!mt) {
        mt = doc.createElement('movement-title');
        const prev = root.querySelector(':scope > movement-number') ?? root.querySelector(':scope > work');
        root.insertBefore(mt, prev ? prev.nextElementSibling : root.firstElementChild);
      }
      mt.textContent = fileTitle;
    }
  }
  const issues: OmrIssue[] = [...extra];
  const names = new Map<string, string>();
  root.querySelectorAll('part-list > score-part').forEach((sp) => names.set(sp.getAttribute('id') || '', sp.querySelector('part-name')?.textContent?.trim() || 'Part'));
  let anyLyric = false;

  Array.from(root.querySelectorAll(':scope > part')).forEach((part, pIndex) => {
    const partName = names.get(part.getAttribute('id') || '') || `Part ${pIndex + 1}`;
    let divisions = 1;
    let beats = 4;
    let beatType = 4;
    let noteCount = 0;
    const measures = directChildren(part, 'measure');
    measures.forEach((m, mIndex) => {
      const number = Number((m.getAttribute('number') || '').replace(/\D/g, '')) || mIndex + 1;
      // voice -> total duration (divisions) and the staff it lives on
      const totals = new Map<string, number>();
      const voiceStaff = new Map<string, string>();
      for (const el of Array.from(m.children)) {
        if (el.tagName === 'attributes') {
          const d = childText(el, 'divisions');
          if (d) divisions = Number(d) || divisions;
          const time = directChildren(el, 'time')[0];
          if (time) {
            beats = Number((childText(time, 'beats') || '4').split('+').reduce((a, b) => a + Number(b), 0)) || 4;
            beatType = Number(childText(time, 'beat-type')) || 4;
          }
        } else if (el.tagName === 'note') {
          if (directChildren(el, 'grace').length || directChildren(el, 'cue').length) continue;
          if (directChildren(el, 'lyric').length) anyLyric = true;
          const pitch = directChildren(el, 'pitch')[0];
          if (pitch) {
            noteCount++;
            const step = childText(pitch, 'step') || 'C';
            const oct = Number(childText(pitch, 'octave') ?? 4);
            const alter = Number(childText(pitch, 'alter') ?? 0);
            const midi = 12 * (oct + 1) + ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as Record<string, number>)[step] + alter;
            if (midi < 28 || midi > 100) issues.push({ kind: 'range', measure: number, part: partName });
          }
          if (directChildren(el, 'chord').length) continue;
          const voice = childText(el, 'voice') || '1';
          voiceStaff.set(voice, childText(el, 'staff') || '1');
          totals.set(voice, (totals.get(voice) ?? 0) + Number(childText(el, 'duration') ?? 0));
        }
      }
      if (!totals.size) return;
      const expected = (divisions * beats * 4) / beatType;
      const implicit = m.getAttribute('implicit') === 'yes';
      const edge = mIndex === 0 || mIndex === measures.length - 1; // pickup / final partial bar
      // the first voice of each staff must fill the bar; extra voices may be partial
      const mainVoice = new Map<string, string>();
      for (const [v, st] of voiceStaff) if (!mainVoice.has(st) || Number(v) < Number(mainVoice.get(st))) mainVoice.set(st, v);
      for (const [v, total] of totals) {
        const q = (x: number) => +(x / divisions).toFixed(2);
        if (total > expected + 1e-6) {
          issues.push({ kind: 'overfull', measure: number, part: partName, detail: `${q(total)}/${q(expected)}` });
        } else if (total < expected - 1e-6 && !implicit && !edge && [...mainVoice.values()].includes(v)) {
          issues.push({ kind: 'underfull', measure: number, part: partName, detail: `${q(total)}/${q(expected)}` });
        }
      }
    });
    if (!noteCount) issues.push({ kind: 'empty-part', part: partName });
  });
  if (anyLyric) issues.push({ kind: 'lyrics' });

  // embed
  let ident = root.querySelector(':scope > identification');
  if (!ident) {
    ident = doc.createElement('identification');
    const after = root.querySelector(':scope > work, :scope > movement-number, :scope > movement-title');
    const before = after ? after.nextElementSibling : root.firstElementChild;
    root.insertBefore(ident, before);
  }
  ident.querySelectorAll(`miscellaneous-field[name^="${FIELD}"]`).forEach((f) => f.remove());
  let misc = ident.querySelector(':scope > miscellaneous');
  if (!misc) { misc = doc.createElement('miscellaneous'); ident.appendChild(misc); }
  const unique = dedupe(issues);
  for (const is of unique) {
    const f = doc.createElement('miscellaneous-field');
    f.setAttribute('name', FIELD);
    f.textContent = [is.kind, is.measure ?? '', is.part ?? '', is.detail ?? ''].map((x) => String(x).replace(/\|/g, '/')).join('|');
    misc.appendChild(f);
  }
  return { xml: new XMLSerializer().serializeToString(doc), issues: unique };
}

function dedupe(issues: OmrIssue[]): OmrIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.kind}|${i.measure}|${i.part}|${i.detail}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Reads findings embedded by reviewOmrMusicXML (used by the MusicXML parser). */
export function readEmbeddedOmrIssues(root: Element): OmrIssue[] {
  return Array.from(root.querySelectorAll(`identification > miscellaneous > miscellaneous-field[name="${FIELD}"]`)).map((f) => {
    const [kind, measure, part, detail] = (f.textContent || '').split('|');
    return { kind: kind as OmrIssueKind, measure: measure ? Number(measure) : undefined, part: part || undefined, detail: detail || undefined };
  });
}

/** Human-readable warnings, grouped so a long list of bars stays readable. */
export function describeOmrIssues(issues: OmrIssue[]): string[] {
  if (!issues.length) return [];
  const out: string[] = [en('This score was read automatically from an image (OMR). Compare it with the printed page before relying on it.')];
  const bars = (kind: OmrIssueKind) => {
    const byPart = new Map<string, number[]>();
    for (const i of issues) if (i.kind === kind && i.measure) byPart.set(i.part ?? '', [...(byPart.get(i.part ?? '') ?? []), i.measure]);
    return [...byPart].map(([p, ms]) => `${[...new Set(ms)].sort((a, b) => a - b).join(', ')}${p ? ` (${p})` : ''}`);
  };
  for (const s of bars('overfull')) out.push(en('Check measures {m}: the notes add up to more beats than the time signature (a duration, dot or rest was probably misread).', { m: s }));
  for (const s of bars('underfull')) out.push(en('Check measures {m}: the notes add up to fewer beats than the time signature (a note, dot or rest may be missing).', { m: s }));
  for (const s of bars('range')) out.push(en('Check measures {m}: a note is far outside the usual range (a ledger line or clef may have been misread).', { m: s }));
  for (const i of issues) if (i.kind === 'empty-part') out.push(en('No notes were recognized in part "{p}".', { p: i.part ?? '' }));
  for (const i of issues) if (i.kind === 'merge') out.push(en('Section {n} of the recognized score has a different number of staves and was left out; check the end of the piece.', { n: i.detail ?? '' }));
  for (const i of issues) if (i.kind === 'engine-measure') out.push(en('Page {p}: the reader had trouble with measure {m} of that page; check it.', { p: i.detail ?? '?', m: i.part ?? '?' }));
  for (const i of issues) if (i.kind === 'engine' && i.detail) out.push(en('Recognition note: {d}', { d: i.detail }));
  if (issues.some((i) => i.kind === 'lyrics')) out.push(en('Lyrics were read by text recognition; Vietnamese accents and syllable splits may be wrong.'));
  return out;
}

/** Number of measures that need checking (for a short summary). */
export function flaggedMeasureCount(issues: OmrIssue[]): number {
  return new Set(issues.filter((i) => i.measure).map((i) => i.measure)).size;
}
