// Shared notation layout for the screen and the PDF, tuned for singers:
// every syllable is centred under its notehead, eighths are beamed by beat,
// and measures get wide enough that neighbouring syllables never touch.

import { TextAlignmentEnum, type OpenSheetMusicDisplay } from 'opensheetmusicdisplay';

/** Constructor options every score view shares. */
export const ENGRAVING_OPTIONS = { autoBeam: true, autoBeamOptions: { beam_rests: false, beam_middle_rests_only: false, maintain_stem_directions: false } };

const ELONGATION = 2.5;      // how far a measure may stretch for its words before a second try
const MIN_GAP = 0.4;         // smallest white space between two syllables, in staff spaces

export function applyEngraving(osmd: OpenSheetMusicDisplay) {
  const r = osmd.EngravingRules;
  r.LyricsAlignmentStandard = TextAlignmentEnum.CenterBottom;
  r.LyricsExtraXShiftForShortLyrics = 0;       // only meant for left-aligned lyrics
  r.HorizontalBetweenLyricsDistance = 0.5;
  r.LyricOverlapAllowedIntoNextMeasure = 0;    // a word does not run past the barline into the next word
  r.VerticalBetweenLyricsDistance = 0.6;
  r.VoiceSpacingMultiplierVexflow = 0.65;
  r.VoiceSpacingAddendVexflow = 2;
  r.MaximumLyricsElongationFactor = ELONGATION;
}

export interface LyricBox { measure: number; line: string; text: string; left: number; right: number; noteX: number }

/** Where every engraved syllable landed, staff line by staff line (units: staff spaces). */
export function lyricBoxes(osmd: OpenSheetMusicDisplay): LyricBox[][] {
  const out: LyricBox[][] = [];
  for (const page of osmd.GraphicSheet.MusicPages) for (const system of page.MusicSystems) for (const staffLine of system.StaffLines) {
    const rows = new Map<string, LyricBox[]>();
    for (const m of staffLine.Measures) for (const entry of m.staffEntries) for (const le of entry.LyricsEntries) {
      const box = le.GraphicalLabel.PositionAndShape;
      const line = String(le.LyricsEntry.VerseNumber);
      if (!rows.has(line)) rows.set(line, []);
      rows.get(line)!.push({
        measure: m.MeasureNumber, line, text: le.LyricsEntry.Text,
        left: box.AbsolutePosition.x + box.BorderLeft, right: box.AbsolutePosition.x + box.BorderRight,
        noteX: entry.PositionAndShape.AbsolutePosition.x,
      });
    }
    for (const r of rows.values()) out.push(r.sort((a, b) => a.left - b.left));
  }
  return out;
}

/** Pairs of neighbouring syllables that touch or nearly touch. */
export function lyricCollisions(osmd: OpenSheetMusicDisplay): [LyricBox, LyricBox][] {
  return lyricBoxes(osmd).flatMap((row) => row.slice(1).map((b, i): [LyricBox, LyricBox] => [row[i], b]).filter(([a, b]) => b.left - a.right < MIN_GAP));
}

/** Draw the score; when words touch, widen the measures and draw again until they are clear. */
export function renderClear(osmd: OpenSheetMusicDisplay) {
  const r = osmd.EngravingRules;
  r.MaximumLyricsElongationFactor = ELONGATION;
  r.HorizontalBetweenLyricsDistance = 0.5;
  r.VoiceSpacingMultiplierVexflow = 0.65;
  r.VoiceSpacingAddendVexflow = 2;
  if (r.LyricsHeight !== 2) { r.LyricsHeight = 2; osmd.updateGraphic(); }
  osmd.render();
  for (let k = 0; k < 4 && lyricCollisions(osmd).length; k++) {
    r.MaximumLyricsElongationFactor += 0.5;
    r.HorizontalBetweenLyricsDistance += 0.3;
    r.VoiceSpacingMultiplierVexflow += 0.15;
    r.VoiceSpacingAddendVexflow += 1.5;
    osmd.render();
  }
  // a bar already as wide as the page: slightly smaller words
  for (let k = 0; k < 4 && lyricCollisions(osmd).length; k++) { r.LyricsHeight -= 0.12; osmd.updateGraphic(); osmd.render(); }
}

/** Notation size for A4: a full score is made smaller so that two or more systems fit on a page. */
export function pageZoom(staves: number): number {
  return staves >= 12 ? 0.5 : staves >= 7 ? 0.6 : staves >= 4 ? 0.7 : 0.85;
}
