# Dùng bản phối trong FL Studio 20.8

Ứng dụng soạn nốt cho từng nhạc cụ. FL Studio cho tiếng đàn thật, trộn âm và xuất MP3/WAV chất lượng phòng thu.
Hai phần mềm trao đổi với nhau qua **file MIDI**. FL Studio không cho phần mềm khác điều khiển nó từ xa, nên ta xuất file từ ứng dụng rồi mở file đó trong FL Studio.

## 1. Xuất gói cho FL Studio (trong ứng dụng)

1. Phối khí xong bài hát (thẻ **Phối khí** hoặc **Ban nhạc thờ phượng**).
2. Mở thẻ **Xuất file** → ô **FL Studio** → bấm **Xuất cho FL Studio (gói MIDI – ZIP)**.
3. Máy tải về file `TenBaiHat_FL-Studio.zip`. Trong đó có:

| File | Dùng để |
|---|---|
| `TenBaiHat_FL-Studio.mid` | Cả bản phối: mỗi nhạc cụ một track có tên, đúng tiếng General MIDI, trống ở kênh 10, kèm tempo, số chỉ nhịp, giọng và dấu đoạn (Dạo đầu, Lời 1, Điệp khúc, Cao trào, Đoạn kết…) |
| `tracks/01_….mid`, `tracks/02_….mid`… | Mỗi nhạc cụ một file riêng, khi chỉ muốn nạp một bè |
| `CACH_MO_TRONG_FL_STUDIO.txt` | Hướng dẫn ngắn + **sơ đồ bài hát**: mỗi đoạn bắt đầu ở nhịp số mấy trong FL, ở phút giây nào |

> Tên track và dấu đoạn trong file MIDI được viết **không dấu** (ví dụ `Dan trong`, `Diep khuc`), vì FL Studio đọc chữ trong MIDI theo bảng mã cũ, chữ có dấu sẽ bị lỗi font. File hướng dẫn `.txt` vẫn giữ đủ dấu tiếng Việt.

## 2. Mở trong FL Studio 20.8

1. Giải nén file ZIP (bấm chuột phải → **Extract All**).
2. Mở FL Studio → **File → Import → MIDI file…** → chọn file `…_FL-Studio.mid`.
   (Cũng có thể kéo file từ Browser thả vào Channel Rack; giữ **Alt** khi thả để cửa sổ Import hiện ra.)
3. Trong cửa sổ **Import MIDI**:
   - Đánh dấu **Start new project** (mở thành dự án mới).
   - Đánh dấu **Create one channel per track** (mỗi nhạc cụ một channel).
   - **Channel type:** chọn **FLEX** – FL dùng bộ tiếng General MIDI nên nghe đúng nhạc cụ ngay.
   - Nên đánh dấu **Set mixer tracks for new channels** để mỗi nhạc cụ có một đường trộn riêng trong Mixer.
   - **Import time signatures:** đánh dấu.
   - **KHÔNG** đánh dấu **Realign events**: nếu đánh dấu, FL sẽ xóa khoảng trống ở đầu bài làm lệch nhịp so với sơ đồ bài hát.
   - Bấm **Accept**.
4. Mỗi nhạc cụ hiện trong **Channel Rack** với tên riêng; nhạc nằm trong **Playlist**. Tempo đã được đặt sẵn.

## 3. Làm cho tiếng đàn hay hơn

- Bấm chuột phải vào tên channel → **Replace** → chọn nhạc cụ tốt hơn (FL Keys cho piano, FLEX, hoặc Kontakt nếu có). Các nốt nhạc vẫn giữ nguyên.
- Trống (kênh 10) dùng sơ đồ trống General MIDI: kick = nốt MIDI 36, snare = 38, hi-hat = 42, crash = 49… Bộ trống nào theo chuẩn GM cũng chơi đúng.
- Trong **Mixer**: chỉnh âm lượng từng nhạc cụ, thêm **Fruity Reeverb 2** cho tiếng vang (nhất là đàn dây, pad, giọng hát).

## 4. Dấu đoạn (Intro, Phiên khúc, Điệp khúc, Cao trào)

File MIDI có dấu đoạn (marker) ở đầu mỗi đoạn. Nếu dấu đoạn không hiện trên thanh thời gian của Playlist, mở file `CACH_MO_TRONG_FL_STUDIO.txt`, xem phần **Sơ đồ bài hát**, rồi tự thêm: đặt con trỏ ở đúng nhịp → menu Playlist → **Time markers → Add one** (Alt+T) → gõ tên đoạn.

Nếu bài hát bắt đầu bằng **ô nhịp lấy đà** (vài nốt trước phách mạnh đầu tiên), ứng dụng chừa trống phần đầu để phách mạnh đầu tiên rơi đúng vạch nhịp số 2 của FL. Nhờ vậy lưới nhịp của FL khớp với bản nhạc.

## 5. Xuất MP3/WAV

**File → Export → MP3 file** (hoặc **WAV file**) → chọn **Full song** → **Start**.

## Khi có sự cố

- **Không có tiếng:** kiểm tra Channel type đã chọn **FLEX** chưa; nếu chọn MIDI Out thì phải có đàn/thiết bị MIDI ngoài.
- **Các nhạc cụ đều nghe như piano:** mở lại file và chọn Channel type **FLEX**, hoặc tự thay nhạc cụ bằng **Replace**.
- **Nhịp bị lệch so với sơ đồ:** mở lại file, bỏ dấu **Realign events**.
- **Tiếng bị giật, ngắt quãng ("dựt dựt"):**
  1. Xuất lại gói từ ứng dụng (bản từ 21/12/2026 trở đi). Bản này sửa lỗi hai nốt cùng cao độ chồng lên nhau làm nốt đang ngân bị tắt ngang, và thêm pedal cho piano.
  2. Trong FL: **Options → Audio settings** → Device chọn **FL Studio ASIO** (không chọn "Primary Sound Driver") → kéo **Buffer length** lên khoảng 20–40 ms (1024–2048 samples).
  3. Nếu máy vẫn yếu: bấm chuột phải vào channel trống, đàn dây… → **Replace** bằng nhạc cụ nhẹ hơn, hoặc tắt (mute) bớt nhạc cụ khi nghe thử.
