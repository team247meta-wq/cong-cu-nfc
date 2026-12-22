# CCCD & NFC Hub (`cong-cu-nfc`)

Ứng dụng web đọc thông tin CCCD đa chế độ, trung tâm xử lý & thu thập từ xa qua liên kết bảo mật, công cụ đọc/ghi thẻ NFC (Web NFC), bộ cấu hình xử lý dữ liệu và bảng quản lý/xuất hồ sơ (Excel CSV, JSON).

## Các chế độ & tính năng chính

### 1. Xử lý & Thu thập Từ xa (Remote Processing)
- Tạo liên kết bảo mật có thời hạn, giới hạn lượt gửi và mã QR chia sẻ nhanh qua Zalo/Messenger.
- Chọn **chế độ riêng cho từng liên kết**:
  - **Đa chế độ (CCCD + NFC)**
  - **CCCD nhanh (Ảnh / Camera QR)**
  - **Gộp 2 mặt CCCD (QR mặt trước + MRZ mặt sau)**
  - **Chạm thẻ NFC từ xa (Chrome Android)**
- Tùy chọn **bắt buộc người gửi nhập ghi chú / số điện thoại**.
- Máy chủ tự động áp dụng **Cấu hình xử lý** của bạn (chuẩn hóa họ tên, địa chỉ, gắn tiền tố ghi chú, chống trùng lặp) ngay khi dữ liệu từ xa gửi về.
- Có sẵn **mẫu gọi API đẩy dữ liệu theo phiên** để kết nối App Android hoặc đầu đọc USB tại quầy.

### 2. Quét CCCD (7 chế độ)
- **Tải ảnh CCCD:** Tự động quét QR đa vùng theo mức cấu hình (Nhanh / Cân bằng / Chuyên sâu).
- **Gộp 2 mặt (QR + MRZ):** Kết hợp thông tin mặt trước (địa chỉ, ngày cấp) với mặt sau (ngày hết hạn) và kiểm tra chéo trùng khớp.
- **Quét hàng loạt (Batch):** Chọn nhiều ảnh CCCD cùng lúc, giải mã hàng loạt và lưu 1 chạm.
- **Quét Camera trực tiếp**, **Giải mã MRZ mặt sau (ICAO TD1)**, **Dán chuỗi QR**, và **Nhập & Xác thực cấu trúc 12 số CCCD** (giải mã tỉnh thành, thế kỷ/giới tính, năm sinh).

### 3. Công cụ NFC (4 chế độ)
- **Đọc đơn lẻ** & **Đọc liên tục nhiều thẻ (Continuous Queue, tự lọc trùng UID)** trên Chrome Android.
- **Ghi / Cấu hình thẻ NFC:** Hỗ trợ Text, URL, JSON cấu hình, Wi-Fi và Danh bạ vCard.
- **Phân tích Hex / Raw NDEF** và chế độ mô phỏng đọc thẻ mẫu trên thiết bị không hỗ trợ Web NFC.

### 4. Cấu hình xử lý & Xuất dữ liệu
- Tùy chỉnh mức độ quét QR, tự động lưu sau khi quét, âm báo & rung, chuẩn hóa tên/địa chỉ, kiểm tra chéo 12 số CCCD, chính sách chống trùng lặp, mặc định cho phiên từ xa và định dạng xuất Excel CSV / JSON (bao gồm tùy chọn ẩn 4 số giữa CCCD khi chia sẻ báo cáo).

## Chạy cục bộ

```bash
bun install
bun run build
npm start
```

Ứng dụng chạy mặc định tại `http://localhost:8080`.
