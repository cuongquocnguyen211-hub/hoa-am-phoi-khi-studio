// Findings about a score transcribed from a recording. Like the OMR review,
// nothing here changes notes: it records where the transcription is unsure so
// the musician checks those measures by ear. The findings are stored inside the
// MusicXML (<miscellaneous-field name="audio-review">kind|measure|part|detail)
// so they survive saving, syncing and re-opening.

import { en } from '../ui/i18n';

export type AudioIssueKind =
  | 'source'        // detail: vocals | instrumental | mix
  | 'melody-low'    // measure with faint / doubtful melody notes
  | 'chord-low'     // measure whose chord is a weak match
  | 'tempo'         // measure where the beat wobbles (rubato, fermata or a beat-tracking doubt)
  | 'meter'         // detail: confidence %
  | 'key'           // detail: confidence %
  | 'quantized'     // detail: number of notes moved to the 16th grid
  | 'short'         // detail: number of very short fragments removed
  | 'no-beat'       // no steady beat found; an even grid was used
  | 'no-melody'
  | 'separation-failed';

export interface AudioIssue { kind: AudioIssueKind; measure?: number; part?: string; detail?: string }

export const AUDIO_FIELD = 'audio-review';

export function embedAudioIssues(xml: string, issues: AudioIssue[]): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  let ident = root.querySelector(':scope > identification');
  if (!ident) {
    ident = doc.createElement('identification');
    const after = root.querySelector(':scope > work, :scope > movement-number, :scope > movement-title');
    root.insertBefore(ident, after ? after.nextElementSibling : root.firstElementChild);
  }
  ident.querySelectorAll(`miscellaneous-field[name="${AUDIO_FIELD}"]`).forEach((f) => f.remove());
  let misc = ident.querySelector(':scope > miscellaneous');
  if (!misc) { misc = doc.createElement('miscellaneous'); ident.appendChild(misc); }
  for (const is of issues) {
    const f = doc.createElement('miscellaneous-field');
    f.setAttribute('name', AUDIO_FIELD);
    f.textContent = [is.kind, is.measure ?? '', is.part ?? '', is.detail ?? ''].map((x) => String(x).replace(/\|/g, '/')).join('|');
    misc.appendChild(f);
  }
  return new XMLSerializer().serializeToString(doc);
}

export function readEmbeddedAudioIssues(root: Element): AudioIssue[] {
  return Array.from(root.querySelectorAll(`identification > miscellaneous > miscellaneous-field[name="${AUDIO_FIELD}"]`)).map((f) => {
    const [kind, measure, part, detail] = (f.textContent || '').split('|');
    return { kind: kind as AudioIssueKind, measure: measure ? Number(measure) : undefined, part: part || undefined, detail: detail || undefined };
  });
}

const ranges = (ms: number[]) => {
  const s = [...new Set(ms)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
};

/** Human-readable warnings (English templates; the UI translates them). */
export function describeAudioIssues(issues: AudioIssue[]): string[] {
  if (!issues.length) return [];
  const out: string[] = [en('This score was transcribed automatically from a recording. Listen and compare before relying on it; rhythms are rounded to the nearest 16th note and lyrics are not transcribed.')];
  const src = issues.find((i) => i.kind === 'source')?.detail;
  if (src === 'vocals') out.push(en('The melody was taken from the separated singing voice; the bass line from the separated bass; chords from the accompaniment.'));
  if (src === 'instrumental') out.push(en('No singing voice was found, so the melody is the top line of the instruments; check that it is the tune and not an accompaniment figure.'));
  if (src === 'mix') out.push(en('The recording was not separated into voice and instruments, so melody and bass were read from the full mix and are less reliable.'));
  if (issues.some((i) => i.kind === 'separation-failed')) out.push(en('Separating voice and instruments failed on the server; the full mix was used instead.'));
  if (issues.some((i) => i.kind === 'no-melody')) out.push(en('No melody notes were found in the recording.'));
  if (issues.some((i) => i.kind === 'no-beat')) out.push(en('No steady beat was found (free rhythm or very short recording); bar lines are placed on an even grid and need checking.'));
  const meter = issues.find((i) => i.kind === 'meter');
  if (meter) out.push(en('The time signature and the position of the first downbeat are uncertain ({c}% confidence); check whether the piece is in 3 or 4 and where bar 1 starts.', { c: meter.detail ?? '?' }));
  const key = issues.find((i) => i.kind === 'key');
  if (key) out.push(en('The key detected from the recording is uncertain ({c}% confidence).', { c: key.detail ?? '?' }));
  const bars = (k: AudioIssueKind) => ranges(issues.filter((i) => i.kind === k && i.measure).map((i) => i.measure!));
  const mel = bars('melody-low');
  if (mel) out.push(en('Check the melody in measures {m}: some notes were faint or doubtful in the recording.', { m: mel }));
  const ch = bars('chord-low');
  if (ch) out.push(en('Check the chords in measures {m}: the harmony heard there matches no chord clearly.', { m: ch }));
  const tp = bars('tempo');
  if (tp) out.push(en('Check the rhythm in measures {m}: the beat slows, speeds up or holds there (rubato or fermata).', { m: tp }));
  const q = issues.find((i) => i.kind === 'quantized');
  if (q) out.push(en('{n} note(s) were moved to the nearest 16th note.', { n: q.detail ?? '?' }));
  const sh = issues.find((i) => i.kind === 'short');
  if (sh) out.push(en('{n} very short fragment(s) (shorter than a 16th note, usually slides or vibrato) were left out.', { n: sh.detail ?? '?' }));
  return out;
}

export function flaggedAudioMeasures(issues: AudioIssue[]): number {
  return new Set(issues.filter((i) => i.measure).map((i) => i.measure)).size;
}
