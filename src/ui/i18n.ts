// Simple bilingual UI (English / Tiếng Việt). Strings are written in English
// in the code and wrapped in t(); the Vietnamese dictionary below is looked up
// by the English text. Missing entries fall back to English.

import type { Score } from '../core/model';
import { VI_MUSIC } from './i18n-music';
import { VI_BAND } from './i18n-band';
import { VI_FL } from './i18n-fl';
import { VI_WORSHIP } from './i18n-worship';

export type Lang = 'en' | 'vi';
const KEY = 'hapk-lang';

export let lang: Lang = (() => {
  try {
    const s = localStorage.getItem(KEY) as Lang | null;
    if (s === 'en' || s === 'vi') return s;
    return navigator.language?.toLowerCase().startsWith('vi') ? 'vi' : 'en';
  } catch { return 'en'; }
})();

export function setLang(l: Lang) {
  lang = l;
  cache.clear();
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  document.documentElement.lang = l;
}

/** Fill {name} placeholders without translating (for text that is stored, e.g. arranger notes). */
export function en(s: string, vars?: Record<string, string | number>): string {
  let out = s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/**
 * Translate. With `vars`, `en` is a template key and {name} placeholders are
 * filled (string values are translated too). Without `vars`, `en` may also be
 * a finished English sentence produced by the analysis/arranger: it is matched
 * against the template keys so generated text follows the chosen language.
 */
export function t(en: string, vars?: Record<string, string | number>): string {
  if (lang !== 'vi') {
    let s = en;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  }
  if (!vars) return tr(en);
  let s = VI[en] ?? en;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(typeof v === 'string' ? tr(v) : String(v));
  return s;
}

/** Copy of a score whose part names, section labels, roles and notation texts follow the chosen language (for display and export). */
export function localizeScore(score: Score): Score {
  if (lang !== 'vi') return score;
  return {
    ...score,
    sections: score.sections.map((s) => ({ ...s, label: t(s.label) })),
    parts: score.parts.map((p) => ({
      ...p, name: t(p.name), texts: p.texts.map((x) => ({ ...x, text: t(x.text) })),
      roleBySection: p.roleBySection ? Object.fromEntries(Object.entries(p.roleBySection).map(([k, v]) => [k, t(v)])) : p.roleBySection,
    })),
  };
}

const cache = new Map<string, string>();
let patterns: { re: RegExp; names: string[]; vi: string }[] | null = null;

function compile() {
  const out: { re: RegExp; names: string[]; vi: string; lit: number }[] = [];
  for (const [k, vi] of Object.entries(VI)) {
    if (!k.includes('{')) continue;
    const names: string[] = [];
    const src = k.split(/(\{\w+\})/).map((seg) => {
      const m = /^\{(\w+)\}$/.exec(seg);
      if (m) { names.push(m[1]); return '([\\s\\S]+?)'; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    out.push({ re: new RegExp(`^${src}$`), names, vi, lit: k.replace(/\{\w+\}/g, '').length });
  }
  out.sort((a, b) => b.lit - a.lit);
  return out;
}

const SOLFEGE: Record<string, string> = { C: 'Đô', D: 'Rê', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ACC: Record<string, string> = { '#': '♯', '♯': '♯', b: '♭', '♭': '♭', '': '' };

/** Translate a finished English string (exact entry, key name, template match, or list of those). */
function tr(s: string, depth = 0): string {
  if (lang !== 'vi' || !s) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  let out: string | undefined = VI[s];
  if (out === undefined) {
    // key names: "G major" -> "Sol trưởng", "F# minor" -> "Fa♯ thứ"
    const km = /^([A-G])([#b♯♭]?) (major|minor)$/.exec(s);
    if (km) out = `${SOLFEGE[km[1]]}${ACC[km[2]]} ${km[3] === 'major' ? 'trưởng' : 'thứ'}`;
    // section with intensity dots: "Verse 2 · A [●●●]"
    const dots = /^([\s\S]+) \[(●+)\]$/.exec(s);
    if (!km && dots && depth < 6) out = `${tr(dots[1], depth + 1)} [${dots[2]}]`;
  }
  if (out === undefined && depth < 6) {
    patterns ??= compile();
    for (const p of patterns) {
      const m = p.re.exec(s);
      if (!m) continue;
      let v = p.vi;
      p.names.forEach((n, i) => { v = v.split(`{${n}}`).join(tr(m[i + 1], depth + 1)); });
      out = v;
      break;
    }
  }
  if (out === undefined && depth < 6) {
    // lists produced by the analysis: "a; b; c", "a, b", "A → B"
    for (const sep of ['; ', ' → ', ' · ', ', ']) {
      if (!s.includes(sep)) continue;
      const parts = s.split(sep);
      const tp = parts.map((x) => tr(x, depth + 1));
      if (tp.some((x, i) => x !== parts[i])) { out = tp.join(sep); break; }
    }
  }
  out ??= s;
  if (cache.size > 5000) cache.clear();
  cache.set(s, out);
  return out;
}

const VI: Record<string, string> = {
  // shell & navigation
  'AI Music Arranger · Professional Studio': 'Hòa âm phối khí AI · Phòng thu chuyên nghiệp',
  'Project': 'Dự án', 'Analysis': 'Phân tích', 'Emotion': 'Cảm xúc', 'Arrange': 'Phối khí', 'Score & Parts': 'Tổng phổ & bè',
  'Score': 'Tổng phổ', 'Timeline': 'Dòng thời gian', 'Mixer': 'Bàn trộn âm', 'Quality': 'Kiểm tra', 'Export': 'Xuất file', 'Settings': 'Cài đặt',
  'More': 'Thêm', 'Projects': 'Dự án', 'All projects': 'Tất cả dự án',
  'this device': 'trên máy này', 'signed out': 'chưa đăng nhập', 'offline': 'ngoại tuyến', 'syncing…': 'đang đồng bộ…', 'sync error': 'lỗi đồng bộ', 'synced': 'đã đồng bộ',
  '+ New project': '+ Dự án mới', 'Try the demo (Amazing Grace)': 'Dùng thử bài mẫu (Ân Điển Diệu Kỳ)',
  'No projects yet. Create one and upload a MusicXML, MIDI or audio file.': 'Chưa có dự án. Hãy tạo dự án mới và tải lên file MusicXML, MIDI hoặc âm thanh.',
  'no score yet': 'chưa có bản nhạc', '{n} part(s)': '{n} bè', '{n} bars': '{n} ô nhịp', '{n} arrangement(s)': '{n} bản phối',
  'Delete': 'Xóa', 'Delete "{t}"?': 'Xóa "{t}"?',
  'Preview mode: this embedded preview cannot download files, print, record, install or sync. Use the installed app for those.': 'Chế độ xem thử: bản xem trước này không tải file, in, thu âm, cài đặt hay đồng bộ được. Hãy dùng ứng dụng đã cài để làm những việc đó.',
  'Play': 'Phát', 'Pause': 'Tạm dừng', 'Stop': 'Dừng', 'Arrangement': 'Bản phối', 'Original': 'Bản gốc', 'What to play': 'Phát bản nào',
  'Score imported and analysed.': 'Đã nhập và phân tích bản nhạc.', '{n} file(s) saved.': 'Đã lưu {n} file.',
  'Arrangement ready: {p} parts, {m} measures.': 'Bản phối đã xong: {p} bè, {m} ô nhịp.', 'Arranging failed: {e}': 'Phối khí thất bại: {e}',
  '{n} note(s) moved into range.': 'Đã chuyển {n} nốt vào đúng tầm âm.',
  '{n} conflicting edit(s) kept as "conflict copy" projects.': 'Có {n} chỉnh sửa trùng nhau, đã lưu thành bản sao "conflict copy".',
  'Loading realistic instrument sounds…': 'Đang tải âm thanh nhạc cụ thật…',
  'Realistic sampled instruments loaded (General MIDI soundfonts).': 'Đã tải âm thanh nhạc cụ thật (General MIDI soundfonts).',
  'Offline: using the built-in synthesizer.': 'Ngoại tuyến: dùng bộ tổng hợp âm thanh có sẵn.', 'Built-in synthesizer.': 'Bộ tổng hợp âm thanh có sẵn.',
  'Language': 'Ngôn ngữ',

  // project home
  'Title': 'Tên', 'Source': 'Bản nguồn', 'Tempo': 'Nhịp độ', 'Upload music': 'Tải nhạc lên',
  'Tap to choose or drop files': 'Chạm để chọn hoặc kéo thả file vào đây',
  'PDF and photos of printed sheet music: press "Read notes" next to the file. The app reads the notation (OMR) and marks the measures to check. MusicXML exported from MuseScore, Finale, Sibelius or Dorico is still the most exact source.':
    'PDF và ảnh chụp bản nhạc in: bấm "Đọc nốt nhạc" bên cạnh file. Ứng dụng sẽ đọc nốt nhạc (OMR) và đánh dấu những ô nhịp cần kiểm tra lại. File MusicXML xuất từ MuseScore, Finale, Sibelius hoặc Dorico vẫn là nguồn chính xác nhất.',
  'Files ({n})': 'File ({n})', 'No files yet.': 'Chưa có file.', 'Use as source': 'Dùng làm bản nguồn', 'source': 'bản nguồn',
  'Hide': 'Ẩn', 'Listen': 'Nghe', 'View': 'Xem', 'Analyse audio': 'Phân tích âm thanh', 'Analysing…': 'Đang phân tích…', 'Remove file': 'Xóa file',
  'in cloud': 'trên đám mây', '● Record audio': '● Thu âm', 'Stop ({t})': 'Dừng ({t})',
  'File is not on this device yet. Sign in and sync to download it.': 'File chưa có trên máy này. Hãy đăng nhập và đồng bộ để tải về.',
  'Duration': 'Thời lượng', 'Key': 'Giọng',

  // analysis
  'Upload or open a score (MusicXML, MIDI) to see the analysis.': 'Tải lên hoặc mở một bản nhạc (MusicXML, MIDI) để xem phân tích.',
  'Key, meter, tempo': 'Giọng, nhịp, nhịp độ', 'confidence {n}%': 'độ tin cậy {n}%', 'Alternatives': 'Khả năng khác', 'Meter': 'Nhịp', 'Form': 'Cấu trúc',
  '({n} phrases)': '({n} câu nhạc)', 'Melody': 'Giai điệu', 'Evidence (observations)': 'Bằng chứng (quan sát)',
  'Uncertain or missing information': 'Thông tin chưa chắc chắn hoặc còn thiếu', 'Phrases and cadences': 'Câu nhạc và kết',
  'Phrase': 'Câu', 'Measures': 'Ô nhịp', 'Label': 'Ký hiệu', 'Cadence': 'Kết', 'Harmony': 'Hòa âm',
  'Blue = notated in the file · grey = inferred from the notes (confidence shown by "?") · notes on hover explain secondary dominants and borrowed chords.':
    'Xanh = hợp âm ghi trong file · xám = suy ra từ các nốt ("?" là chưa chắc) · rê chuột để xem giải thích át phụ và hợp âm mượn.',
  'Analyse a score first.': 'Hãy phân tích một bản nhạc trước.', 'Emotional Journey Map': 'Bản đồ hành trình cảm xúc',
  'Intensity': 'Cường độ', 'Harmonic/melodic tension': 'Độ căng hòa âm/giai điệu', 'Phrase {n} ({l})': 'Câu {n} ({l})',
  'Interpretation:': 'Diễn giải:', 'Musical evidence (observations)': 'Bằng chứng âm nhạc (quan sát)', 'Method': 'Phương pháp',
  'Observations are measured from the notes; interpretations are possibilities, not facts about the composer\'s intent.': 'Quan sát được đo từ các nốt nhạc; diễn giải chỉ là khả năng, không phải sự thật về ý định của tác giả.',
  'joy': 'vui mừng', 'peace': 'bình an', 'hope': 'hy vọng', 'longing': 'khao khát', 'sadness': 'buồn', 'sorrow': 'đau buồn', 'reverence': 'tôn kính',
  'awe': 'kính sợ', 'triumph': 'khải hoàn', 'intimacy': 'thân mật', 'tension': 'căng thẳng', 'release': 'giải tỏa',
  'Generate an arrangement to see its timeline.': 'Hãy tạo bản phối để xem dòng thời gian.', 'Arrangement timeline': 'Dòng thời gian bản phối', 'Instrument': 'Nhạc cụ',
  'Generate an arrangement to run quality control.': 'Hãy tạo bản phối để kiểm tra chất lượng.', 'Quality control': 'Kiểm tra chất lượng',
  '{n} errors': '{n} lỗi', '{n} warnings': '{n} cảnh báo', 'Suggestion:': 'Gợi ý:', 'Fix automatically': 'Tự động sửa',

  // arrange
  'Analyse a score first; the arranger uses the analysis (key, chords, phrases, emotions).': 'Hãy phân tích bản nhạc trước; phần phối khí dựa vào phân tích (giọng, hợp âm, câu nhạc, cảm xúc).',
  '1 · Style': '1 · Phong cách', '2 · Instruments': '2 · Nhạc cụ', '3 · Form': '3 · Cấu trúc bài', 'Texture:': 'Kết cấu:', 'Harmony:': 'Hòa âm:',
  'Reset to recommended': 'Trở về đề xuất', 'Remove': 'Bỏ', '+ Add instrument': '+ Thêm nhạc cụ', 'range {r}': 'tầm âm {r}', 'Skill level': 'Trình độ',
  'beginner': 'mới học', 'intermediate': 'trung bình', 'advanced': 'khá', 'professional': 'chuyên nghiệp',
  'Verses / passes': 'Số lần hát (câu/đoạn)', 'Instrumental intro': 'Dạo đầu nhạc cụ', 'Ending tag': 'Đoạn kết',
  'Each verse gets its own intensity so the arrangement builds (e.g. worship: soft verse 1 → band verse 2 → breakdown and full final lift).':
    'Mỗi lần hát có cường độ riêng để bản phối phát triển dần (ví dụ thờ phượng: lần 1 nhẹ → lần 2 cả ban nhạc → lắng xuống rồi bùng lên ở lần cuối).',
  'Generate arrangement & parts': 'Tạo bản phối & các bè', 'Arranging…': 'Đang phối khí…', 'Arrangements in this project': 'Các bản phối trong dự án', 'None yet.': 'Chưa có.',
  'Delete arrangement': 'Xóa bản phối',
  'Melody / lead': 'Giai điệu chính', 'Countermelody': 'Đối điệu', 'Sustained harmony': 'Hòa âm ngân dài', 'Harmony & rhythm': 'Hòa âm & tiết tấu', 'Bass foundation': 'Nền bè trầm',
  'Rhythm': 'Tiết tấu', 'Groove & transitions': 'Nhịp điệu & chuyển đoạn', 'Color & fills': 'Màu sắc & câu lót', 'Choir voice': 'Bè hợp xướng',
  // styles
  'Original / Faithful': 'Nguyên bản / Trung thành', 'Acoustic': 'Mộc (Acoustic)', 'Contemporary Band': 'Ban nhạc hiện đại', 'Cinematic Orchestra': 'Dàn nhạc điện ảnh',
  'Gospel': 'Phúc âm (Gospel)', 'Classical': 'Cổ điển', 'Contemporary Worship': 'Thờ phượng hiện đại',
  'Respects the original melody and harmony exactly; supportive accompaniment without reharmonization.': 'Giữ đúng giai điệu và hòa âm gốc; đệm nâng đỡ, không đổi hòa âm.',
  'Intimate unplugged sound: finger-picked guitar, piano, light percussion and a solo string or woodwind voice.': 'Âm thanh mộc gần gũi: guitar móc dây, piano, bộ gõ nhẹ và một kèn gỗ hoặc đàn dây độc tấu.',
  'Rhythm section driven: drums, bass, electric & acoustic guitar, keys and synth pad.': 'Dựa trên nhóm tiết tấu: trống, bass, guitar điện & mộc, keyboard và synth pad.',
  'Full orchestra: string ostinati, noble horns, soaring violins, brass and timpani-like percussion at the climax.': 'Dàn nhạc đầy đủ: dây lặp nhịp, kèn cor trang trọng, violin bay bổng, kèn đồng và trống định âm ở cao trào.',
  'Piano/organ-led with extended chords, walk-ups, choir harmonies and a shout-style climax.': 'Piano/organ dẫn dắt với hợp âm mở rộng, bass đi lên, hợp xướng bè và cao trào mạnh mẽ.',
  'Chamber/orchestral classical texture with strict voice leading, Alberti/arpeggiated accompaniment and woodwind dialogue.': 'Kết cấu cổ điển thính phòng/dàn nhạc, dẫn bè chặt chẽ, đệm Alberti/rải hợp âm và đối thoại kèn gỗ.',
  'Church band + choir for congregational singing: clear melody, pad-led intro, build, breakdown verse, full final verse.': 'Ban nhạc nhà thờ + ca đoàn cho hội chúng hát: giai điệu rõ ràng, dạo đầu bằng pad, phát triển dần, đoạn lắng, đoạn cuối đầy đủ.',

  // score tab
  'Generate an arrangement (Arrange tab) to see the conductor score and individual parts.': 'Hãy tạo bản phối (thẻ Phối khí) để xem tổng phổ và từng bè.',
  'Full conductor score': 'Tổng phổ chỉ huy', 'Part: {n}': 'Bè: {n}', 'Concert pitch': 'Cao độ thực', 'Zoom': 'Phóng to', 'Edit notes': 'Sửa nốt', 'Close editor': 'Đóng trình sửa',
  'Print / PDF': 'In / PDF', 'All parts PDF': 'PDF tất cả các bè', 'Rendering notation…': 'Đang vẽ bản nhạc…',
  'Note editor': 'Trình sửa nốt', 'Measure': 'Ô nhịp', 'Previous measure': 'Ô nhịp trước', 'Next measure': 'Ô nhịp sau', 'Rest (no notes) in this measure.': 'Ô nhịp này nghỉ (không có nốt).',
  'Beat': 'Phách', 'Pitch (concert)': 'Cao độ (thực)', 'Sound': 'Âm thanh', 'out of range': 'ngoài tầm âm', '+ Add note': '+ Thêm nốt', 'Delete note': 'Xóa nốt',
  'Changes update the conductor score and this part together, and are saved and synced.': 'Thay đổi sẽ cập nhật cả tổng phổ lẫn bè này, và được lưu, đồng bộ.',
  'whole': 'tròn', 'dotted half': 'trắng chấm', 'half': 'trắng', 'dotted quarter': 'đen chấm', 'quarter': 'đen', 'dotted 8th': 'móc đơn chấm', 'eighth': 'móc đơn', '16th': 'móc kép',
  'Preparing {n} page set(s) for printing… ({r}/{n})': 'Đang chuẩn bị {n} phần để in… ({r}/{n})',

  // mixer & export
  'Generate an arrangement to use the mixer.': 'Hãy tạo bản phối để dùng bàn trộn âm.', 'Realistic sounds': 'Âm thanh thật',
  'Solo several parts to hear combinations (e.g. piano + bass + drums). Mute/solo/volume also apply to WAV/MP3 export.': 'Bật Solo nhiều bè để nghe kết hợp (ví dụ piano + bass + trống). Tắt tiếng/solo/âm lượng cũng áp dụng khi xuất WAV/MP3.',
  'Generate an arrangement to export it.': 'Hãy tạo bản phối để xuất file.', 'Notation (editable)': 'Bản nhạc (sửa được)',
  'Full score – MusicXML': 'Tổng phổ – MusicXML', 'Full score in concert pitch – MusicXML': 'Tổng phổ cao độ thực – MusicXML',
  'Everything (all parts + MIDI + charts) – ZIP': 'Tất cả (các bè + MIDI + hợp âm) – ZIP', 'Individual parts': 'Từng bè',
  'PDF: use "Print / PDF" or "All parts PDF" in the Score tab (choose "Save as PDF"; on iPhone use Share → Print → pinch to save as PDF). MusicXML opens in MuseScore, Finale, Sibelius, Dorico.':
    'PDF: dùng "In / PDF" hoặc "PDF tất cả các bè" ở thẻ Tổng phổ (chọn "Lưu thành PDF"; trên iPhone: Chia sẻ → In → chụm hai ngón để lưu PDF). MusicXML mở được bằng MuseScore, Finale, Sibelius, Dorico.',
  'Audio & MIDI': 'Âm thanh & MIDI', 'Full arrangement – MIDI': 'Toàn bản phối – MIDI', 'WAV (current mix)': 'WAV (theo bàn trộn hiện tại)', 'MP3 (current mix)': 'MP3 (theo bàn trộn hiện tại)',
  'Rendering… (can take up to a minute)': 'Đang dựng âm thanh… (có thể mất khoảng 1 phút)', 'Rendering & encoding… (up to a few minutes)': 'Đang dựng & mã hóa… (có thể mất vài phút)',
  'Audio files are rendered with the built-in synthesizer so they work offline. For studio-quality audio import the MIDI/MusicXML into a DAW or MuseScore (realistic server rendering with FluidSynth is part of Phase 3).':
    'File âm thanh được dựng bằng bộ tổng hợp có sẵn nên chạy được khi ngoại tuyến. Muốn chất lượng phòng thu, hãy nhập MIDI/MusicXML vào phần mềm DAW hoặc MuseScore (dựng âm thanh thật trên máy chủ bằng FluidSynth sẽ có ở Giai đoạn 3).',
  'Charts & instructions': 'Sơ đồ hợp âm & hướng dẫn', 'Chord chart (.txt)': 'Sơ đồ hợp âm (.txt)', 'Lyrics + chords (ChordPro)': 'Lời + hợp âm (ChordPro)',
  'Performance instructions (.md)': 'Hướng dẫn trình diễn (.md)', 'Performance instructions': 'Hướng dẫn trình diễn', '{l} failed: {e}': '{l} thất bại: {e}',

  // settings
  'Install the app': 'Cài đặt ứng dụng', 'Installed – running as an app.': 'Đã cài – đang chạy như ứng dụng.',
  'Open this page in Safari.': 'Mở trang này bằng Safari.', 'Tap the Share button.': 'Chạm nút Chia sẻ.', 'Choose Add to Home Screen.': 'Chọn "Thêm vào MH chính".',
  'Install on this computer': 'Cài trên máy tính này',
  'In Edge or Chrome on Windows use the install icon in the address bar (or menu → Apps → Install).': 'Trên Edge hoặc Chrome (Windows), bấm biểu tượng cài đặt ở thanh địa chỉ (hoặc menu → Ứng dụng → Cài đặt).',
  'Projects you have opened stay available offline; changes made offline are synced when you reconnect.': 'Các dự án đã mở vẫn dùng được khi ngoại tuyến; thay đổi sẽ được đồng bộ khi có mạng lại.',
  'Account & cloud sync (Windows ⇄ iPhone)': 'Tài khoản & đồng bộ đám mây (Windows ⇄ iPhone)',
  'To use the same projects on your computer and iPhone, connect a free Supabase project (one-time setup, see the README). Until then projects are saved on this device only.':
    'Để dùng cùng dự án trên máy tính và iPhone, hãy kết nối một dự án Supabase miễn phí (cài một lần, xem README). Trước khi kết nối, dự án chỉ lưu trên máy này.',
  'Supabase URL': 'Địa chỉ Supabase', 'Anon public key': 'Khóa công khai (anon)', 'Save connection': 'Lưu kết nối', 'Signed in as': 'Đã đăng nhập:',
  'Sync now': 'Đồng bộ ngay', 'Sign out': 'Đăng xuất', 'Signed out.': 'Đã đăng xuất.', 'Synced.': 'Đã đồng bộ.', 'Email': 'Email', 'Password': 'Mật khẩu',
  'Sign in': 'Đăng nhập', 'Create account': 'Tạo tài khoản', 'Email me a link': 'Gửi liên kết đăng nhập qua email', 'Signed in.': 'Đã đăng nhập.',
  'Account created. Check your email to confirm, then sign in.': 'Đã tạo tài khoản. Hãy kiểm tra email để xác nhận rồi đăng nhập.',
  'Sign-in link sent to your email.': 'Đã gửi liên kết đăng nhập vào email.', 'Disconnect cloud': 'Ngắt kết nối đám mây', 'About': 'Giới thiệu',
  'Last sync: pushed {a}, pulled {b}, files {c}': 'Lần đồng bộ gần nhất: gửi {a}, nhận {b}, file {c}',
  // sheet music reading (OMR)
  'Read notes': 'Đọc nốt nhạc', 'Reading… {t}': 'Đang đọc… {t}', 'Open Settings': 'Mở Cài đặt', 'Reading failed: {e}': 'Đọc không thành công: {e}',
  'Reading the notation. One page usually takes 30 seconds to 2 minutes; longer if the server was asleep.': 'Đang đọc bản nhạc. Mỗi trang thường mất từ 30 giây đến 2 phút; lâu hơn nếu máy chủ đang "ngủ".',
  'Reading notes from PDF or photos needs the free sheet-music reading server. Set it up once in Settings.': 'Để đọc nốt nhạc từ PDF hoặc ảnh, cần máy chủ đọc bản nhạc miễn phí. Chỉ cần cài đặt một lần trong mục Cài đặt.',
  'Could not reach the sheet-music reading server. If it has not been used for a while it may be waking up: wait a minute and try again.': 'Không kết nối được máy chủ đọc bản nhạc. Nếu lâu rồi chưa dùng, máy chủ có thể đang khởi động lại: xin chờ khoảng một phút rồi thử lại.',
  'This picture format cannot be read. Save the photo as JPG or PNG (on iPhone: Settings → Camera → Formats → Most Compatible) and upload it again.': 'Không đọc được định dạng ảnh này. Hãy lưu ảnh dạng JPG hoặc PNG (trên iPhone: Cài đặt → Camera → Định dạng → Tương thích nhất) rồi tải lên lại.',
  'Notes read. {n} measure(s) are marked for checking (see Analysis).': 'Đã đọc xong nốt nhạc. Có {n} ô nhịp được đánh dấu cần kiểm tra (xem mục Phân tích).',
  'Notes read. Please compare with the printed page.': 'Đã đọc xong nốt nhạc. Xin so lại với bản in.',
  'Sheet music reading (PDF & photos)': 'Đọc bản nhạc (PDF và ảnh)',
  'Reading notes from PDF or photos uses Audiveris, a free open-source program that needs more power than a phone has, so it runs on your own server (Google Cloud Run, free for light use). Your files are only processed there and are deleted right after.': 'Việc đọc nốt nhạc từ PDF hoặc ảnh dùng Audiveris, một chương trình miễn phí, mã nguồn mở. Chương trình này cần máy mạnh hơn điện thoại, nên chạy trên máy chủ của riêng Mục sư (Google Cloud Run, miễn phí khi dùng ít). File chỉ được xử lý ở đó và bị xóa ngay sau đó.',
  'Server address': 'Địa chỉ máy chủ', 'Save and test': 'Lưu và kiểm tra', 'Connecting…': 'Đang kết nối…',
  'Connected: {e}. You can now press "Read notes" next to a PDF or photo.': 'Đã kết nối: {e}. Bây giờ có thể bấm "Đọc nốt nhạc" bên cạnh file PDF hoặc ảnh.',
  'Could not connect ({e}). Check the address; a server that was asleep can take a minute to wake up, then try again.': 'Không kết nối được ({e}). Hãy kiểm tra lại địa chỉ; máy chủ đang "ngủ" có thể mất khoảng một phút để khởi động, rồi thử lại.',
  'Tips for good results: use the original PDF or a straight, sharp, well-lit photo of one page; printed music reads well, handwriting does not.': 'Mẹo để đọc chính xác: dùng file PDF gốc, hoặc ảnh chụp thẳng, rõ nét, đủ sáng, mỗi ảnh một trang; bản nhạc in đọc tốt, bản viết tay thì không.',
  'This score was read automatically from an image (OMR). Compare it with the printed page before relying on it.': 'Bản nhạc này được đọc tự động từ hình ảnh (OMR). Xin so lại với bản in trước khi sử dụng.',
  'Check measures {m}: the notes add up to more beats than the time signature (a duration, dot or rest was probably misread).': 'Kiểm tra ô nhịp {m}: tổng trường độ nhiều hơn số chỉ nhịp (có thể đọc sai hình nốt, dấu chấm dôi hoặc dấu lặng).',
  'Check measures {m}: the notes add up to fewer beats than the time signature (a note, dot or rest may be missing).': 'Kiểm tra ô nhịp {m}: tổng trường độ ít hơn số chỉ nhịp (có thể thiếu nốt, dấu chấm dôi hoặc dấu lặng).',
  'Check measures {m}: a note is far outside the usual range (a ledger line or clef may have been misread).': 'Kiểm tra ô nhịp {m}: có nốt nằm quá xa tầm âm thông thường (có thể đọc sai dòng kẻ phụ hoặc khóa nhạc).',
  'No notes were recognized in part "{p}".': 'Không nhận ra nốt nào trong bè "{p}".',
  'Section {n} of the recognized score has a different number of staves and was left out; check the end of the piece.': 'Phần {n} của bản nhạc có số khuông khác và đã bị bỏ ra; xin kiểm tra đoạn cuối bài.',
  'Recognition note: {d}': 'Ghi chú khi đọc: {d}',
  'Page {p}: the reader had trouble with measure {m} of that page; check it.': 'Trang {p}: chương trình gặp khó khi đọc ô nhịp thứ {m} của trang đó; xin kiểm tra lại.',
  'Lyrics were read by text recognition; Vietnamese accents and syllable splits may be wrong.': 'Lời ca được đọc bằng nhận dạng chữ; dấu tiếng Việt và cách tách âm tiết có thể sai.',
  // transcription from recordings (audio → notes)
  'Transcribe to notes': 'Ký âm thành nốt nhạc', 'Transcribing… {t}': 'Đang ký âm… {t}', 'Quick tempo & key': 'Đo nhanh nhịp độ và giọng',
  'Transcription failed: {e}': 'Ký âm không thành công: {e}', 'from audio': 'ký âm từ bản thu',
  'Recordings (MP3, WAV, M4A): press "Transcribe to notes" next to the file. The app separates voice and instruments, writes down melody, bass and chords, and marks the measures to check by ear.':
    'Bản thu âm (MP3, WAV, M4A): bấm "Ký âm thành nốt nhạc" bên cạnh file. Ứng dụng tách giọng hát khỏi nhạc cụ, ghi lại giai điệu, bè trầm và hợp âm, rồi đánh dấu những ô nhịp cần nghe lại để kiểm tra.',
  'Separating voice and instruments, then writing down the notes. A 4-minute song takes about 3–6 minutes; longer if the server was asleep. Keep this page open.':
    'Đang tách giọng hát và nhạc cụ, rồi ghi thành nốt nhạc. Một bài dài 4 phút cần khoảng 3–6 phút; lâu hơn nếu máy chủ đang ngủ. Xin để nguyên trang này.',
  'Transcribing recordings needs the free audio transcription server. Set it up once in Settings.':
    'Để ký âm từ bản thu, cần máy chủ ký âm miễn phí. Chỉ cần cài một lần trong Cài đặt.',
  'Could not reach the audio transcription server. If it has not been used for a while it may be waking up: wait a minute and try again.':
    'Không kết nối được máy chủ ký âm. Nếu lâu rồi chưa dùng, máy chủ có thể đang khởi động: xin đợi một phút rồi thử lại.',
  'Notes transcribed. {n} measure(s) are marked for checking by ear (see Analysis).': 'Đã ký âm xong. Có {n} ô nhịp được đánh dấu cần nghe lại để kiểm tra (xem mục Phân tích).',
  'Notes transcribed. Please listen and compare with the recording.': 'Đã ký âm xong. Xin nghe lại và so với bản thu.',
  'Transcription from recordings (MP3)': 'Ký âm từ bản thu (MP3)',
  'Writing down notes from a recording uses Demucs (separates voice, bass, drums and other instruments) and Basic Pitch (turns sound into notes), free open-source programs that need more power than a phone has. They run on your own server (Google Cloud Run). Your recordings are only processed there and are deleted right after.':
    'Việc ký âm từ bản thu dùng Demucs (tách giọng hát, bè trầm, trống và các nhạc cụ khác) và Basic Pitch (chuyển âm thanh thành nốt nhạc), là các chương trình mã nguồn mở miễn phí nhưng cần cấu hình mạnh hơn điện thoại. Chúng chạy trên máy chủ riêng của bạn (Google Cloud Run). Bản thu chỉ được xử lý ở đó và bị xóa ngay sau đó.',
  'Connected: {e}. You can now press "Transcribe to notes" next to a recording.': 'Đã kết nối: {e}. Bây giờ có thể bấm "Ký âm thành nốt nhạc" bên cạnh bản thu.',
  'Tips for good results: a clear recording where the melody is sung or played distinctly; one song per file, up to 10 minutes. Live recordings with much echo or several singers on the melody give less exact results.':
    'Mẹo để ký âm chính xác: dùng bản thu rõ ràng, giai điệu được hát hoặc chơi rõ nét; mỗi file một bài, tối đa 10 phút. Bản thu trực tiếp có nhiều tiếng vang hoặc nhiều người cùng hát giai điệu sẽ cho kết quả kém chính xác hơn.',
  'This address is not the audio transcription server.': 'Địa chỉ này không phải máy chủ ký âm.',
  'The recording is shorter than 2 seconds.': 'Bản thu ngắn hơn 2 giây.',
  'The recording is longer than {n} minutes; trim it and try again.': 'Bản thu dài hơn {n} phút; xin cắt ngắn rồi thử lại.',
  'Could not decode the audio file: {e}': 'Không giải mã được file âm thanh: {e}',
  'Unsupported file type {x}; send MP3, WAV, M4A, AAC, OGG or FLAC.': 'Không hỗ trợ loại file {x}; xin dùng MP3, WAV, M4A, AAC, OGG hoặc FLAC.',
  'File is larger than {n} MB.': 'File lớn hơn {n} MB.',
  'Melody (from recording)': 'Giai điệu (ký âm từ bản thu)', 'Bass line (from recording)': 'Bè trầm (ký âm từ bản thu)',
  'This score was transcribed automatically from a recording. Listen and compare before relying on it; rhythms are rounded to the nearest 16th note and lyrics are not transcribed.':
    'Bản nhạc này được ký âm tự động từ bản thu. Xin nghe và so lại trước khi sử dụng; tiết tấu được làm tròn đến nốt móc kép gần nhất và lời ca chưa được ghi lại.',
  'The melody was taken from the separated singing voice; the bass line from the separated bass; chords from the accompaniment.':
    'Giai điệu được lấy từ giọng hát đã tách riêng; bè trầm từ đàn bass đã tách riêng; hợp âm từ phần đệm.',
  'No singing voice was found, so the melody is the top line of the instruments; check that it is the tune and not an accompaniment figure.':
    'Không tìm thấy giọng hát, nên giai điệu là bè cao nhất của nhạc cụ; xin kiểm tra đó là giai điệu chính chứ không phải hình đệm.',
  'The recording was not separated into voice and instruments, so melody and bass were read from the full mix and are less reliable.':
    'Bản thu chưa được tách giọng hát và nhạc cụ, nên giai điệu và bè trầm được đọc từ toàn bộ âm thanh hòa chung, độ tin cậy thấp hơn.',
  'Separating voice and instruments failed on the server; the full mix was used instead.': 'Máy chủ tách giọng hát và nhạc cụ không thành công; đã dùng toàn bộ âm thanh hòa chung thay thế.',
  'No melody notes were found in the recording.': 'Không tìm thấy nốt giai điệu nào trong bản thu.',
  'No steady beat was found (free rhythm or very short recording); bar lines are placed on an even grid and need checking.':
    'Không tìm thấy phách đều (tiết tấu tự do hoặc bản thu quá ngắn); vạch nhịp được đặt theo lưới đều và cần kiểm tra lại.',
  'The time signature and the position of the first downbeat are uncertain ({c}% confidence); check whether the piece is in 3 or 4 and where bar 1 starts.':
    'Số chỉ nhịp và vị trí phách mạnh đầu tiên chưa chắc chắn (độ tin cậy {c}%); xin kiểm tra bài thuộc nhịp 3 hay nhịp 4 và ô nhịp 1 bắt đầu ở đâu.',
  'The key detected from the recording is uncertain ({c}% confidence).': 'Giọng xác định từ bản thu chưa chắc chắn (độ tin cậy {c}%).',
  'Check the melody in measures {m}: some notes were faint or doubtful in the recording.': 'Kiểm tra giai điệu ở ô nhịp {m}: một số nốt nghe mờ hoặc chưa chắc chắn trong bản thu.',
  'Check the chords in measures {m}: the harmony heard there matches no chord clearly.': 'Kiểm tra hợp âm ở ô nhịp {m}: hòa âm nghe được ở đó không khớp rõ với hợp âm nào.',
  'Check the rhythm in measures {m}: the beat slows, speeds up or holds there (rubato or fermata).': 'Kiểm tra tiết tấu ở ô nhịp {m}: phách chậm lại, nhanh lên hoặc ngân giữ ở đó (rubato hoặc dấu lưu).',
  '{n} note(s) were moved to the nearest 16th note.': '{n} nốt đã được dời về vị trí nốt móc kép gần nhất.',
  '{n} very short fragment(s) (shorter than a 16th note, usually slides or vibrato) were left out.': 'Đã bỏ {n} đoạn âm rất ngắn (ngắn hơn nốt móc kép, thường là luyến trượt hoặc rung giọng).',
  'Using {n} chords detected in the recording.': 'Dùng {n} hợp âm nhận ra từ bản thu.',
  'Chords were detected from the recording; {n} of them are doubtful (marked "?"). Check them by ear.': 'Hợp âm được nhận ra từ bản thu; {n} hợp âm chưa chắc chắn (đánh dấu "?"). Xin nghe lại để kiểm tra.',
  'Chords were detected from the recording; check them by ear.': 'Hợp âm được nhận ra từ bản thu; xin nghe lại để kiểm tra.',
};

// generated-text vocabulary (analysis, arranger, QC); later keys refine earlier ones
Object.assign(VI, VI_MUSIC, VI_BAND, VI_FL, VI_WORSHIP);
