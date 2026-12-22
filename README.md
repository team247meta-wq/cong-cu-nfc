# CCCD & NFC Hub (`cong-cu-nfc`)

Ứng dụng web đọc thông tin CCCD (QR trực tiếp qua camera, tải ảnh chụp mặt trước đa vùng, giải mã dòng MRZ mặt sau), thu thập CCCD từ xa qua liên kết bảo mật có thời hạn, đọc/ghi thẻ NFC (Web NFC) và quản lý/xuất hồ sơ (Excel CSV, JSON).

## Tính năng chính

- **Quét CCCD (QR / Ảnh / MRZ):**
  - Tải ảnh chụp mặt trước CCCD — tự động quét QR đa vùng (ưu tiên góc trên bên phải thẻ CCCD) hoàn toàn trên trình duyệt.
  - Quét QR trực tiếp bằng camera trên điện thoại hoặc máy tính.
  - Giải mã dòng **MRZ 3 dòng (ICAO TD1)** ở mặt sau CCCD kèm kiểm tra chữ số kiểm chứng (check digit).
  - Hỗ trợ dán chuỗi QR thủ công và nút nạp dữ liệu mẫu để kiểm thử nhanh.
- **Gửi link thu thập CCCD từ xa (Remote Session):**
  - Tạo liên kết bảo mật có thời hạn và giới hạn lượt gửi, kèm mã QR chia sẻ nhanh qua Zalo/Messenger.
  - Người ở xa mở link trên mọi thiết bị (iPhone, Android, máy tính) mà không cần cài app hay đăng nhập, quét CCCD và gửi thẳng về bảng quản lý theo thời gian thực.
  - Chủ tài khoản có thể theo dõi trạng thái và khóa liên kết bất cứ lúc nào.
- **Công cụ Đọc & Ghi NFC (Web NFC):**
  - Đọc mã UID và giải mã bản ghi NDEF (văn bản, URL, JSON, vCard) trên Chrome Android.
  - Ghi/cấu hình nội dung lên thẻ NFC (Text, URL, JSON, vCard).
  - Có chế độ mô phỏng đọc thẻ mẫu cho thiết bị không hỗ trợ Web NFC.
- **Quản lý Hồ sơ & Xuất dữ liệu:**
  - Đồng bộ hồ sơ theo thời gian thực gắn riêng với tài khoản Google đã đăng nhập.
  - Tìm kiếm, lọc theo nguồn dữ liệu, chỉnh sửa ghi chú, sao chép nhanh.
  - Xuất danh sách ra file **CSV (hỗ trợ tiếng Việt UTF-8 BOM cho Excel)** và **JSON**.

## Chạy cục bộ

```bash
bun install
bun run build
npm start
```

Ứng dụng chạy mặc định tại `http://localhost:8080`.
