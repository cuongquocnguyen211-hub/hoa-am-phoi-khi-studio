# Phối khí cho ban nhạc thờ phượng – từ một file PDF

Hướng dẫn từng bước cho người điều khiển ban nhạc, kể cả người không rành nhạc lý.

## 1. Bỏ bản nhạc vào – phối khí ngay

1. Mở ứng dụng → **+ Dự án mới**.
2. Ở ô màu cam **"Bỏ bản nhạc PDF vào – phối khí ngay cho ban nhạc thờ phượng"**, bấm chọn file PDF (hoặc kéo thả).
   Cũng nhận ảnh chụp (JPG/PNG), MusicXML, MIDI, MP3/WAV.
3. Ứng dụng tự làm 3 bước: lưu file → đọc nốt nhạc và lời ca → phối khí cho ban nhạc.
   Mỗi trang PDF thường mất 30 giây – 2 phút (lâu hơn nếu máy chủ đọc nốt đang ngủ).
4. Xong, ứng dụng mở thẻ **Ban nhạc thờ phượng**.

> Cần cài máy chủ đọc nốt (OMR) một lần trong **Cài đặt → Đọc bản nhạc** (xem `docs/OMR-SETUP.md`).

## 2. Kiểm tra cho chính xác (quan trọng)

Máy đọc nốt từ hình ảnh có thể sai ở vài chỗ, nhất là bản scan mờ. Ứng dụng đánh dấu những ô nhịp đáng ngờ (thẻ **Phân tích**). Để bản nhạc đúng 100%:

- **Nốt nhạc:** thẻ **Tổng phổ & bè** → chọn **"Bản gốc (đọc từ file) – để sửa nốt đọc sai"** → so với bản in → **Sửa nốt** → bấm **Phối lại**.
- **Đối chiếu với bản gốc:** thẻ **Tổng phổ & bè** → chọn **Bản gốc (đọc từ file)**.
  - Trang PDF gốc hiện bên cạnh bản nhạc đã đọc. Ô nhịp **màu đỏ** là chỗ máy đọc chưa chắc chắn (thừa/thiếu phách, nốt quá xa âm vực).
  - Với từng ô đỏ: so với bản gốc, bấm **Sửa nốt** nếu sai, rồi bấm **Đã đối chiếu, đúng rồi**.
  - **Tải bản nhạc này (PDF)** in lại đúng bản gốc, không phối thêm.
- **Lời ca:** thẻ **Lời ca**.
  - Nếu PDF được xuất từ phần mềm ký âm (MuseScore, Finale, Sibelius, Encore…), bấm **"Lấy lời ca chính xác từ chữ bên trong PDF"**: lời ca đọc từ hình được thay bằng chữ gốc trong PDF, đúng dấu tiếng Việt.
  - Nếu PDF là ảnh quét, gõ hoặc dán lời ca vào các ô:
    - Tiếng Việt: mỗi chữ = một nốt.
    - Tiếng Anh: nối các âm tiết của một từ bằng dấu `-`, ví dụ `A-ma-zing grace`.
    - `_` = kéo dài âm tiết trước thêm một nốt (luyến); `*` = nốt không có lời.
  - Chọn **Lời 1, 2, 3…** và **Tiếng Việt / Tiếng Anh** cho từng dòng. Các dòng cùng một lời (Việt + Anh) được in cùng nhau dưới các nốt; lời 2 dùng cho lần hát thứ 2…
  - Bảng **"Lời dưới từng nốt, theo từng ô nhịp"** cho thấy chữ nào nằm trên nốt nào để so với bản in.
  - `~` đặt hai chữ vào cùng một nốt (`nơi~đây`). Có thể gõ số lời (`1.`) và `ĐK:`; chúng không chiếm nốt nào.
  - Ô **"Giai điệu kèm lời ca, như khi in"** cho thấy ngay từng chữ nằm dưới nốt nào.
  - Bấm **Lưu lời ca** → **Phối lại**.
  - Sau khi phối, ô **"Kiểm tra lời ca trong bản phối"** so từng âm tiết với bài gốc (chính tả, thứ tự, đúng nốt) và ghi số ô nhịp nếu có chỗ sai.
- **Dấu nhắc lại, khung lần 1/lần 2, D.C., D.S.** được viết ra theo đúng thứ tự chơi. Trong đoạn nhắc lại, lần 1 dùng dòng lời 1, lần 2 dùng dòng lời 2.

## 3. Tải bản nhạc cho ban nhạc

Thẻ **Ban nhạc thờ phượng → Tải bản nhạc (PDF)**:

- **Một file PDF:** hướng dẫn cho người điều khiển + lời ca & hợp âm + tổng phổ + tất cả các bè.
- **Mỗi nhạc cụ một file PDF riêng (ZIP):** gửi cho từng người trong ban nhạc.
- **Từng file riêng:** tải riêng một bè.
- Ô **"In giai điệu kèm lời ca phía trên mỗi bè nhạc cụ"** (bật sẵn): mỗi bè có thêm dòng giai điệu + lời Việt/Anh ở trên để người chơi biết đang hát tới đâu.

## 4. Cách phối "Ban nhạc thờ phượng – đơn giản"

- Nhạc cụ: hát chính, keyboard/piano, guitar thùng, guitar điện, bass, trống, pad.
- Giữ đúng hợp âm gốc, không phối lại hòa âm, để hội chúng hát theo dễ dàng.
- Mẫu tiết tấu dễ chơi cho nhạc công tình nguyện.
- Mỗi bè có chữ chỉ cảm xúc ở cùng chỗ: **LẮNG ĐỌNG – NHẸ NHÀNG – XÂY DỰNG – MẠNH MẼ – CAO TRÀO – KẾT**, kèm việc cần làm bằng lời dễ hiểu (ví dụ "quạt mỗi phách", "ngân dài nốt gốc hợp âm", "nhịp đầy đủ, crash ở phách 1").
- Số lần hát: mỗi lời ca một lần; bài chỉ có một lời thì hát 2 lần (lần 1 lắng đọng, lần 2 mạnh mẽ); bài dài (trên 32 ô nhịp) hát 1 lần.

## 5. Trang hướng dẫn cho người điều khiển

Mỗi đoạn (A, B, C…) ghi: ô nhịp, thời gian, mức ●○○○○ → ●●●●●, chữ cảm xúc, **người điều khiển làm gì** (giơ tay, úp tay, ra hiệu trống dồn…), từng nhạc cụ chơi gì, ai nghỉ, và hợp âm của đoạn.
