import { describe, it, expect } from 'vitest';
import { parseMusicXML } from '../src/core/musicxml-parse';
import { scoreToMusicXML } from '../src/core/musicxml-write';
import { doubtfulSyllable, isVietnameseSyllable, legacyEncoding, toUnicode } from '../src/core/viet';
import { fixLyricsFromPdf, rowTokens } from '../src/omr/pdf-text';
import { reviewOmrMusicXML } from '../src/omr/review';
import { getSyl, singableNotes } from '../src/core/lyrics';

describe('Vietnamese text', () => {
  it('converts VNI and TCVN3 fonts to Unicode', () => {
    const vni = 'Gieâ-xu yeâu thöông con ñôøi ñôøi, Ngaøi nghieâng mình nghe tieáng khoùc nguyeän';
    expect(legacyEncoding(vni)).toBe('vni');
    expect(toUnicode(vni, 'vni')).toBe('Giê-xu yêu thương con đời đời, Ngài nghiêng mình nghe tiếng khóc nguyện');
    const abc = 'Chóa yªu th­¬ng con ®êi ®êi, Ngµi nghiªng m×nh nghe tiÕng khãc nguyÖn';
    expect(legacyEncoding(abc)).toBe('tcvn3');
    expect(toUnicode(abc, 'tcvn3')).toBe('Chúa yêu thương con đời đời, Ngài nghiêng mình nghe tiếng khóc nguyện');
  });
  it('leaves Unicode and other languages alone', () => {
    for (const s of ['Giê-xu yêu thương con đời đời, Ngài toàn năng, hoà bình, khoẻ', 'Amazing grace, how sweet the sound', 'Schöne Grüße für dich', 'Où est la fête, à côté']) expect(legacyEncoding(s)).toBe(null);
  });
  it('knows real syllables from misread ones', () => {
    const good = 'Giê xu yêu thương nghiêng nguyện khuya quyền quỳnh gì giếng Thánh Thần Ha lê lu gia A men Giê hô va oai nghiêm ngợi khen Đấng Cứu Chuộc huyết xoá tội khắp chốn quyết quốc giữ rượu "mãi" luôn. thuở';
    expect(good.split(' ').filter((w) => !isVietnameseSyllable(w))).toEqual([]);
    for (const w of ['thưong', 'ngưòi', 'yêt', 'đờí', 'Ch0a', 'tinhh', 'nguyên|', 'wà', 'cuôc']) expect([w, doubtfulSyllable(w, 'vi')]).toEqual([w, true]);
  });
  it('fills a missing syllable only when notes and words match one to one', () => {
    const n = (i: number, lyric?: string) => ({ start: i, dur: 1, midi: 60 + i, lyric, lyricSyllabic: lyric ? 'single' as const : undefined });
    const row = (w: string[]) => rowTokens([w.map((str, i) => ({ str, x: i * 30, y: 1, h: 10, page: 1 }))]);
    const a = [n(0, 'Chua'), n(1), n(2, 'thuong'), n(3, 'zzz'), n(4, 'doi')];
    const rep = fixLyricsFromPdf(a, row(['Chúa', 'yêu', 'thương', 'con', 'đời']));
    expect(a.map((x) => x.lyric)).toEqual(['Chúa', 'yêu', 'thương', 'con', 'đời']);
    expect(rep[0]).toMatchObject({ added: 1, unmatched: 0 });
    const b = [n(0, 'Chua'), n(1), n(2), n(3, 'thuong')]; // two notes, one word: could be either
    fixLyricsFromPdf(b, row(['Chúa', 'yêu', 'thương']));
    expect(b.map((x) => x.lyric)).toEqual(['Chúa', undefined, undefined, 'thương']);
  });
});

const N = (step: string, oct: number, dur: number, o: { type?: string; v?: number; staff?: number; x?: string; tm?: boolean; dots?: number } = {}) =>
  `<note>${step === 'R' ? '<rest/>' : `<pitch><step>${step}</step><octave>${oct}</octave></pitch>`}<duration>${dur}</duration>${o.x ?? ''}<voice>${o.v ?? 1}</voice>${'<dot/>'.repeat(o.dots ?? 0)}${o.tm ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}${o.staff ? `<staff>${o.staff}</staff>` : ''}</note>`;
