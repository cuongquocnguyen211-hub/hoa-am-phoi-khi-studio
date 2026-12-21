import type { Score } from '../core/model';
import { lineCount, lyricLineInfo, verseCount } from '../core/lyrics';
import { extractMelody } from '../analysis/form';
import type { ArrangeOptions } from './arranger';
import { STYLES } from './styles';

/**
 * Settings for the one-step worship band arrangement: the simple band style,
 * one time through per verse of lyrics (a song with one verse is played twice:
 * soft, then strong), unless the written-out song is already long.
 */
export function quickBandOptions(score: Score): ArrangeOptions {
  const mel = extractMelody(score);
  const notes = mel.partIndex >= 0 ? score.parts[mel.partIndex].notes : [];
  const verses = lineCount(notes) ? verseCount(lyricLineInfo(score, notes)) : 0;
  const bars = score.measures.length;
  const passes = verses >= 2 ? Math.min(4, verses) : bars > 32 ? 1 : 2;
  return {
    style: 'simpleBand',
    instruments: STYLES.simpleBand.defaultInstruments.map((id) => ({ instrumentId: id, skill: 'beginner' })),
    passes, intro: true, ending: true,
  };
}
