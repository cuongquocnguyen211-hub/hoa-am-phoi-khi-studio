// Vietnamese for the Modern Worship style (form, parts, cues, band guide) and
// the production & mix sheet. Music terms follow conservatory usage (điệp
// khúc, tiền điệp khúc, gian tấu, đoạn nối, âm át, chủ âm, nốt đen, móc đơn
// chấm dôi…); studio terms keep the English word in parentheses where
// Vietnamese sound engineers use it (reverb, delay, EQ, compressor, pan).

export const VI_WORSHIP: Record<string, string> = {
  // ---------- style ----------
  'Modern Worship': 'Thờ phượng hiện đại (Modern Worship)',
  'International contemporary worship sound: atmospheric pads and ambient guitars, gospel-colored keys and choir, an anthem chorus the whole church can sing, a bridge that builds, spontaneous worship over a loop and a quiet pad ending.':
    'Âm thanh thờ phượng đương đại quốc tế: nền pad và guitar điện tạo không gian, phím đàn và ca đoàn mang màu Gospel, điệp khúc dạng thánh ca hùng tráng (anthem) cả Hội Thánh cùng hát, đoạn nối dồn dần lên cao trào, thờ phượng tự do trên vòng hợp âm và kết thúc lắng đọng bằng tiếng pad.',
  'Add9, sus and maj7 colors, m7 on the minor chords, Vsus4–V at cadences, a gospel lift (I7) into IV and a tonic pedal under the first bridge build; every change is checked against the sung melody.':
    'Màu hợp âm add9, sus và maj7; hợp âm thứ thêm bảy (m7); Vsus4–V ở các chỗ kết; "nâng Gospel" bằng I7 (át của IV) trước hợp âm IV; âm chủ ngân (pedal chủ âm) dưới các lần dồn đầu của đoạn nối; mọi thay đổi đều được kiểm tra với giai điệu hát.',
  'Layered dynamics: pad and ambient keys alone, the band joins in the chorus, groove in verse 2, a breakdown so the church sings, the bridge builds step by step to the anthem final chorus, then spontaneous worship and a pad ending.':
    'Cường độ phân tầng: mở đầu chỉ có pad và phím đàn tạo không gian, ban nhạc vào ở điệp khúc, lời 2 có nhịp điệu rõ, một đoạn lắng xuống để Hội Thánh cất tiếng hát, đoạn nối dồn từng bước lên điệp khúc cuối hùng tráng, rồi thờ phượng tự do và kết bằng tiếng pad.',
  'Bridge build + final chorus': 'Đoạn nối dồn lên + điệp khúc cuối',
  'Spontaneous worship section': 'Đoạn thờ phượng tự do (ngẫu hứng)',

  // ---------- instruments ----------
  'Electric Piano': 'Piano điện (Electric Piano)',
  'Warm Rhodes-type electric piano: soft syncopated comping and rich 7th/9th colors, the gospel and soul warmth of modern worship.':
    'Piano điện kiểu Rhodes ấm áp: đệm hợp âm nhẹ có đảo phách và màu hợp âm bảy/chín phong phú, mang hơi ấm Gospel và soul của thờ phượng hiện đại.',
  'Light touch, sustain pedal half-down; slight tremolo or chorus; voice 7ths and 9ths in the middle register, never above the vocal.':
    'Chạm phím nhẹ, nhấn nửa pedal ngân; thêm chút tremolo hoặc chorus; xếp âm bảy và âm chín ở âm khu giữa, không bao giờ cao hơn giọng hát.',
  'Synth Bass': 'Bass điện tử (Synth Bass)',
  'Deep sub-bass foundation for atmospheric verses, builds and spontaneous sections.': 'Nền âm trầm sâu (sub-bass) cho các lời hát tạo không gian, các đoạn dồn và đoạn thờ phượng tự do.',
  'Mono, long release; whole-note subs in quiet sections, tight 8th-note pulse in builds; leave space for the kick drum.':
    'Âm thanh mono, nhả tiếng dài; nốt tròn ở các đoạn nhẹ, nhịp móc đơn đều và gọn ở các đoạn dồn; chừa chỗ cho trống bass (kick).',
  'Lead Guitar': 'Guitar solo (Lead Guitar)',
  'Singing melodic hook in the intro and interlude, soaring high lines over the final chorus.': 'Câu nhạc chủ đề (hook) như tiếng hát ở dạo đầu và gian tấu, những nét giai điệu cao vút trên điệp khúc cuối.',
  'Light overdrive, quarter-note delay and long reverb; bend and slide into long notes; stay above the vocal range or play only between sung phrases.':
    'Tiếng overdrive nhẹ, delay nốt đen và reverb dài; bend và luyến vào các nốt dài; chơi cao hơn âm vực giọng hát hoặc chỉ chơi giữa các câu hát.',
  'Rhythm Guitar': 'Guitar điện đệm (Rhythm Guitar)',
  'Driving electric rhythm (8th-note root–fifth dyads) that adds weight and energy to choruses and the bridge build.':
    'Tiết tấu guitar điện thúc đẩy (quãng nền–năm theo móc đơn) tăng sức nặng và năng lượng cho điệp khúc và đoạn nối dồn lên.',
  'Crunch tone; palm-mute 8ths when marked, open and ringing at the climax; lock with the kick drum and the bass.':
    'Tiếng crunch; chặn tiếng bằng lòng bàn tay (palm-mute) các móc đơn khi có ghi, để vang tự do ở cao trào; khớp với trống bass (kick) và đàn bass.',
  'Electronic Drums': 'Trống điện tử (Electronic Drums)',
  'Electronic loop (16th-note hi-hats, sub kick, claps) that gives pulse to quiet sections and modern drive to builds.':
    'Vòng nhịp điện tử (hi-hat móc kép, kick trầm, tiếng vỗ tay) tạo nhịp đập cho các đoạn nhẹ và sức đẩy hiện đại cho các đoạn dồn.',
  'Play from a pad or sample player locked to the click; keep it quieter than the acoustic kit when both play.':
    'Phát từ pad trống hoặc máy phát mẫu khớp với click; nhỏ hơn bộ trống thật khi cả hai cùng chơi.',
  'Atmospheric Swells': 'Âm thanh không gian (Atmospheric Swells)',
  'Shimmer textures and rising swells that open space in the intro, lift into big sections and hold the room in spontaneous worship.':
    'Lớp âm lấp lánh (shimmer) và những lần dâng âm (swell) mở rộng không gian ở dạo đầu, nâng vào các đoạn lớn và giữ bầu không khí trong lúc thờ phượng tự do.',
  'Very slow attack, long release, shimmer reverb; ride the volume (swell) into each lift; no rhythmic movement.':
    'Tiếng vào rất chậm, nhả dài, reverb shimmer; tăng dần âm lượng (swell) vào mỗi lần nâng; không có chuyển động tiết tấu.',

  // ---------- form ----------
  'Pre-Chorus {n} · {l}': 'Tiền điệp khúc {n} · {l}', 'Chorus {n} · {l}': 'Điệp khúc {n} · {l}', 'Final Chorus · {l}': 'Điệp khúc cuối · {l}',
  'Bridge · build {n}': 'Đoạn nối · dồn lần {n}', 'Spontaneous {n}': 'Thờ phượng tự do {n}', 'Interlude': 'Gian tấu',
  'Bridge: the line of phrase {l} is repeated {n} times and builds ({lv}); the first builds sit on a tonic pedal.':
    'Đoạn nối: câu {l} được hát lại {n} lần và dồn dần lên ({lv}); các lần dồn đầu đứng trên âm chủ ngân (pedal chủ âm) ở bè trầm.',
  'Bridge: the line of phrase {l} is repeated {n} times and builds ({lv}); the first build sits on a tonic pedal.':
    'Đoạn nối: câu {l} được hát lại {n} lần và dồn dần lên ({lv}); lần dồn đầu đứng trên âm chủ ngân (pedal chủ âm) ở bè trầm.',
  'Bridge and final chorus: {n} melody-safe color change(s) (checked against every melody note).':
    'Đoạn nối và điệp khúc cuối: {n} thay đổi màu hợp âm an toàn cho giai điệu (đã kiểm tra với từng nốt giai điệu).',
  'Spontaneous section: a four-chord loop (I–V/7–vi7–IV) with a descending bass for free worship; the leader decides how many times it repeats.':
    'Đoạn thờ phượng tự do: vòng bốn hợp âm (I–V/7–vi7–IV) với bè trầm đi xuống; người hướng dẫn quyết định lặp lại bao nhiêu lần.',
  'Spontaneous section: a four-chord loop (i–VI–III–VII) for free worship; the leader decides how many times it repeats.':
    'Đoạn thờ phượng tự do: vòng bốn hợp âm (i–VI–III–VII); người hướng dẫn quyết định lặp lại bao nhiêu lần.',
  'Section names (verse, pre-chorus, chorus) follow the phrase structure: the first half of the song is treated as the verse, the second half as the chorus. Check them against your song.':
    'Tên các đoạn (lời, tiền điệp khúc, điệp khúc) được đặt theo cấu trúc câu nhạc: nửa đầu bài được xem là phần lời, nửa sau là điệp khúc. Xin đối chiếu lại với bài hát của bạn.',
  'FREE WORSHIP': 'THỜ PHƯỢNG TỰ DO',

  // ---------- roles ----------
  'spontaneous ad lib': 'hát tự do (ad lib.)', 'vocal layer (oohs)': 'lớp giọng ngân "ooh"', 'ambient piano motif': 'nét piano tạo không gian',
  'anthem piano': 'piano hợp âm lớn (anthem)', 'electric piano comping': 'piano điện đệm hợp âm', 'worship pad (in key)': 'pad thờ phượng (giữ chủ âm)',
  'atmospheric shimmer': 'lớp âm lấp lánh', 'swell / riser': 'dâng âm (swell)', 'ambient guitar (swells)': 'guitar không gian (swell)',
  'ambient guitar (delay motif)': 'guitar không gian (nét lặp có delay)', 'instrumental hook': 'câu chủ đề nhạc cụ (hook)', 'lead guitar line': 'nét guitar solo',
  'driving bass (8ths)': 'bass thúc đẩy (móc đơn)', 'pedal bass build': 'bass ngân chủ âm dồn lên', 'sub bass': 'bass trầm sâu (sub)',
  'driving rhythm guitar': 'guitar điện đệm thúc đẩy', 'electronic loop': 'vòng nhịp điện tử', 'cinematic string drive': 'bộ dây thúc đẩy kiểu điện ảnh',
  'heartbeat toms (mallets)': 'tom nhịp tim (dùi nỉ)', 'light groove (cross-stick)': 'nhịp nhẹ (gõ vành trống)', 'full groove': 'nhịp đầy đủ',
  'build groove': 'nhịp dồn lên', 'anthem groove (four on the floor)': 'nhịp anthem (kick mọi phách)', 'spontaneous groove': 'nhịp thờ phượng tự do',

  // ---------- texts on the parts ----------
  'ad lib. – sing freely over the loop': 'ad lib. – hát tự do trên vòng hợp âm', 'swell into the next section': 'dâng âm vào đoạn sau',
  'dotted-8th delay {ms} ms, feedback 30%': 'delay móc đơn chấm dôi {ms} ms, feedback 30%', 'quarter-note delay {ms} ms, long reverb': 'delay nốt đen {ms} ms, reverb dài',
  'mallets: floor-tom heartbeat': 'dùi nỉ: tom sàn như nhịp tim', 'cross-stick, light hi-hat': 'gõ vành trống, hi-hat nhẹ',
  'build: kick on every beat, toms': 'dồn lên: kick mọi phách, tom', 'build: snare on every beat': 'dồn lên: snare mọi phách',
  'anthem: kick on every beat, open hi-hat': 'anthem: kick mọi phách, hi-hat mở', 'snare roll build': 'vê snare dồn lên', 'half-time feel': 'cảm giác nửa nhịp (half-time)',
  'palm-muted 8ths': 'móc đơn chặn tiếng (palm-mute)', 'open 8ths, let ring': 'móc đơn để vang tự do',

  // ---------- recommendations ----------
  'Harmony from the chorus onward makes the congregation feel carried.': 'Bè hòa âm từ điệp khúc trở đi giúp hội chúng cảm thấy được nâng đỡ.',
  'Gospel warmth: 7th and 9th colors and soft syncopated comping.': 'Hơi ấm Gospel: màu hợp âm bảy, chín và lối đệm đảo phách nhẹ nhàng.',
  'Pad in the song key: the atmospheric floor of modern worship, held through the chord changes.': 'Pad giữ theo giọng của bài: nền không gian của thờ phượng hiện đại, ngân xuyên qua các lần đổi hợp âm.',
  'Shimmer and swells open the space in the intro and lift the band into the big sections.': 'Lớp âm lấp lánh và dâng âm mở rộng không gian ở dạo đầu và nâng ban nhạc vào các đoạn lớn.',
  'Ambient guitar: volume swells and a dotted-8th delay give width and movement without covering the vocal.': 'Guitar không gian: tăng dần âm lượng và delay móc đơn chấm dôi tạo độ rộng và chuyển động mà không lấn giọng hát.',
  'Plays the melodic hook in the intro and interlude and a soaring line over the final chorus.': 'Chơi câu chủ đề ở dạo đầu và gian tấu, và một nét giai điệu cao vút trên điệp khúc cuối.',
  'A sub bass carries the quiet verses and the first bridge build without busy playing.': 'Bass trầm sâu nâng đỡ các lời hát nhẹ và lần dồn đầu của đoạn nối mà không chơi dày.',
  'Driving 8ths give the anthem chorus and the bridge build their weight.': 'Các móc đơn thúc đẩy tạo sức nặng cho điệp khúc anthem và đoạn nối dồn lên.',

  // ---------- band guide (plain words) ----------
  'hold the pad in the song key, softly filling the room': 'giữ pad theo giọng của bài, nhẹ nhàng lấp đầy không gian',
  'soft repeating notes high on the piano': 'các nốt lặp nhẹ ở âm khu cao của piano', 'big chords with both hands': 'hợp âm lớn bằng cả hai tay',
  'soft electric piano chords': 'hợp âm piano điện nhẹ nhàng', 'electric piano chords with a little push': 'hợp âm piano điện có chút đảo phách',
  'long notes with volume swells and delay': 'nốt dài, tăng dần âm lượng, có delay', 'repeating high notes with the dotted-8th delay': 'các nốt cao lặp lại với delay móc đơn chấm dôi',
  'play the melody hook': 'chơi câu chủ đề', 'high singing line above the singers': 'nét giai điệu cao, hát trên các ca sĩ',
  'open 8th notes, strong': 'móc đơn để vang, mạnh', 'muted 8th notes': 'móc đơn chặn tiếng', 'long deep notes': 'nốt dài, trầm sâu',
  'stay on the home note, getting stronger': 'giữ ở nốt chủ, mạnh dần lên', 'steady 8th notes, strong': 'móc đơn đều, mạnh',
  'soft floor-tom heartbeat with mallets': 'gõ tom sàn nhẹ như nhịp tim bằng dùi nỉ', 'cross-stick and light hi-hat': 'gõ vành trống và hi-hat nhẹ',
  'full beat, a fill into the next section': 'nhịp đầy đủ, một câu fill dẫn vào đoạn sau', 'kick on every beat, strong': 'kick trên mọi phách, mạnh',
  'kick on every beat, growing louder each time': 'kick trên mọi phách, mỗi lần một mạnh hơn', 'soft ride, follow the leader': 'ride nhẹ, theo người hướng dẫn',
  'start the loop, keep it under the band': 'bật vòng nhịp, để nhỏ hơn ban nhạc', 'hold a high shimmer pad': 'giữ lớp pad lấp lánh ở âm khu cao',
  'swell up into the next section': 'dâng âm lên vào đoạn sau', 'sing freely (ad lib.) over the loop': 'hát tự do (ad lib.) trên vòng hợp âm',
  'sing soft "ooh" chords': 'hát hợp âm "ooh" nhẹ nhàng', 'short repeated notes, strong': 'nốt ngắn lặp lại, mạnh',
  'Spontaneous worship: the leader sings freely; the band loops the four chords and follows the leader (repeat as long as the leader wants).':
    'Thờ phượng tự do: người hướng dẫn hát tự do; ban nhạc lặp vòng bốn hợp âm và theo người hướng dẫn (lặp lại bao lâu tùy người hướng dẫn).',
  'Bridge: repeat the line and build a little more each time; watch the leader for extra repeats.':
    'Đoạn nối: hát lại câu này, mỗi lần dồn mạnh hơn một chút; nhìn người hướng dẫn để biết có lặp thêm hay không.',

  // ---------- performance instructions ----------
  'The lead vocal is always the clearest sound: pads and keys stay below it or far above it, fills only where the singer rests.':
    'Giọng hát chính luôn là âm thanh rõ nhất: pad và phím đàn ở thấp hơn hoặc cao hẳn trên giọng hát; chỉ chơi câu fill khi ca sĩ nghỉ.',
  'Intro and verse 1 are intentionally sparse (pad, one keyboard, ambient guitar): the room and the words come first.':
    'Dạo đầu và lời 1 được cố ý phối thưa (pad, một đàn phím, guitar không gian): không gian và lời ca được đặt lên trước.',
  'The breakdown verse before the bridge lets the congregation\'s voices be heard.': 'Lời hát lắng xuống trước đoạn nối để tiếng hát của hội chúng được vang lên.',
  'Bridge: the same line is sung again and again; each repetition adds a layer (pedal bass → kick on every beat → snare → full band). The leader may add repeats.':
    'Đoạn nối: cùng một câu được hát lặp lại; mỗi lần thêm một lớp (bass ngân chủ âm → kick mọi phách → snare → cả ban nhạc). Người hướng dẫn có thể lặp thêm.',
  'Spontaneous section: the band loops the four chords softly; the leader sings or prays freely and signals the ending.':
    'Đoạn thờ phượng tự do: ban nhạc lặp nhẹ vòng bốn hợp âm; người hướng dẫn hát hoặc cầu nguyện tự do và ra hiệu kết thúc.',

  // ---------- production & mix sheet ----------
  'Production & mix sheet': 'Bảng sản xuất & trộn âm (mix)', 'MIX SHEET (starting points, adjust by ear)': 'BẢNG TRỘN ÂM (thông số khởi điểm, chỉnh lại bằng tai)', 'MIX SHEET': 'BẢNG TRỘN ÂM',
  'pan': 'vị trí stereo (pan)', 'Level': 'Mức âm lượng', 'Dynamics': 'Xử lý động (nén)', 'Space': 'Không gian (reverb/delay)', 'Mix bus': 'Kênh tổng (mix bus)',
  'Mastering': 'Hoàn thiện (mastering)', 'Live sound in church': 'Âm thanh trực tiếp trong nhà thờ',
  'These are professional starting points; adjust them by ear in your room and your recording software.': 'Đây là các thông số khởi điểm chuyên nghiệp; hãy chỉnh lại bằng tai theo phòng của bạn và phần mềm thu âm.',
  'Tempo {bpm} BPM: quarter note {q} ms · dotted 8th {d8} ms · 8th note {e} ms · reverb pre-delay {pd} ms':
    'Tempo {bpm} BPM: nốt đen {q} ms · móc đơn chấm dôi {d8} ms · móc đơn {e} ms · pre-delay của reverb {pd} ms',
  // pan
  'center': 'giữa', 'double-tracked: L 40 / R 40': 'thu hai lớp: trái 40 / phải 40', 'L 50': 'trái 50', 'L 20': 'trái 20', 'R 20': 'phải 20', 'R 50': 'phải 50', 'L 40': 'trái 40', 'R 40': 'phải 40', 'R 25': 'phải 25', 'L 30': 'trái 30', 'R 30': 'phải 30',
  'stereo L 60 / R 60': 'stereo trái 60 / phải 60', 'stereo tremolo / auto-pan L 40 / R 40': 'tremolo stereo / auto-pan trái 40 / phải 40', 'stereo (rotary speaker) L 30 / R 30': 'stereo (loa xoay) trái 30 / phải 30',
  'wide stereo (100%)': 'stereo rộng (100%)', 'L 35 (or double-tracked L 70 / R 70)': 'trái 35 (hoặc thu hai lớp trái 70 / phải 70)', 'R 40, delay repeats in stereo (ping-pong)': 'phải 40, tiếng dội lặp qua lại hai bên (ping-pong)',
  'double-tracked hard L 90 / R 90': 'thu hai lớp, đặt hẳn trái 90 / phải 90', 'center (mono below 120 Hz)': 'giữa (mono dưới 120 Hz)', 'center (mono)': 'giữa (mono)',
  'kick and snare center, hi-hat R 20, toms L 30 → R 30, overheads wide': 'kick và snare ở giữa, hi-hat phải 20, các tom từ trái 30 → phải 30, micro overhead mở rộng',
  'center, hi-hats slightly wide': 'giữa, hi-hat hơi mở rộng', 'shaker R 50, tambourine L 40': 'shaker phải 50, tambourine trái 40',
  // level
  'loudest element of the mix': 'âm thanh nổi bật nhất của bản mix', '6–8 dB under the lead vocal': 'nhỏ hơn giọng chính 6–8 dB', 'choir together 4–6 dB under the lead vocal': 'cả ca đoàn nhỏ hơn giọng chính 4–6 dB',
  'full in quiet sections, tucked under the guitars at the climax': 'đầy đặn ở các đoạn nhẹ, lùi xuống dưới guitar ở cao trào', 'under the piano, warm': 'dưới piano, ấm áp', 'under the vocal and piano': 'dưới giọng hát và piano',
  'felt more than heard': 'cảm nhận hơn là nghe rõ', 'ride the volume into each lift': 'tăng dần âm lượng vào mỗi lần nâng', 'rhythmic glue, under the piano in verses': 'chất keo tiết tấu, dưới piano ở các lời hát',
  'atmosphere, never over the vocal': 'tạo không gian, không bao giờ lấn giọng hát', 'up for the hook and the final chorus line, down under singing': 'to lên ở câu chủ đề và nét điệp khúc cuối, nhỏ xuống khi có tiếng hát',
  'weight under the band, below the vocal': 'tạo sức nặng cho ban nhạc, dưới giọng hát', 'steady foundation locked with the kick': 'nền vững chắc, khớp với kick', 'sub foundation, felt in the room': 'nền trầm sâu, cảm nhận trong không gian',
  'kick and snare clear and punchy': 'kick và snare rõ, chắc và có lực', 'under the acoustic kit when both play': 'nhỏ hơn bộ trống thật khi cả hai cùng chơi', 'subtle lift': 'nâng nhẹ nhàng',
  'swell in at the lifts, carry the climax': 'dâng vào ở các lần nâng, gánh cao trào', 'section balance: violins slightly on top': 'cân bằng bộ dây: violin hơi nổi lên trên', 'inner voice': 'bè giữa', 'warm low support': 'nâng đỡ âm trầm ấm áp',
  'solo color, below the vocal': 'màu sắc độc tấu, dưới giọng hát', 'strong only at the climax': 'chỉ mạnh ở cao trào', 'balanced under the vocal': 'cân bằng dưới giọng hát',
  // EQ
  'high-pass 80–100 Hz, cut 250–400 Hz if boxy, +2 dB presence at 3–5 kHz, air shelf at 10–12 kHz': 'lọc cắt trầm (high-pass) 80–100 Hz, giảm 250–400 Hz nếu tiếng bí, +2 dB độ rõ ở 3–5 kHz, tăng độ thoáng (shelf) ở 10–12 kHz',
  'high-pass 120–150 Hz, slightly darker than the lead (−2 dB at 3–5 kHz)': 'high-pass 120–150 Hz, tối hơn giọng chính một chút (−2 dB ở 3–5 kHz)',
  'high-pass 120 Hz, cut 200–300 Hz': 'high-pass 120 Hz, giảm 200–300 Hz', 'high-pass 100 Hz, cut 200–300 Hz': 'high-pass 100 Hz, giảm 200–300 Hz', 'high-pass 70 Hz, cut 200–300 Hz': 'high-pass 70 Hz, giảm 200–300 Hz',
  'high-pass 60 Hz (100–120 Hz with the full band), cut 200–300 Hz': 'high-pass 60 Hz (100–120 Hz khi cả ban nhạc chơi), giảm 200–300 Hz', 'high-pass 80 Hz, cut 400 Hz if muddy': 'high-pass 80 Hz, giảm 400 Hz nếu tiếng đục',
  'high-pass 80 Hz, cut 1–2 kHz if harsh': 'high-pass 80 Hz, giảm 1–2 kHz nếu tiếng gắt', 'high-pass 150–250 Hz so the bass and kick stay clear, low-pass 8–10 kHz': 'high-pass 150–250 Hz để bass và kick luôn rõ, lọc cắt cao (low-pass) 8–10 kHz',
  'high-pass 300 Hz': 'lọc cắt trầm 300 Hz', 'high-pass 80–100 Hz, cut 200 Hz, gentle sparkle at 10 kHz': 'high-pass 80–100 Hz, giảm 200 Hz, tăng nhẹ độ lấp lánh ở 10 kHz',
  'high-pass 120 Hz, cut 2–3 kHz if harsh': 'high-pass 120 Hz, giảm 2–3 kHz nếu tiếng gắt', 'high-pass 100 Hz, presence 1.5–3 kHz': 'high-pass 100 Hz, độ rõ ở 1,5–3 kHz',
  'high-pass 100 Hz, cut 300–500 Hz': 'high-pass 100 Hz, giảm 300–500 Hz', 'high-pass 30–40 Hz, definition at 700–900 Hz': 'high-pass 30–40 Hz, độ nét ở 700–900 Hz', 'high-pass 25 Hz, low-pass 2–4 kHz': 'lọc cắt trầm 25 Hz, lọc cắt cao 2–4 kHz',
  'kick: +3 dB at 50–60 Hz, cut 300–400 Hz, click at 3–5 kHz; snare: body at 200 Hz, crack at 5 kHz': 'kick: +3 dB ở 50–60 Hz, giảm 300–400 Hz, tiếng "click" ở 3–5 kHz; snare: thân tiếng ở 200 Hz, độ giòn ở 5 kHz',
  'high-pass 30 Hz; hi-hats high-pass 6 kHz': 'high-pass 30 Hz; hi-hat high-pass 6 kHz', 'high-pass 300–400 Hz': 'lọc cắt trầm 300–400 Hz', 'high-pass 80 Hz, cut 2–4 kHz if harsh': 'high-pass 80 Hz, giảm 2–4 kHz nếu tiếng gắt',
  'high-pass 180 Hz': 'lọc cắt trầm 180 Hz', 'high-pass 120 Hz': 'lọc cắt trầm 120 Hz', 'high-pass 60 Hz, cut 250 Hz if muddy': 'high-pass 60 Hz, giảm 250 Hz nếu tiếng đục', 'high-pass 150 Hz': 'lọc cắt trầm 150 Hz',
  'high-pass 100 Hz, cut 1–2 kHz if harsh': 'high-pass 100 Hz, giảm 1–2 kHz nếu tiếng gắt', 'high-pass below the instrument\'s lowest note': 'high-pass thấp hơn nốt trầm nhất của nhạc cụ',
  // dynamics
  'compressor 3:1, 4–6 dB gain reduction; de-esser at 5–8 kHz': 'nén (compressor) 3:1, giảm 4–6 dB; khử âm xì (de-esser) ở 5–8 kHz', 'compressor 4:1, steady level': 'nén 4:1, giữ mức âm ổn định',
  'gentle compression 2:1': 'nén nhẹ 2:1', 'light compression 2:1': 'nén nhẹ 2:1', 'light compression': 'nén nhẹ', 'none or very light': 'không nén hoặc rất nhẹ', 'optional light side-chain to the kick': 'có thể side-chain nhẹ theo kick', 'none': 'không',
  'compressor 3:1, fast attack': 'nén 3:1, tác động nhanh (fast attack)', 'light compression before the delay': 'nén nhẹ trước delay', 'light overdrive, compressor 3:1': 'overdrive nhẹ, nén 3:1', 'amp crunch, little compression': 'tiếng crunch của ampli, nén ít',
  'compressor 4:1, steady level; light side-chain to the kick': 'nén 4:1, giữ mức ổn định; side-chain nhẹ theo kick', 'side-chain to the kick': 'side-chain theo kick',
  'drum bus compression 2–4 dB, parallel compression for energy': 'nén kênh tổng trống 2–4 dB, nén song song (parallel) để tăng năng lượng', 'side-chain the pads to the loop kick (optional)': 'side-chain pad theo kick của vòng nhịp (tùy chọn)',
  'automation instead of compression': 'dùng automation thay cho nén', 'automation': 'automation (vẽ âm lượng)',
  // space
  'plate reverb 1.6–2.0 s, pre-delay {pd} ms; quarter-note delay {q} ms, very low': 'reverb plate 1,6–2,0 giây, pre-delay {pd} ms; delay nốt đen {q} ms, rất nhỏ',
  'same plate as the lead, more send': 'cùng reverb plate với giọng chính, gửi nhiều hơn', 'hall reverb 2.2–2.6 s': 'reverb hall 2,2–2,6 giây', 'hall reverb 2.0–2.5 s': 'reverb hall 2,0–2,5 giây', 'hall reverb 2.5–3.0 s': 'reverb hall 2,5–3,0 giây', 'hall reverb 2.0 s': 'reverb hall 2,0 giây',
  'chorus or tremolo; room reverb 1.2 s': 'chorus hoặc tremolo; reverb room 1,2 giây', 'rotary speaker effect, short room': 'hiệu ứng loa xoay, reverb room ngắn', 'long hall reverb 4–6 s': 'reverb hall dài 4–6 giây',
  'shimmer reverb 6–10 s': 'reverb shimmer 6–10 giây', 'short room or plate 1.2 s': 'reverb room ngắn hoặc plate 1,2 giây',
  'dotted-8th delay {d8} ms, feedback 25–35%; long hall or shimmer reverb 4–8 s': 'delay móc đơn chấm dôi {d8} ms, feedback 25–35%; reverb hall dài hoặc shimmer 4–8 giây',
  'quarter-note delay {q} ms, long hall reverb': 'delay nốt đen {q} ms, reverb hall dài', 'short room only (keeps it tight)': 'chỉ reverb room ngắn (giữ tiếng gọn)', 'no reverb': 'không reverb',
  'plate on the snare 1.2 s, short room for the kit': 'reverb plate cho snare 1,2 giây, room ngắn cho cả bộ trống', 'mostly dry, short room': 'gần như khô, reverb room ngắn', 'short room': 'reverb room ngắn', 'shared hall reverb': 'reverb hall dùng chung',
  // bus, master, live
  'Mix bus: glue compressor 2:1, 1–2 dB gain reduction, slow attack (30 ms), auto release.': 'Kênh tổng: nén kết dính (glue) 2:1, giảm 1–2 dB, tác động chậm (30 ms), nhả tự động.',
  'Make room for the vocal: cut 2–4 kHz by 1–2 dB on pads, guitars and keys (or use a dynamic EQ keyed from the vocal).': 'Chừa chỗ cho giọng hát: giảm 1–2 dB ở 2–4 kHz trên pad, guitar và phím đàn (hoặc dùng EQ động điều khiển bởi giọng hát).',
  'Low end: only the kick and the bass live below 100 Hz; high-pass everything else.': 'Âm trầm: chỉ kick và bass ở dưới 100 Hz; mọi thứ khác đều lọc cắt trầm.',
  'Depth: vocal and kick in front (less reverb), pads, ambient guitar and strings behind (more reverb).': 'Chiều sâu: giọng hát và kick ở phía trước (ít reverb), pad, guitar không gian và bộ dây ở phía sau (nhiều reverb).',
  'Online release: about −10 to −12 LUFS integrated with true peak at or below −1 dBTP; streaming services turn songs down to about −14 LUFS, so do not crush the dynamics.':
    'Phát hành trực tuyến: độ lớn tổng khoảng −10 đến −12 LUFS, đỉnh thực (true peak) không vượt −1 dBTP; các nền tảng nghe nhạc trực tuyến hạ bài hát về khoảng −14 LUFS, vì vậy đừng nén dẹt cường độ.',
  'Keep the difference between the quiet verse and the final chorus (at least 6–8 dB): it is the emotional arc of the arrangement.': 'Giữ khoảng chênh giữa lời hát nhẹ và điệp khúc cuối (ít nhất 6–8 dB): đó là đường cong cảm xúc của bản phối.',
  'Master chain: gentle EQ, light multiband if needed, limiter with no more than 2–3 dB of gain reduction.': 'Chuỗi mastering: EQ nhẹ, nén đa dải nhẹ nếu cần, limiter giảm không quá 2–3 dB.',
  'Live in church: the lead vocal stays 3–6 dB above the band at the mixing desk; the congregation must hear the words.': 'Trực tiếp trong nhà thờ: giọng chính luôn lớn hơn ban nhạc 3–6 dB tại bàn trộn; hội chúng phải nghe rõ lời ca.',
  'Keep stage volume low (in-ear monitors or quiet amps); pads and loops come from the keys or a track computer at a fixed level.': 'Giữ âm lượng sân khấu thấp (tai nghe kiểm âm in-ear hoặc ampli nhỏ); pad và vòng nhịp phát từ đàn phím hoặc máy tính chạy track ở mức cố định.',
  'Comfortable level for a main service: about 85–95 dBA at the mixing desk; louder only for short climaxes.': 'Mức âm lượng dễ chịu cho buổi nhóm chính: khoảng 85–95 dBA tại bàn trộn; chỉ lớn hơn trong những cao trào ngắn.',
  'Click and loops at the song tempo; the dotted-8th delay of the ambient guitar is set to {d8} ms.': 'Click và vòng nhịp theo tempo của bài; delay móc đơn chấm dôi của guitar không gian đặt ở {d8} ms.',
};
