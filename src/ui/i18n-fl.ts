// Vietnamese for "Export for FL Studio": the button, its help text, and the
// guide/song map written into the ZIP. Keys are the English text in the code.

export const VI_FL: Record<string, string> = {
  // ---------- export tab ----------
  'FL Studio': 'FL Studio',
  'Export for FL Studio (MIDI package – ZIP)': 'Xuất cho FL Studio (gói MIDI – ZIP)',
  'Preparing the FL Studio package…': 'Đang chuẩn bị gói FL Studio…',
  'One MIDI file with every instrument on its own named track (correct General MIDI sound, drums on channel 10), tempo, time signature and section markers, plus one MIDI file per instrument and step-by-step instructions. In FL Studio: File → Import → MIDI file.':
    'Một file MIDI chứa mọi nhạc cụ, mỗi nhạc cụ một track có tên riêng (đúng tiếng General MIDI, trống ở kênh 10), kèm tempo, số chỉ nhịp và dấu đoạn; thêm một file MIDI riêng cho từng nhạc cụ và hướng dẫn từng bước. Trong FL Studio: File → Import → MIDI file.',

  // ---------- guide in the ZIP ----------
  'Climax': 'Cao trào',
  '{title} – package for FL Studio 20.8': '{title} – gói dùng cho FL Studio 20.8',
  'Tempo: {bpm} BPM · Time signature: {ts}': 'Tempo: {bpm} BPM · Số chỉ nhịp: {ts}',
  'The song starts with a pickup: FL bar 2 is the first full bar of the song.':
    'Bài hát bắt đầu bằng ô nhịp lấy đà: nhịp 2 trong FL là ô nhịp đầy đủ đầu tiên của bài.',
  'HOW TO OPEN IN FL STUDIO': 'CÁCH MỞ TRONG FL STUDIO',
  '1. Unzip this file into a folder (right-click → Extract All).': '1. Giải nén file ZIP này vào một thư mục (bấm chuột phải → Extract All).',
  '2. Open FL Studio → File → Import → MIDI file… → choose the file ending in _FL-Studio.mid.':
    '2. Mở FL Studio → File → Import → MIDI file… → chọn file có đuôi _FL-Studio.mid.',
  '3. In the import window: tick "Start new project" and "Create one channel per track", choose channel type "FLEX" (General MIDI sounds), leave "Realign events" UNticked, then press Accept.':
    '3. Trong cửa sổ Import: đánh dấu "Start new project" và "Create one channel per track", chọn Channel type là "FLEX" (tiếng General MIDI), KHÔNG đánh dấu "Realign events", rồi bấm Accept.',
  '4. Each instrument appears in the Channel Rack with its own name and a pattern in the Playlist. Tempo and time signature are already set.':
    '4. Mỗi nhạc cụ hiện trong Channel Rack với tên riêng và một pattern trong Playlist. Tempo và số chỉ nhịp đã được đặt sẵn.',
  '5. To get studio sound, replace each channel\'s instrument (right-click the channel → Replace → FL Keys, FLEX, Kontakt…). The notes stay.':
    '5. Để có tiếng đàn chất lượng phòng thu, thay nhạc cụ của từng channel (bấm chuột phải vào channel → Replace → FL Keys, FLEX, Kontakt…). Các nốt nhạc vẫn giữ nguyên.',
  '6. Mix in the Mixer (volume, reverb), then File → Export → MP3 or WAV.':
    '6. Trộn âm trong Mixer (âm lượng, tiếng vang), rồi File → Export → MP3 hoặc WAV.',
  'The tracks folder has one MIDI file per instrument: drag one onto a channel to load only that part.':
    'Thư mục tracks có một file MIDI cho mỗi nhạc cụ: kéo một file vào một channel để chỉ nạp riêng bè đó.',
  'SONG MAP (sections and FL bars)': 'SƠ ĐỒ BÀI HÁT (các đoạn và số nhịp trong FL)',
  '{label} – FL bar {bar} – {time}': '{label} – nhịp {bar} trong FL – {time}',
  'If the section markers do not appear in the Playlist, add them yourself at these bars: Playlist menu → Time markers → Add one (Alt+T).':
    'Nếu dấu đoạn không hiện trong Playlist, hãy tự thêm tại các nhịp trên: menu Playlist → Time markers → Add one (Alt+T).',
  'INSTRUMENTS (MIDI channel · General MIDI sound)': 'NHẠC CỤ (kênh MIDI · tiếng General MIDI)',
  '{name} – channel 10 (drums)': '{name} – kênh 10 (trống)',
  '{name} – channel {ch} · GM program {pg}': '{name} – kênh {ch} · tiếng GM số {pg}',
};
