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

describe('lyrics stay exact', () => {
  const texts = (n: ReturnType<typeof singableNotes>, l = 0) => n.map((x) => getSyl(x, l)?.text ?? '');
  it('text -> notes -> text never moves a syllable, whatever signs it contains', () => {
    const s = demoScore();
    const notes = singableNotes(s.parts[0].notes);
    const samples = ['Giê-xu', 'con –', 'nơi đây', 'hát…', '“Chúa', 'a_b', '*', '~', '1. Lòng', 'x\\y', '–', 'thương,'];
    notes.forEach((n, i) => { n.lyric = samples[i % samples.length]; n.lyricSyllabic = 'single'; delete n.lyricExtend; });
    const before = texts(notes);
    const text = lyricLineText(s.parts[0].notes, 0);
    const r = applyLyricLine(s.parts[0].notes, 0, text);
    expect(r.extra).toEqual([]);
    expect(texts(notes)).toEqual(before);
  });
  it('verse numbers, loose dashes and spaced hyphens do not take a note', () => {
    const tk = tokenizeLyrics('1. Giê - xu yêu – con … ĐK: Ngài\\-Cha');
    expect(tk.map((t) => (t.kind === 'syl' ? t.text : t.kind))).toEqual(['1. Giê', 'xu', 'yêu –', 'con …', 'ĐK: Ngài-Cha']);
  });
  it('moves the words of a chord to the melody note and skips moving inner voices', () => {
    const p = (st: string, oct: number, d: number, x = '', v = 1) => `<note>${x.includes('chord') ? '<chord/>' : ''}<pitch><step>${st}</step><octave>${oct}</octave></pitch><duration>${d}</duration><voice>${v}</voice>${x.includes('L') ? '<lyric><text>Chúa</text></lyric>' : x.includes('M') ? '<lyric><text>ơi</text></lyric>' : ''}</note>`;
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${p('E', 4, 2, 'L')}${p('C', 5, 2, 'chord')}${p('B', 4, 2, 'M')}<backup><duration>4</duration></backup>${p('G', 4, 1, '', 2)}${p('F', 4, 1, '', 2)}${p('G', 4, 2, '', 2)}</measure></part></score-partwise>`;
    const sing = singableNotes(parseMusicXML(xml).parts[0].notes);
    expect(sing.map((n) => [n.midi, n.lyric])).toEqual([[72, 'Chúa'], [71, 'ơi']]);
  });
  it('bilingual verses under a repeat keep all four lines', () => {
    const W = [['Chúa', 'thương'], ['Lord', 'the'], ['Ngài', 'đời'], ['God', 'and']];
    const n = (i: number) => note('C', W.map((w, l) => [l + 1, w[i]] as [number, string]));
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${bar('<attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>' + n(0) + n(1) + '<barline location="right"><repeat direction="backward"/></barline>', 1)}</part></score-partwise>`;
    const sing = singableNotes(parseMusicXML(xml).parts[0].notes);
    expect(texts(sing, 0)).toEqual(['Chúa', 'thương', 'Ngài', 'đời']);
    expect(texts(sing, 1)).toEqual(['Lord', 'the', 'God', 'and']);
  });
  it('every style prints every syllable of three verses under its own note, in all vocal parts', async () => {
    const { STYLES } = await import('../src/arrange/styles');
    const { checkLyrics } = await import('../src/core/lyric-check');
    const s = demoScore();
    const notes = s.parts[0].notes;
    const count = singableNotes(notes).length;
    for (let l = 0; l < 3; l++) applyLyricLine(notes, l, Array.from({ length: count }, (_, i) => (i % 7 === 3 ? '_' : `${'àáạ'[l]}${i}`)).join(' '));
    s.lyricLines = [1, 2, 3].map((verse) => ({ verse, lang: 'vi' as const }));
    const an = analyzeScore(s);
    const ids = ['leadVocal', 'backingVocals', 'soprano', 'alto', 'tenor', 'baritoneBass', 'piano'];
    for (const style of Object.keys(STYLES) as (keyof typeof STYLES)[]) for (const passes of [1, 2, 3]) {
      const a = arrange(s, an, { style, instruments: ids.map((id) => ({ instrumentId: id, skill: 'intermediate' as const })), passes, intro: true, ending: true });
      const back = parseMusicXML(scoreToMusicXML(a.score));
      for (const score of [a.score, back]) {
        const c = checkLyrics(s, score);
        expect({ style, passes, p: c.problems.slice(0, 5) }).toEqual({ style, passes, p: [] });
        expect(c.syllables).toBeGreaterThan(80);
      }
    }
    // and it does notice a wrong word
    const a = arrange(s, an, { style: 'worship', instruments: [{ instrumentId: 'leadVocal', skill: 'intermediate' }], passes: 3, intro: true, ending: true });
    singableNotes(a.score.parts[0].notes)[5].lyric = 'sai';
    expect(checkLyrics(s, a.score).problems.length).toBe(1);
  }, 60000);
});
