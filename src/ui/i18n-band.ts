// Vietnamese for the simple worship band workflow: mood cues printed on the
// parts, the band leader's guide, the lyric editor, PDF export and the
// one-step "drop a PDF" flow. Keys are the English text used in the code.

export const VI_BAND: Record<string, string> = {
  // ---------- style ----------
  'Simple Worship Band': 'Ban nhạc thờ phượng – đơn giản',
  'Easy, clear parts for a church band (vocal, keys, acoustic & electric guitar, bass, drums, pad). Every part says in plain words where to play softly, build, and play strong.':
    'Bè dễ chơi, rõ ràng cho ban nhạc Hội Thánh (hát chính, keyboard, guitar thùng, guitar điện, bass, trống, pad). Mỗi bè ghi bằng lời dễ hiểu chỗ nào chơi nhẹ, chỗ nào xây dựng, chỗ nào chơi mạnh.',
  'The original chords exactly (no reharmonization), so the band and the congregation stay together.':
    'Giữ đúng hợp âm gốc (không phối lại hòa âm) để ban nhạc và hội chúng luôn đi cùng nhau.',
  'Soft start with keys and pad, guitars and bass join, drums carry the build, everyone plays strong at the climax, quiet ending.':
    'Mở đầu nhẹ với keyboard và pad, guitar và bass vào sau, trống dẫn phần xây dựng, cả ban chơi mạnh ở cao trào, kết thúc lắng đọng.',

  // ---------- mood cues on the parts ----------
  'STILL': 'LẮNG ĐỌNG', 'GENTLE': 'NHẸ NHÀNG', 'BUILD': 'XÂY DỰNG', 'STRONG': 'MẠNH MẼ', 'CLIMAX': 'CAO TRÀO', 'ENDING': 'KẾT',
  'STILL – {a}': 'LẮNG ĐỌNG – {a}', 'GENTLE – {a}': 'NHẸ NHÀNG – {a}', 'BUILD – {a}': 'XÂY DỰNG – {a}', 'STRONG – {a}': 'MẠNH MẼ – {a}',
  'CLIMAX – {a}': 'CAO TRÀO – {a}', 'ENDING – {a}': 'KẾT – {a}',
  'rest': 'nghỉ',
  'last hit with the band, then let it ring': 'đánh cú cuối cùng với cả ban rồi để ngân',
  'play the last chords slowly, hold the final note': 'chơi chậm các hợp âm cuối, ngân dài nốt cuối',
  'cymbal swell with mallets only': 'chỉ vê cymbal bằng dùi nỉ (to dần)',
  'simple beat, light hi-hat': 'nhịp cơ bản, hi-hat nhẹ',
  'full beat, a fill into the next section': 'nhịp đầy đủ, dồn trống (fill) vào đoạn sau',
  'full beat, crash on beat 1': 'nhịp đầy đủ, crash ở phách 1',
  'long root notes': 'ngân dài nốt gốc hợp âm',
  'root and fifth, half notes': 'nốt gốc và nốt quãng 5, nốt trắng',
  'steady quarter notes, strong': 'nốt đen đều đặn, chắc và mạnh',
  'soft long chords': 'hợp âm ngân dài, nhẹ',
  'gentle flowing left hand': 'tay trái rải nhẹ nhàng',
  'chords on every beat': 'bấm hợp âm mỗi phách',
  'strong chords with both hands': 'hợp âm mạnh bằng hai tay',
  'soft fingerpicking': 'móc dây (fingerpicking) nhẹ',
  'strum on every beat': 'quạt mỗi phách',
  'full strumming': 'quạt đầy đủ',
  'long soft notes, volume swells': 'nốt ngân dài, nhẹ, vặn volume to dần',
  'long notes, more volume': 'nốt ngân dài, to hơn',
  'soft pad, hold the chords': 'pad nhẹ, giữ hợp âm',
  'fuller pad, hold the chords': 'pad dày hơn, giữ hợp âm',
  'sing gently, let the words speak': 'hát nhẹ nhàng, để lời ca nói lên',
  'warm, growing voice': 'giọng ấm, lớn dần',
  'strong and confident': 'mạnh mẽ và tự tin',
  'full voice': 'hát hết giọng',
  'play softly': 'chơi nhẹ', 'grow a little': 'to dần một chút', 'play strong': 'chơi mạnh',

  // ---------- band leader's guide ----------
  "Band leader's guide": 'Hướng dẫn cho người điều khiển ban nhạc',
  'Key {k} · {m} · ♩ = {bpm} · {n} measures · {d}': 'Giọng {k} · nhịp {m} · ♩ = {bpm} · {n} ô nhịp · {d}',
  'Count in softly (1-2-3-4); the keys start alone.': 'Đếm nhịp nhẹ (1-2-3-4); keyboard vào một mình trước.',
  'Count in softly (1-2-3-4) and start together.': 'Đếm nhịp nhẹ (1-2-3-4) rồi cả ban cùng vào.',
  'Slow down a little at the end; hold the last chord until the leader closes it.': 'Chậm lại một chút ở cuối; ngân hợp âm cuối cho đến khi người điều khiển ra hiệu dứt.',
  'Climax: everyone plays strong. Lift your hand high; the drums play a fill into it.': 'Cao trào: cả ban chơi mạnh. Giơ tay lên cao; trống dồn (fill) để vào đoạn này.',
  'Big lift: raise your hand; the drums play a fill and the whole band comes in.': 'Bùng lên: giơ tay lên; trống dồn (fill) và cả ban cùng vào.',
  'Build: raise your hand a little; play a bit louder.': 'Xây dựng: giơ tay lên một chút; chơi to hơn một chút.',
  'Bring it down: palm down; only the keys and the pad keep playing softly.': 'Hạ xuống: úp lòng bàn tay xuống; chỉ còn keyboard và pad chơi nhẹ.',
  'Get softer: palm down slowly.': 'Nhỏ dần: từ từ úp lòng bàn tay xuống.',
  'Keep the same feel.': 'Giữ nguyên cảm xúc như đoạn trước.',
  'Each section has a letter (A, B, C…) printed in a box on every part. Call the letter to restart from there in rehearsal.':
    'Mỗi đoạn có một chữ cái (A, B, C…) trong ô vuông trên mọi bè. Khi tập, gọi chữ cái đó để cả ban bắt đầu lại từ chỗ ấy.',
  'Level ●○○○○ to ●●●●● shows how full and loud the band plays: 1–2 still and soft, 3 building, 4 strong, 5 climax.':
    'Mức ●○○○○ đến ●●●●● cho biết ban nhạc chơi dày và to đến đâu: 1–2 lắng đọng và nhẹ, 3 xây dựng, 4 mạnh mẽ, 5 cao trào.',
  'Every part has the same mood words at the same places (STILL, GENTLE, BUILD, STRONG, CLIMAX), so the whole band moves together.':
    'Mọi bè đều có cùng chữ chỉ cảm xúc ở cùng chỗ (LẮNG ĐỌNG, NHẸ NHÀNG, XÂY DỰNG, MẠNH MẼ, CAO TRÀO), nên cả ban chuyển đoạn cùng nhau.',
  'p = soft, mp = medium soft, mf = medium loud, f = loud, ff = very loud. A long open wedge (<) = get louder; a closing wedge (>) = get softer.':
    'p = nhẹ, mp = hơi nhẹ, mf = hơi mạnh, f = mạnh, ff = rất mạnh. Dấu mở rộng (<) = to dần; dấu khép lại (>) = nhỏ dần.',
  'The melody with the lyrics is printed above every instrument part, so every player can follow the singers.':
    'Giai điệu kèm lời ca được in phía trên mỗi bè nhạc cụ, để mọi người chơi đều theo kịp người hát.',
  "The bird's-eye sign over the last note (fermata) = hold until the leader closes.": 'Dấu mắt chim (fermata) trên nốt cuối = ngân cho đến khi người điều khiển ra hiệu dứt.',
  'Leader': 'Người điều khiển', 'Resting': 'Nghỉ', 'Chords': 'Hợp âm', 'How to read the parts': 'Cách đọc các bè',
  'm. {a}–{b}': 'ô {a}–{b}',

  // ---------- import notes ----------
  'Repeat signs, endings and D.C./D.S. were written out in playing order ({a} printed measures → {b} played measures; measures are numbered in playing order).':
    'Dấu nhắc lại, khung lần 1/lần 2 và D.C./D.S. đã được viết ra theo đúng thứ tự chơi ({a} ô nhịp in trên bản nhạc → {b} ô nhịp khi chơi; số ô nhịp được đánh theo thứ tự chơi).',
  'In repeated passages the 1st time uses lyric line 1 and the 2nd time lyric line 2. Check the lyrics in the Lyrics tab.':
    'Trong đoạn nhắc lại, lần 1 dùng dòng lời 1, lần 2 dùng dòng lời 2. Hãy kiểm tra lời ca ở thẻ Lời ca.',
  // ---------- band page, lyrics, quick flow (UI) ----------
  'Worship band': 'Ban nhạc thờ phượng', 'Band': 'Ban nhạc', 'Lyrics': 'Lời ca',
  'Arrange for the worship band': 'Phối khí cho ban nhạc thờ phượng',
  'One press makes simple, clear parts for vocal, keys, acoustic and electric guitar, bass, drums and pad, with the lyrics and plain-language cues for soft, building and strong moments.':
    'Chỉ một lần bấm, ứng dụng viết các bè đơn giản, rõ ràng cho hát chính, keyboard, guitar thùng, guitar điện, bass, trống và pad, kèm lời ca và ghi chú dễ hiểu cho chỗ lắng đọng, xây dựng và mạnh mẽ.',
  'Arrange for the band now': 'Phối khí cho ban nhạc ngay',
  'Upload a sheet music PDF on the Project page first.': 'Hãy tải bản nhạc PDF lên ở trang Dự án trước.',
  'Download sheet music (PDF)': 'Tải bản nhạc (PDF)',
  'Print the melody with lyrics above every instrument part': 'In giai điệu kèm lời ca phía trên mỗi bè nhạc cụ',
  'Making the PDF…': 'Đang tạo PDF…', 'Making the PDFs…': 'Đang tạo các file PDF…',
  'Band book': 'Tập nhạc ban nhạc', 'PDF parts': 'Các bè PDF', 'Band guide': 'Hướng dẫn ban nhạc', 'Full score': 'Tổng phổ',
  'One PDF file: guide + lyrics + full score + all parts': 'Một file PDF: hướng dẫn + lời ca + tổng phổ + tất cả các bè',
  'Separate PDF for each instrument (ZIP)': 'Mỗi nhạc cụ một file PDF riêng (ZIP)',
  'Single files': 'Từng file riêng',
  'Guide as text (.md)': 'Hướng dẫn dạng văn bản (.md)',
  'Check or type the lyrics (Vietnamese / English)': 'Kiểm tra hoặc gõ lời ca (Việt / Anh)',
  'Arrange again with the corrected notes and lyrics': 'Phối lại với nốt và lời ca đã sửa',
  'Level {n} of 5': 'Mức {n} trên 5',
  'PDF failed: {e}': 'Tạo PDF thất bại: {e}',
  'Upload a score first.': 'Hãy tải bản nhạc lên trước.',
  'No melody was found in this score.': 'Không tìm thấy giai điệu trong bản nhạc này.',
  'Lyrics saved. Press "Arrange again" so the band sheets get the new lyrics.': 'Đã lưu lời ca. Bấm "Phối lại" để các bè của ban nhạc có lời ca mới.',
  'This PDF has no text inside (it is a scanned picture), so the lyrics cannot be copied from it. Type or paste the lyrics below.':
    'File PDF này không có chữ bên trong (là ảnh quét), nên không lấy lời ca từ đó được. Hãy gõ hoặc dán lời ca vào bên dưới.',
  'The notes have no lyrics yet. Copy the lyric lines from the PDF text below into the boxes.': 'Các nốt chưa có lời. Hãy chép các dòng lời từ phần chữ của PDF bên dưới vào các ô.',
  'Lyrics compared with the text inside the PDF: {c} syllable(s) corrected, {u} could not be matched (check those by eye).':
    'Đã so lời ca với chữ bên trong PDF: sửa {c} âm tiết, {u} âm tiết không đối chiếu được (hãy kiểm tra bằng mắt).',
  'Could not read the PDF text: {e}': 'Không đọc được chữ trong PDF: {e}',
  '{n} notes to sing': '{n} nốt có lời',
  'Vietnamese: one word = one note. English: join the syllables of a word with "-" (A-ma-zing). "_" holds the previous syllable over one more note; "*" leaves a note without words.':
    'Tiếng Việt: mỗi chữ = một nốt. Tiếng Anh: nối các âm tiết của một từ bằng "-" (A-ma-zing). "_" kéo dài âm tiết trước thêm một nốt (luyến); "*" để một nốt không có lời.',
  'Reading the PDF text…': 'Đang đọc chữ trong PDF…',
  'Take the exact lyrics from the text inside the PDF': 'Lấy lời ca chính xác từ chữ bên trong PDF',
  'No lyrics yet. Add a Vietnamese and/or an English line.': 'Chưa có lời ca. Hãy thêm dòng tiếng Việt và/hoặc tiếng Anh.',
  'Line {n}': 'Dòng {n}', 'Verse': 'Lời', 'Vietnamese': 'Tiếng Việt', 'English': 'Tiếng Anh', 'Other language': 'Ngôn ngữ khác',
  '{n} word(s) more than notes: {w}': 'Thừa {n} chữ so với số nốt: {w}',
  '{a} of {b} notes have words': '{a} trên {b} nốt có lời',
  '+ Vietnamese line': '+ Dòng tiếng Việt', '+ English line': '+ Dòng tiếng Anh', 'Save lyrics': 'Lưu lời ca', 'Arrange again': 'Phối lại',
  'Lines of the same verse are sung together (e.g. Vietnamese and English under the same notes). Verse 2 is used the 2nd time through the song, verse 3 the 3rd time.':
    'Các dòng cùng một lời được in cùng nhau (ví dụ tiếng Việt và tiếng Anh dưới cùng các nốt). Lời 2 dùng cho lần hát thứ 2, lời 3 cho lần thứ 3.',
  'Text found inside the PDF': 'Chữ tìm thấy bên trong PDF',
  'Words under each note, measure by measure': 'Lời dưới từng nốt, theo từng ô nhịp',
  '"·" = a note without words. Compare with the printed page; if a word sits on the wrong note, add or remove "_" or "*" in the line above.':
    '"·" = nốt không có lời. Hãy so với bản in; nếu một chữ nằm sai nốt, thêm hoặc bớt "_" hay "*" ở dòng lời phía trên.',
  'Drop a sheet music PDF – arrange for the worship band at once': 'Bỏ bản nhạc PDF vào – phối khí ngay cho ban nhạc thờ phượng',
  'Working on {f}…': 'Đang xử lý {f}…', 'Tap to choose a PDF, or drop it here': 'Bấm để chọn file PDF, hoặc kéo thả vào đây',
  'PDF · photo (JPG/PNG) · MusicXML · MIDI · MP3/WAV': 'PDF · ảnh chụp (JPG/PNG) · MusicXML · MIDI · MP3/WAV',
  'Saving the file': 'Lưu file', 'Reading the notes and lyrics': 'Đọc nốt nhạc và lời ca', 'Arranging for the band': 'Phối khí cho ban nhạc',
  'One page usually takes 30 seconds to 2 minutes; longer if the server was asleep. Keep this page open.':
    'Mỗi trang thường mất 30 giây đến 2 phút; lâu hơn nếu máy chủ đang ngủ. Hãy giữ trang này mở.',
  'Close': 'Đóng',
  'You get: a guide for the band leader, a lyrics & chords sheet (Vietnamese and English), the full score and one part for every instrument with the melody and lyrics above it, as one PDF or one PDF per instrument.':
    'Bạn nhận được: bản hướng dẫn cho người điều khiển ban nhạc, tờ lời ca & hợp âm (tiếng Việt và tiếng Anh), tổng phổ và bè riêng cho từng nhạc cụ có giai điệu kèm lời ca ở trên, gộp trong một file PDF hoặc mỗi nhạc cụ một file PDF.',
  'Open the band sheets': 'Mở các bè của ban nhạc',
  'Use a PDF, a photo (JPG/PNG), MusicXML, MIDI or a recording.': 'Hãy dùng file PDF, ảnh chụp (JPG/PNG), MusicXML, MIDI hoặc bản thu âm.',
  'Arrangement updated with the corrected notes and lyrics.': 'Bản phối đã được cập nhật với nốt và lời ca đã sửa.',
  'Which score': 'Bản nhạc nào', 'Original (read from the file) – to correct wrong notes': 'Bản gốc (đọc từ file) – để sửa nốt đọc sai',
  'You are looking at the original as it was read from the file. Compare it with the printed page and correct wrong notes with "Edit notes"; then press "Arrange again".':
    'Bạn đang xem bản gốc như đã đọc từ file. Hãy so với bản in và sửa nốt sai bằng "Sửa nốt"; sau đó bấm "Phối lại".',
  '"~" puts two words on one note (nơi~đây). Verse numbers and "ĐK:" may be typed; they take no note.': '"~" đặt hai chữ vào một nốt (nơi~đây). Có thể gõ số lời và "ĐK:"; chúng không chiếm nốt nào.',
  'Not saved: line {n} has more words than notes, so its last words would be lost ({w}). Join syllables sung on one note with "~", remove an extra "_" or "*", or add the missing notes in Score & Parts.':
    'Chưa lưu: dòng {n} có nhiều chữ hơn số nốt nên những chữ cuối sẽ bị mất ({w}). Hãy nối các chữ hát trên cùng một nốt bằng "~", bớt "_" hoặc "*" thừa, hoặc thêm nốt còn thiếu trong Tổng phổ & bè.',
  'Check of the arranged score': 'Kiểm tra lời ca trong bản phối', '{n} to check': '{n} chỗ cần kiểm tra', 'all correct': 'đúng hết',
  'All {n} syllables of the song are printed under their own notes, in {p} vocal part(s).': 'Cả {n} âm tiết của bài hát đều nằm đúng dưới nốt của mình, trong {p} bè hát.',
  'Melody with the words, as printed': 'Giai điệu kèm lời ca, như khi in',
  'lyrics': 'lời ca',
  'Lyrics: all {n} syllables of the song are printed under their own notes.': 'Lời ca: cả {n} âm tiết của bài hát đều nằm đúng dưới nốt của mình.',
  'Correct the words in the Lyrics tab, then press "Arrange again".': 'Hãy sửa lời trong mục Lời ca, rồi bấm "Phối lại".',
  'Original, line {n}: check the hyphen at "{w}".': 'Bản gốc, dòng {n}: hãy kiểm tra dấu gạch nối ở chữ "{w}".',
  'No part of this arrangement carries the words. Add a lead vocal or a choir and arrange again.': 'Bản phối này không có bè nào mang lời ca. Hãy thêm bè hát chính hoặc ca đoàn rồi phối lại.',
  'Line {n} ("{w}…") is not printed in this arrangement. Choose more verses / passes, or arrange again.': 'Dòng {n} ("{w}…") không được in trong bản phối này. Hãy chọn thêm số lời / số lần hát, hoặc phối lại.',
  'Line {n}: the song has "{a}" on this note, the score has "{b}".': 'Dòng {n}: ở nốt này bài hát có chữ "{a}", bản phối có chữ "{b}".',
  'Line {n}: "{w}" is on a different note than in the song.': 'Dòng {n}: chữ "{w}" nằm trên nốt khác với bài hát.',
  '{p}: "{b}" is printed where the melody sings "{a}".': '{p}: in chữ "{b}" ở chỗ giai điệu hát "{a}".',
  'The repeated passage has {n} more lyric line(s) than times it is played; those lines were left out. Add them in the Lyrics tab.':
    'Đoạn nhắc lại có nhiều hơn {n} dòng lời so với số lần chơi; các dòng đó chưa được đưa vào. Hãy thêm chúng trong mục Lời ca.',
  'Lyrics were taken from the text inside the PDF: {m} of {n} syllables matched, {a} missing syllable(s) added. Check the others by eye.':
    'Lời ca đã được lấy từ chữ bên trong PDF: khớp {m} trên {n} âm tiết, thêm {a} âm tiết còn thiếu. Hãy kiểm tra bằng mắt những chữ còn lại.',
  'The words were typed in an old Vietnamese font ({f}); they were converted to Unicode.': 'Lời được gõ bằng font tiếng Việt cũ ({f}); đã chuyển sang Unicode.',
  '{n} grace note(s) in the original are not copied; add them by hand if they are needed.': 'Có {n} nốt hoa mỹ trong bản gốc chưa được chép lại; hãy thêm bằng tay nếu cần.',
  'Opening the original…': 'Đang mở bản gốc…',
  '{n} measure(s) still to compare with the original': 'Còn {n} ô nhịp cần đối chiếu với bản gốc',
  'No measures are marked for checking': 'Không có ô nhịp nào bị đánh dấu cần kiểm tra',
  'These measures are red in the score. The reader was not sure of them and nothing was changed by guessing. Compare each with the original, correct it if needed, then confirm it.':
    'Các ô nhịp này có màu đỏ trong bản nhạc. Máy đọc chưa chắc chắn và không tự ý đoán sửa. Hãy so từng ô với bản gốc, sửa nếu cần, rồi xác nhận.',
  'The reader had trouble here.': 'Máy đọc gặp khó khăn ở chỗ này.',
  'Too many beats: a note, dot or rest was probably misread.': 'Thừa phách: có thể đọc sai một nốt, dấu chấm hoặc dấu lặng.',
  'Too few beats: a note, dot or rest may be missing.': 'Thiếu phách: có thể sót một nốt, dấu chấm hoặc dấu lặng.',
  'A note is far outside the usual range.': 'Có nốt nằm xa ngoài âm vực thông thường.',
  'Checked, it is correct': 'Đã đối chiếu, đúng rồi',
  'Hide the original page': 'Ẩn trang gốc', 'Show the original page beside the score': 'Xem trang gốc bên cạnh bản nhạc',
  'Download this score (PDF)': 'Tải bản nhạc này (PDF)',
  'quarter in a triplet': 'đen trong liên ba', 'eighth in a triplet': 'móc đơn trong liên ba', '16th in a triplet': 'móc kép trong liên ba', '32nd': 'móc ba',
  'Words to compare with the original': 'Những chữ cần đối chiếu với bản gốc',
  'These do not look like correctly spelled syllables; they were probably misread. Nothing was changed by guessing: compare them with the printed page and correct them in the line.':
    'Những chữ này không giống âm tiết viết đúng chính tả, có thể đã bị đọc sai. Ứng dụng không tự đoán để sửa: hãy so với bản in rồi sửa trong dòng lời.',
  'Lyrics & chords': 'Lời ca & hợp âm', 'Melody & lyrics': 'Giai điệu & lời ca',
};
