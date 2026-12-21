import type { Analysis } from '../analysis/analyze';
import { INSTRUMENTS } from './instruments';
import { STYLES, type StyleId } from './styles';

export interface Recommendation { instrumentId: string; name: string; role: string; why: string; register: string; essential: boolean }

/**
 * Recommend instruments for a style, adjusted to the music's emotional profile
 * and context (e.g. worship = support congregational singing).
 */
export function recommendInstruments(analysis: Analysis, style: StyleId, context: 'worship-service' | 'concert' | 'recording' = 'worship-service'): Recommendation[] {
  const st = STYLES[style];
  const top = analysis.emotion.overall.emotions.map((e) => e.emotion);
  const ids = new Set(st.defaultInstruments);
  const why: Record<string, string> = {};
  if (top.includes('longing') || top.includes('sadness') || top.includes('sorrow')) {
    if (style !== 'band') { ids.add('cello'); why.cello = 'Its warm tenor register mirrors the longing/sorrow detected in the melody.'; }
    if (style === 'acoustic' || style === 'cinematic' || style === 'classical') { ids.add('oboe'); why.oboe = 'A plaintive solo color for the most tender phrases.'; }
  }
  if (top.includes('triumph') || top.includes('awe')) {
    if (style === 'cinematic' || style === 'worship') { ids.add('horn'); why.horn = 'Noble horn harmony supports the triumph/awe of the climax.'; }
  }
  if (top.includes('peace') || top.includes('reverence') || top.includes('intimacy')) {
    if (style === 'worship' || style === 'band') { ids.add('synthPad'); why.synthPad = 'A soft pad gives a reverent, peaceful floor without rhythmic clutter.'; }
    if (style === 'classical' || style === 'acoustic') { ids.add('flute'); why.flute = 'Light, airy countermelodies suit the peaceful character.'; }
  }
  if (top.includes('joy') && (style === 'gospel' || style === 'band' || style === 'worship')) { ids.add('percussion'); why.percussion = 'Shaker/tambourine lift the joyful sections.'; }
  if (style === 'modernWorship') {
    why.synthPad = 'Pad in the song key: the atmospheric floor of modern worship, held through the chord changes.';
    why.atmosphere = 'Shimmer and swells open the space in the intro and lift the band into the big sections.';
    why.electricGuitar = 'Ambient guitar: volume swells and a dotted-8th delay give width and movement without covering the vocal.';
    why.leadGuitar = 'Plays the melodic hook in the intro and interlude and a soaring line over the final chorus.';
    why.electricPiano = 'Gospel warmth: 7th and 9th colors and soft syncopated comping.';
    why.backingVocals = 'Harmony from the chorus onward makes the congregation feel carried.';
    if (top.includes('triumph') || top.includes('joy')) { ids.add('rhythmGuitar'); why.rhythmGuitar = 'Driving 8ths give the anthem chorus and the bridge build their weight.'; }
    if (top.includes('peace') || top.includes('reverence') || top.includes('intimacy') || top.includes('longing')) { ids.add('synthBass'); why.synthBass = 'A sub bass carries the quiet verses and the first bridge build without busy playing.'; }
  }
  if (context === 'worship-service' && !['leadVocal', 'soprano'].some((x) => ids.has(x))) ids.add('leadVocal');
  if (analysis.melody.range[1] - analysis.melody.range[0] > 14) why.leadVocal = 'Melody range is wide; a lead singer (or soprano section) should carry it.';
  const roleText = (id: string) => {
    const r = INSTRUMENTS[id].roles[0];
    return ({ melody: 'Melody / lead', counter: 'Countermelody', pad: 'Sustained harmony', harmony: 'Harmony & rhythm', bass: 'Bass foundation', rhythm: 'Rhythm', groove: 'Groove & transitions', color: 'Color & fills', choir: 'Choir voice' } as Record<string, string>)[r] ?? r;
  };
  const midi = (m: number) => `${['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][m % 12]}${Math.floor(m / 12) - 1}`;
  return [...ids].filter((id) => INSTRUMENTS[id]).map((id) => ({
    instrumentId: id, name: INSTRUMENTS[id].name, role: roleText(id), why: why[id] ?? INSTRUMENTS[id].description,
    register: `${midi(INSTRUMENTS[id].comfortable[0])}–${midi(INSTRUMENTS[id].comfortable[1])}`, essential: st.defaultInstruments.includes(id),
  }));
}
