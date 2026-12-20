import { describe, it, expect } from 'vitest';
import { mergeMovements, reviewOmrMusicXML, flaggedMeasureCount } from '../src/omr/review';
import { parseMusicXML } from '../src/core/musicxml-parse';

// Builds a one-part 4/4 score; each measure is a list of [step, octave, durationInQuarters].
function score(measures: [string, number, number][][], title = 'GI_XU_TINH_YEU') {
  const ms = measures.map((notes, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}${notes
    .map(([s, o, d]) => `<note><pitch><step>${s}</step><octave>${o}</octave></pitch><duration>${d * 2}</duration><voice>1</voice><type>quarter</type>${s === 'E' ? '<lyric><syllabic>single</syllabic><text>Chúa</text></lyric>' : ''}</note>`)
    .join('')}</measure>`).join('');
  return `<?xml version="1.0"?><score-partwise version="4.0"><movement-title>${title}</movement-title><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${ms}</part></score-partwise>`;
}
const full: [string, number, number][] = [['C', 4, 1], ['D', 4, 1], ['E', 4, 1], ['F', 4, 1]];

describe('OMR review', () => {
  it('passes consistent measures and keeps pickup/final bars', () => {
    const xml = score([[['G', 4, 1]], full, full, [['C', 5, 2]]]);
    const r = reviewOmrMusicXML(xml);
    expect(flaggedMeasureCount(r.issues)).toBe(0);
  });
  it('flags overfull, underfull and out-of-range measures without changing notes', () => {
    const xml = score([full, [['C', 4, 2], ['D', 4, 2], ['E', 4, 1]], [['C', 4, 1], ['D', 4, 1]], [['C', 8, 4]], full]);
    const r = reviewOmrMusicXML(xml);
    const kinds = r.issues.filter((i) => i.measure).map((i) => `${i.kind}@${i.measure}`).sort();
    expect(kinds).toEqual(['overfull@2', 'range@4', 'underfull@3']);
    const s = parseMusicXML(r.xml);
    expect(s.parts[0].notes.length).toBe(4 + 3 + 2 + 1 + 4);
    expect(s.importWarnings[0]).toMatch(/OMR/);
    expect(s.importWarnings.some((w) => /measures 2 \(Voice\)/.test(w))).toBe(true);
    expect(s.importWarnings.some((w) => /Lyrics/.test(w))).toBe(true);
  });
  it('restores the accented title from the file name', () => {
    const r = reviewOmrMusicXML(score([full], 'GI_XU_TINH_YEU_DOI_DOI_2'), [], 'GIÊ-XU TÌNH YÊU ĐỜI ĐỜI 2');
    expect(parseMusicXML(r.xml).title).toBe('GIÊ-XU TÌNH YÊU ĐỜI ĐỜI 2');
  });
  it('merges page movements into one score with sequential bar numbers', () => {
    const m = mergeMovements([score([full, full]), score([full])]);
    const s = parseMusicXML(m.xml);
    expect(s.measures.length).toBe(3);
    expect(s.measures.map((x) => x.number)).toEqual([1, 2, 3]);
    expect(m.issues).toEqual([]);
  });
});
