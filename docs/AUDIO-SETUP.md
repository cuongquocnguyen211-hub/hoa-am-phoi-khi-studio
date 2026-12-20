# Cài đặt máy chủ ký âm từ bản thu (MP3) trên Google Cloud – làm một lần

Ứng dụng dùng hai chương trình miễn phí, mã nguồn mở:

- **Demucs** tách bản thu thành 4 phần: giọng hát, bass, trống, các nhạc cụ khác.
- **Basic Pitch** (của Spotify) chuyển âm thanh thành nốt nhạc.

Từ đó ứng dụng ghi lại **giai điệu** (từ giọng hát), **bè trầm** (từ đàn bass), **hợp âm**, **giọng**, **nhịp độ** và **số chỉ nhịp**,
rồi đánh dấu những ô nhịp chưa chắc chắn để Mục sư nghe lại. Ứng dụng không tự “bịa” nốt: chỗ nào nghe không rõ thì báo ra.
Lời ca chưa được ghi lại.

Máy chủ này chạy trong **cùng dự án Google Cloud** với máy chủ đọc bản nhạc (OMR) đã cài trước đây.
Cloud Run chỉ tính giờ khi đang ký âm (mỗi bài 4 phút mất khoảng 3–6 phút xử lý); dùng vài chục bài mỗi tháng vẫn nằm trong hạn mức miễn phí.
File nhạc chỉ được xử lý rồi xóa ngay, không lưu lại.

## Bước 1 – Mở Cloud Shell
Mở liên kết này (đăng nhập bằng Gmail đã dùng cho máy chủ OMR):
https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=https://github.com/cuongquocnguyen211-hub/hoa-am-phoi-khi-studio&cloudshell_git_branch=main&cloudshell_workspace=.

Nếu được hỏi **Trust repo / Tin cậy**, bấm **Confirm**. Nếu được hỏi **Authorize**, bấm **Authorize**.

## Bước 2 – Chạy lệnh cài đặt
Ở khung đen phía dưới, dán lệnh sau rồi bấm Enter:

```
git pull; gcloud config set project project-1e82871e-a703-4621-983; bash server/audio/deploy-cloud-run.sh
```

Chờ khoảng 10–15 phút. Khi thấy chữ **XONG**, bên dưới là địa chỉ máy chủ, dạng `https://hoa-am-phoi-khi-audio-xxxx.run.app`. Bôi đen để sao chép.

## Bước 3 – Nối ứng dụng với máy chủ
1. Trong ứng dụng: **Cài đặt → Ký âm từ bản thu (MP3)**.
2. Dán địa chỉ → **Lưu và kiểm tra**. Thấy “Đã kết nối: Basic Pitch … + Demucs htdemucs” là xong.
3. Làm một lần trên máy tính và một lần trên iPhone.

## Cách dùng
1. Trong một dự án, tải file MP3 (hoặc WAV, M4A) lên, hoặc bấm **● Ghi âm**.
2. Bấm **Ký âm thành nốt nhạc** bên cạnh file. Lần đầu sau thời gian dài không dùng, máy chủ cần thêm khoảng 1 phút để khởi động.
3. Xong, ứng dụng tự mở mục **Phân tích**. Bản ký âm được lưu thành file “(ký âm từ bản thu).musicxml” và dùng làm nguồn cho
   Phân tích, Cảm xúc, Phối khí giống hệt file nhạc thường.
4. Đọc các dòng cảnh báo ở đầu: những ô nhịp được liệt kê là chỗ cần nghe lại và sửa nếu cần (trong mục Tổng phổ → Sửa nốt).