const wrap = (ms: string[]) => `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${ms.map((m, i) => `<measure number="${i + 1}">${m}</measure>`).join('')}</part></score-partwise>`;

describe('the original is reproduced exactly', () => {
  const at = (extra = '') => `<attributes><divisions>12</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>${extra}</attributes>`;
  const two = '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>';
  const xml = wrap([
    // whole-bar mix: triplet eighths, double-dotted quarter + 16th, dotted eighth + 16th ; bass staff
    at(two) + N('G', 4, 4, { tm: true, staff: 1 }) + N('A', 4, 4, { tm: true, staff: 1 }) + N('B', 4, 4, { tm: true, staff: 1 }) + N('C', 5, 21, { dots: 2, staff: 1 }) + N('B', 4, 3, { staff: 1 }) + N('A', 4, 12, { staff: 1 })
      + '<backup><duration>48</duration></backup>' + N('G', 2, 24, { v: 5, staff: 2 }) + N('R', 0, 12, { v: 5, staff: 2 }) + N('D', 3, 12, { v: 5, staff: 2, x: '<tie type="start"/>' }),
    // quarter triplets, 6/8 follows
    N('D', 5, 8, { tm: true, staff: 1 }) + N('C', 5, 8, { tm: true, staff: 1 }) + N('B', 4, 8, { tm: true, staff: 1 }) + N('A', 4, 24, { staff: 1 }) + '<backup><duration>48</duration></backup>' + N('D', 3, 48, { v: 5, staff: 2, x: '<tie type="stop"/>' }),
    '<attributes><key><fifths>-2</fifths></key><time><beats>6</beats><beat-type>8</beat-type></time></attributes>' + N('G', 4, 18, { staff: 1 }) + N('A', 4, 6, { staff: 1 }) + N('R', 0, 12, { staff: 1 }) + '<backup><duration>36</duration></backup>' + N('G', 2, 36, { v: 5, staff: 2 }),
  ]);
  const src = parseMusicXML(xml);
  const out = scoreToMusicXML(src);
  it('keeps every pitch, length, staff, meter and key', () => {
    const back = parseMusicXML(out);
    const f = (s: typeof src) => s.parts[0].notes.map((n) => [n.midi, +n.start.toFixed(4), +n.dur.toFixed(4), n.staff]);
    expect(f(src).length).toBe(15);
    expect(f(back)).toEqual(f(src));
    expect(back.measures).toEqual(src.measures);
    expect(back.measures.map((m) => m.length)).toEqual([4, 4, 3]);
    expect(back.parts[0].clefs).toEqual(['treble', 'bass']);
  });
  it('writes triplets and double dots as printed, with full bars', () => {
    expect(out.match(/<tuplet type="start"/g)?.length).toBe(2);
    expect(out.match(/<tuplet type="stop"/g)?.length).toBe(2);
    expect(out).toMatch(/<type>quarter<\/type><dot\/><dot\/>/);
    expect(out).not.toMatch(/<!--t/);
    const r = reviewOmrMusicXML(out);
    expect(r.issues.filter((i) => i.measure)).toEqual([]);
  });
  it('marks doubtful bars and keeps the mark through repeats', () => {
    const bad = wrap([at() + N('C', 4, 48), N('C', 4, 24) + '<barline location="right"><repeat direction="backward"/></barline>', N('C', 4, 48)]);
    const s = parseMusicXML(reviewOmrMusicXML(bad).xml);
    expect(s.measures.map((m) => m.check?.join() ?? '')).toEqual(['', 'underfull', '', 'underfull', '']);
    expect(scoreToMusicXML(s, { markChecks: true }).match(/color="#C62828"/g)?.length).toBe(2);
    expect(scoreToMusicXML(s)).not.toMatch(/color=/);
  });
  it('converts words typed in an old font on import', () => {
    const s = parseMusicXML(wrap([at() + ['Chuùa', 'yeâu', 'thöông', 'con'].map((w) => N('C', 4, 12).replace('</note>', `<lyric><text>${w}</text></lyric></note>`)).join('')]));
    expect(singableNotes(s.parts[0].notes).map((n) => getSyl(n, 0)?.text)).toEqual(['Chúa', 'yêu', 'thương', 'con']);
  });
});
