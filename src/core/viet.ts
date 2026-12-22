// Vietnamese text safety:
//  1. old 8-bit fonts (VNI-Times, .VnTime/TCVN3) store letters under the wrong
//     characters ("Gieâ-xu yeâu" / "Giª-xu yªu"); convert them to Unicode;
//  2. spot syllables that cannot be Vietnamese, so a misread word is marked
//     for checking instead of being trusted.

// ------------------------------------------------------------------ VNI
const VNI_MODS: Record<string, string> = { 'ù': 's', 'ø': 'f', 'û': 'r', 'õ': 'x', 'ï': 'j', 'ê': 'ă', 'é': 'ăs', 'è': 'ăf', 'ú': 'ăr', 'ü': 'ăx', 'ë': 'ăj', 'â': 'â', 'á': 'âs', 'à': 'âf', 'å': 'âr', 'ã': 'âx', 'ä': 'âj' };
const TONE: Record<string, string> = { s: '\u0301', f: '\u0300', r: '\u0309', x: '\u0303', j: '\u0323' };
const VNI_BASE: Record<string, string> = { 'ô': 'ơ', 'ö': 'ư', 'Ô': 'Ơ', 'Ö': 'Ư' };
const VNI_SINGLE: Record<string, string> = { 'ñ': 'đ', 'Ñ': 'Đ', 'æ': 'ỉ', 'Æ': 'Ỉ', 'ó': 'ĩ', 'Ó': 'Ĩ', 'ò': 'ị', 'Ò': 'Ị', 'î': 'ỵ', 'Î': 'Ỵ', 'ô': 'ơ', 'Ô': 'Ơ', 'ö': 'ư', 'Ö': 'Ư' };
const VNI_PAIR = /([aeouyôöAEOUYÔÖ])([ùøûõïêéèúüëâáàåãäÙØÛÕÏÊÉÈÚÜËÂÁÀÅÃÄ])/g;

function vniPair(base: string, mod: string): string | null {
  const m = VNI_MODS[mod.toLowerCase()];
  const plain = VNI_BASE[base] ?? base;
  const low = plain.toLowerCase();
  let letter = plain;
  let tone = m;
  if (m[0] === 'ă' || m[0] === 'â') {
    tone = m.slice(1);
    if (m[0] === 'ă') { if (low !== 'a') return null; letter = plain === 'a' ? 'ă' : 'Ă'; }
    else {
      const hat: Record<string, string> = { a: 'â', e: 'ê', o: 'ô', A: 'Â', E: 'Ê', O: 'Ô' };
      if (!hat[plain]) return null;
      letter = hat[plain];
    }
  }
  return (letter + (tone ? TONE[tone] : '')).normalize('NFC');
}
const fromVni = (s: string) => {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const two = i + 1 < s.length && /[aeouyôö]/i.test(s[i]) && VNI_MODS[s[i + 1].toLowerCase()] ? vniPair(s[i], s[i + 1]) : null;
    if (two) { out += two; i++; } else out += VNI_SINGLE[s[i]] ?? s[i];
  }
  return out;
};

// ------------------------------------------------------------------ TCVN3 (ABC, ".Vn" fonts)
const TCVN_FROM = 'µ¶·¸¹¨»¼½¾Æ©ÇÈÉÊË®ÌÎÏÐÑªÒÓÔÕÖ×ØÜÝÞßáâãä«åæçèé¬êëìíîïñòóô\u00adõö÷øùúûüýþ¡¢£¤¥¦§';
const TCVN_TO = 'àảãáạăằẳẵắặâầẩẫấậđèẻẽéẹêềểễếệìỉĩíịòỏõóọôồổỗốộơờởỡớợùủũúụưừửữứựỳỷỹýỵĂÂÊÔƠƯĐ';
const fromTcvn = (s: string) => Array.from(s).map((c) => { const i = TCVN_FROM.indexOf(c); return i < 0 ? c : TCVN_TO[i]; }).join('');

export type LegacyFont = 'vni' | 'tcvn3' | null;

