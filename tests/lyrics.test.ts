import { describe, it, expect } from 'vitest';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { applyLyricLine, detectLang, getSyl, linesForPass, lyricLineInfo, lyricLineText, singableNotes, tokenizeLyrics } from '../src/core/lyrics';
import { demoScore } from '../src/core/demo';
import { analyzeScore } from '../src/analysis/analyze';
import { arrange } from '../src/arrange/arranger';

const note = (step: string, lyr: [number, string][] = []) =>
  `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type>${lyr.map(([n, t]) => `<lyric number="${n}"><syllabic>single</syllabic><text>${t}</text></lyric>`).join('')}</note>`;
const bar = (body: string, num: number, extra = '') => `<measure number="${num}">${extra}${body}</measure>`;

function repeatXml() {
  const attrs = '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
  const m1 = bar(attrs + '<barline location="left"><repeat direction="forward"/></barline>' + note('C', [[1, 'Chúa'], [2, 'Ngài']]) + note('D', [[1, 'ơi'], [2, 'thương']]), 1);
  const m2 = bar('<barline location="left"><ending number="1" type="start"/></barline>' + note('E', [[1, 'một']]) + note('F') + '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>', 2);
  const m3 = bar('<barline location="left"><ending number="2" type="start"/></barline>' + note('G', [[1, 'hai']]) + note('A') + '<barline location="right"><ending number="2" type="discontinue"/></barline>', 3);
  const m4 = bar(note('B') + note('C'), 4);
  return `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${m1}${m2}${m3}${m4}</part></score-partwise>`;
}

describe('repeats', () => {
  it('writes out |: :| with 1st and 2nd endings, lyrics per pass', () => {
    const s = parseMusicXML(repeatXml());
    expect(s.measures.length).toBe(5);
    const pcs = s.parts[0].notes.map((n) => (n.midi as number) % 12);
    expect(pcs).toEqual([0, 2, 4, 5, 0, 2, 7, 9, 11, 0]);
    const ly = s.parts[0].notes.map((n) => n.lyric ?? '');
    expect(ly.slice(0, 2)).toEqual(['Chúa', 'ơi']);
    expect(ly.slice(4, 7)).toEqual(['Ngài', 'thương', 'hai']);
    expect(s.importWarnings.some((w) => w.startsWith('Repeat signs, endings'))).toBe(true);
  });
});

describe('lyrics', () => {
  it('tokenizes hyphens, holds and skips', () => {
    const tk = tokenizeLyrics('A-ma-zing grace _ * Glo-_-ri-a');
    expect(tk.map((t) => (t.kind === 'syl' ? `${t.text}/${t.syllabic}` : t.kind))).toEqual(['A/begin', 'ma/middle', 'zing/end', 'grace/single', 'hold', 'skip', 'Glo/begin', 'hold', 'ri/middle', 'a/end']);
  });
  it('detects Vietnamese and English', () => {
    expect(detectLang('Giê-xu yêu thương con đời đời')).toBe('vi');
    expect(detectLang('Jesus loves me this I know')).toBe('en');
  });
  it('applies two languages and reads them back', () => {
    const s = demoScore();
    const notes = s.parts[0].notes;
    const n = singableNotes(notes).length;
    const vi = Array.from({ length: n }, (_, i) => (i % 2 ? 'ơn' : 'Chúa')).join(' ');
    const r1 = applyLyricLine(notes, 0, vi);
    expect(r1.extra).toEqual([]);
    const r2 = applyLyricLine(notes, 1, 'A-ma-zing grace _ how sweet the sound');
    expect(r2.syllables).toBe(8);
    expect(lyricLineText(notes, 1)).toBe('A-ma-zing grace _ how sweet the sound');
    const info = lyricLineInfo(s, notes);
    expect(info).toEqual([{ verse: 1, lang: 'vi' }, { verse: 1, lang: 'en' }]);
    expect(linesForPass(info, 2)).toEqual([0, 1]);
    // round trip through MusicXML keeps both lines
    const back = parseMusicXML(scoreToMusicXML(s));
    const sing = singableNotes(back.parts[0].notes);
    expect(getSyl(sing[0], 1)?.text).toBe('A');
    expect(getSyl(sing[3], 0)?.text).toBe('ơn');
    // the arrangement's lead vocal keeps both lines
    const a = arrange(s, analyzeScore(s), { style: 'worship', instruments: [{ instrumentId: 'leadVocal', skill: 'intermediate' }, { instrumentId: 'piano', skill: 'intermediate' }], passes: 2, intro: true, ending: true });
    const lv = a.score.parts[0].notes;
    expect(lv.filter((x) => x.lyric === 'Chúa').length).toBeGreaterThan(4);
    expect(lv.filter((x) => x.moreLyrics?.[0]?.text === 'grace').length).toBe(2);
  });
});

describe('lyrics from the PDF text', () => {
  it('aligns recognized syllables with the exact PDF text, skipping other verses', async () => {
    const { alignSyllables, rowTokens, fixLyricsFromPdf } = await import('../src/omr/pdf-text');
    const row = (y: number, words: string[]) => words.map((w, i) => ({ str: w, x: 50 + i * 40, y, h: 10, page: 1 }));
    // system 1: verse 1 then verse 2; system 2: verse 1 then verse 2
    const rows = [row(700, ['Giê', '-', 'xu', 'yêu', 'thương']), row(685, ['Chúa', 'ban', 'ơn', 'lành']), row(500, ['con', 'đời', 'đời']), row(485, ['muôn', 'đời', 'sau'])];
    const toks = rowTokens(rows);
    expect(toks.slice(0, 2)).toMatchObject([{ text: 'Giê', syllabic: 'begin' }, { text: 'xu', syllabic: 'end' }]);
    const ocr = ['Gie', 'xu', 'yeu', 'thuong', 'con', 'doi', 'dói'];
    const map = alignSyllables(ocr, toks.map((t) => t.text));
    expect(map.map((i) => toks[i]?.text)).toEqual(['Giê', 'xu', 'yêu', 'thương', 'con', 'đời', 'đời']);
    const s = demoScore();
    const notes = s.parts[0].notes;
    applyLyricLine(notes, 0, ocr.join(' '));
    const rep = fixLyricsFromPdf(notes, toks);
    expect(rep[0].changed).toBeGreaterThanOrEqual(6);
    expect(lyricLineText(notes, 0)).toBe('Giê-xu yêu thương con đời đời');
  });
});
