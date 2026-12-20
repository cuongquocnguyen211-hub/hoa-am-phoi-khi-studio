# Cài đặt máy chủ đọc bản nhạc (OMR) trên Google Cloud – làm một lần

Ứng dụng dùng **Audiveris** (chương trình đọc bản nhạc miễn phí, mã nguồn mở) để đọc nốt nhạc từ PDF và ảnh.
Audiveris cần máy mạnh hơn điện thoại, nên chạy trên **Google Cloud Run** dưới tài khoản Google của chính Mục sư.
Cloud Run chỉ tính giờ khi đang đọc bản nhạc; dùng ít (vài trăm trang mỗi tháng) thì nằm trong hạn mức miễn phí.
Có thể tốn vài xu mỗi tháng để lưu bản cài đặt máy chủ. File nhạc chỉ được đọc rồi xóa ngay, không lưu lại.

## Bước 1 – Mở Google Cloud và thêm thẻ thanh toán
1. Vào https://console.cloud.google.com bằng tài khoản Gmail, đồng ý điều khoản.
2. Vào https://console.cloud.google.com/billing → **Tạo tài khoản thanh toán** (hoặc bấm nút dùng thử miễn phí nếu có), nhập thẻ.
   Google cần thẻ để xác minh; dùng trong hạn mức miễn phí thì không bị trừ tiền.
3. Nên đặt cảnh báo chi tiêu: Billing → **Budgets & alerts** → tạo ngân sách 1 USD để được báo qua email nếu có phát sinh.

## Bước 2 – Chạy một lệnh trong Cloud Shell
1. Mở liên kết này (Cloud Shell là một cửa sổ dòng lệnh ngay trên trình duyệt, đã đăng nhập sẵn):
   https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=https://github.com/cuongquocnguyen211-hub/hoa-am-phoi-khi-studio&cloudshell_git_branch=main&cloudshell_workspace=.
2. Nếu được hỏi **Trust repo / Tin cậy**, bấm **Confirm**. Nếu được hỏi **Authorize**, bấm **Authorize**.
3. Ở khung đen phía dưới, dán lệnh sau rồi bấm Enter:

   ```
   bash server/omr/deploy-cloud-run.sh
   ```
4. Chờ khoảng 10 phút. Khi thấy chữ **XONG**, bên dưới là địa chỉ máy chủ, dạng `https://hoa-am-phoi-khi-omr-xxxx.run.app`.
   Bôi đen để sao chép.

## Bước 3 – Nối ứng dụng với máy chủ
1. Trong ứng dụng: **Cài đặt → Đọc bản nhạc (PDF và ảnh)**.
2. Dán địa chỉ máy chủ → **Lưu và kiểm tra**. Thấy "Đã kết nối: Audiveris …" là xong.
3. Làm như vậy một lần trên máy tính và một lần trên iPhone.

## Cách dùng
- Mở dự án → mục **Dự án** → bên cạnh file PDF/ảnh bấm **Đọc nốt nhạc**.
- Mỗi trang thường mất 30 giây – 2 phút (lần đầu sau thời gian nghỉ có thể lâu hơn một chút). Xong, ứng dụng tự chuyển sang **Phân tích**.
- Phần **Thông tin chưa chắc chắn** liệt kê các ô nhịp cần so lại với bản in. Ứng dụng không tự "đoán" để sửa nốt.
- Có thể tải file "(OMR).musicxml" về (mục Xuất file) để sửa trong MuseScore rồi tải lên lại.

## Lưu ý
- Bản in rõ ràng đọc tốt; ảnh chụp nên thẳng, đủ sáng, mỗi ảnh một trang. Bản viết tay thường đọc không được.
- Lời ca tiếng Việt được đọc bằng nhận dạng chữ, dấu có thể sai; nốt nhạc là phần quan trọng nhất.
- Muốn cập nhật máy chủ sau này: chạy lại đúng lệnh ở Bước 2.