/** Which old font encoding a whole text (all lyrics of a song) was typed in; null = already Unicode, or no Vietnamese. */
export function legacyEncoding(text: string): LegacyFont {
  const s = text.normalize('NFC');
  const unicode = (s.match(/[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/g) ?? []).length;
  const vni = [...s.matchAll(VNI_PAIR)].filter((m) => vniPair(m[1], m[2])).length;
  // symbols that never stand inside a word in Unicode text
  const tcvn = (s.match(/\p{L}[µ¶·¸¹¨»¼½¾©®ª«¬\u00ad§]|[µ¶·¸¹¨»¼½¾©®ª«¬§]\p{L}/gu) ?? []).length;
  if (tcvn >= 2 && tcvn > unicode && tcvn >= vni) return 'tcvn3';
  if (vni >= 2 && vni > unicode) return 'vni';
  return null;
}

export function toUnicode(s: string, enc: LegacyFont): string {
  // a string that already has true Vietnamese letters was typed in Unicode
  if (!enc || /[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/.test(s.normalize('NFC'))) return s.normalize('NFC');
  return (enc === 'vni' ? fromVni(s.normalize('NFC')) : fromTcvn(s)).normalize('NFC');
}

// ------------------------------------------------------------------ is this a possible Vietnamese syllable?
const RHYMES = new Set(('a ac ach ai am an ang anh ao ap at au ay ăc ăm ăn ăng ăp ăt âc âm ân âng âp ât âu ây e ec em en eng eo ep et ê êch êm ên ênh êp êt êu '
  + 'i ia ich iêc iêm iên iêng iêp iêt iêu im in inh ip it iu o oa oac oach oai oam oan oang oanh oao oap oat oay oăc oăm oăn oăng oăt oc oe oen oeo oet oi om on ong oong op ot '
  + 'ô ôc ôi ôm ôn ông ôp ôt ơ ơi ơm ơn ơp ơt u ua uâc uân uâng uât uây uc uê uêch uênh ui um un ung uơ up ut uy uya uych uynh uyên uyêt uyt uyu uôc uôi uôm uôn uông uôt '
  + 'ư ưa ưc ưi ưm ưn ưng ưt ưu ươc ươi ươm ươn ương ươp ươt ươu y ynh yêm yên yêng yêt yêu').split(' '));
const ONSETS = ['', 'b', 'c', 'ch', 'd', 'đ', 'g', 'gh', 'gi', 'h', 'k', 'kh', 'l', 'm', 'n', 'ng', 'ngh', 'nh', 'p', 'ph', 'q', 'qu', 'r', 's', 't', 'th', 'tr', 'v', 'x'];
const NAMES = new Set(['christ', 'krít', 'krist', 'jêsus', 'jesus', 'jê', 'sus']);

export function isVietnameseSyllable(word: string): boolean {
  const w = word.normalize('NFC').toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!w || NAMES.has(w)) return true;
  if (!/^\p{L}+$/u.test(w)) return false;
  const tones = w.normalize('NFD').match(/[\u0300\u0301\u0303\u0309\u0323]/g) ?? [];
  if (tones.length > 1) return false;
  const base = w.normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC');
  const ok = ONSETS.some((o) => base.startsWith(o) && RHYMES.has(base.slice(o.length)) && (o !== 'q' || base[1] === 'u'));
  if (!ok) return false;
  // syllables closed by c, ch, p, t only take sắc or nặng: "yêt" has lost its accent
  return !/(c|ch|p|t)$/.test(base) || tones[0] === '\u0301' || tones[0] === '\u0323';
}

/** A syllable that was probably misread (for the given language of its line). */
export function doubtfulSyllable(text: string, lang: 'vi' | 'en' | 'other'): boolean {
  const words = text.replace(/^\s*(\d{1,2}[.):/]+|ĐK[.:]+)\s*/iu, '').split(/[\s‿-]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!words.length) return /[^\s\p{P}]/u.test(text);
  if (/[|\\<>{}[\]@#$%^=+~]/.test(text)) return true;
  return words.some((w) => (lang === 'vi' ? !isVietnameseSyllable(w) : /\p{N}/u.test(w)) || /[\ufffd\ue000-\uf8ff]/.test(w));
}
