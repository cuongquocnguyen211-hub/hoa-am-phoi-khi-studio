# Cài đặt máy chủ đọc bản nhạc (OMR) – làm một lần, khoảng 10 phút

Ứng dụng dùng **Audiveris** (chương trình đọc bản nhạc miễn phí, mã nguồn mở) để đọc nốt nhạc từ PDF và ảnh.
Audiveris cần máy mạnh hơn điện thoại, nên chạy trên một "máy chủ" miễn phí của riêng Mục sư tại **Hugging Face**.
File nhạc chỉ được đọc ở đó rồi xóa ngay, không lưu lại.

## Bước 1 – Tạo tài khoản Hugging Face (miễn phí)
1. Vào https://huggingface.co/join, đăng ký bằng email, xác nhận email.
2. Nhớ **tên người dùng** (username) của mình, ví dụ `mucsucuong`.

## Bước 2 – Tạo "chìa khóa" (token)
1. Vào https://huggingface.co/settings/tokens → **Create new token**.
2. Chọn loại **Write**, đặt tên `github`, bấm **Create token**.
3. Bấm **Copy** để sao chép chìa khóa (dạng `hf_...`). Không gửi chìa khóa này cho ai.

## Bước 3 – Dán chìa khóa vào GitHub
1. Mở https://github.com/cuongquocnguyen211-hub/hoa-am-phoi-khi-studio/settings/secrets/actions
2. Bấm **New repository secret**.
3. Ô *Name*: gõ `HF_TOKEN`. Ô *Secret*: dán chìa khóa. Bấm **Add secret**.

## Bước 4 – Cho GitHub dựng máy chủ
1. Mở https://github.com/cuongquocnguyen211-hub/hoa-am-phoi-khi-studio/actions/workflows/omr-server.yml
2. Bấm **Run workflow** → **Run workflow** (nhánh `main`).
3. Chờ khoảng 5–10 phút đến khi có dấu ✓ xanh. Bấm vào lần chạy đó: phần tóm tắt ghi **địa chỉ máy chủ**, dạng
   `https://<username>-hoa-am-phoi-khi-omr.hf.space`
4. Hugging Face cần thêm vài phút để khởi động máy chủ lần đầu.

## Bước 5 – Nối ứng dụng với máy chủ
1. Trong ứng dụng: **Cài đặt → Đọc bản nhạc (PDF và ảnh)**.
2. Dán địa chỉ máy chủ → **Lưu và kiểm tra**. Thấy "Đã kết nối: Audiveris …" là xong.
3. Làm như vậy một lần trên máy tính và một lần trên iPhone.

## Cách dùng
- Mở dự án → mục **Dự án** → bên cạnh file PDF/ảnh bấm **Đọc nốt nhạc**.
- Mỗi trang thường mất 30 giây – 2 phút. Xong, ứng dụng tự chuyển sang **Phân tích**.
- Phần **Thông tin chưa chắc chắn** liệt kê các ô nhịp cần so lại với bản in. Ứng dụng không tự "đoán" để sửa nốt.
- Có thể tải file "(OMR).musicxml" về (mục Xuất file) để sửa trong MuseScore rồi tải lên lại.

## Lưu ý
- Nếu vài ngày không dùng, máy chủ miễn phí sẽ "ngủ"; lần đầu bấm lại có thể mất 1–2 phút để thức dậy.
- Bản in rõ ràng đọc tốt; ảnh chụp nên thẳng, đủ sáng, mỗi ảnh một trang. Bản viết tay thường đọc không được.
- Lời ca tiếng Việt được đọc bằng nhận dạng chữ, dấu có thể sai; nốt nhạc là phần quan trọng nhất.
