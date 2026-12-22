# CCCD & NFC Hub (`cong-cu-nfc`)

Ứng dụng web đọc thông tin CCCD đa chế độ, trung tâm **xử lý & thu thập từ xa** qua liên kết bảo mật, công cụ đọc/ghi thẻ NFC (Web NFC), bộ **cấu hình xử lý dữ liệu** và bảng quản lý/xuất hồ sơ (Excel CSV, JSON).

- **Truy cập trực tiếp:** https://cong-cu-nfc.cloud.run
- **Đường dẫn dự phòng:** https://cong-cu-nfc-750820439488.asia-south1.run.app

---

## Tài liệu tham khảo (`docs/`)

| Tài liệu | Nội dung chính |
| :--- | :--- |
| [**Hướng dẫn sử dụng chi tiết**](./docs/huong-dan-su-dung.md) | Cách dùng đầy đủ 5 tab: Xử lý từ xa, 7 chế độ Quét CCCD, 4 chế độ NFC, Hồ sơ & Cấu hình xử lý |
| [**Cấu trúc CCCD, QR, MRZ & NFC**](./docs/cau-truc-cccd-va-mrz.md) | Giải thích cấu trúc 12 số CCCD, định dạng QR mặt trước, chuẩn MRZ 3 dòng ICAO TD1 & phân biệt NFC NDEF với chip CCCD |
| [**Tích hợp API Xử lý Từ xa**](./docs/tich-hop-api-tu-xa.md) | Danh sách API endpoint + code mẫu cURL, Python, Node.js để kết nối App Android hoặc PC gắn đầu đọc USB |
| [**Kiến trúc, Bảo mật & Triển khai**](./docs/kien-truc-va-trien-khai.md) | Sơ đồ hệ thống, cấu trúc thư mục, ma trận bảo mật `firestore.rules` và lệnh chạy / triển khai Cloud Run |

---

## Tóm tắt tính năng

1. **Xử lý & Thu thập Từ xa:** Tạo link bảo mật có thời hạn, chọn 4 chế độ (*Đa chế độ*, *CCCD nhanh*, *Gộp 2 mặt QR+MRZ*, *Chạm NFC từ xa*), mã QR chia sẻ qua Zalo/Messenger, tự động chuẩn hóa & chống trùng trên máy chủ.
2. **Quét CCCD (7 chế độ):** Tải ảnh đơn, Gộp 2 mặt (kiểm tra chéo), Quét hàng loạt nhiều ảnh, Camera trực tiếp, Giải mã MRZ mặt sau, Dán chuỗi QR, và Nhập & Kiểm tra cấu trúc 12 số CCCD.
3. **Công cụ NFC (4 chế độ):** Đọc đơn lẻ, Đọc liên tục nhiều thẻ (lọc trùng UID), Ghi/Cấu hình thẻ (Text, URL, JSON, Wi-Fi, vCard) và Phân tích Hex/Raw.
4. **Cấu hình xử lý & Xuất báo cáo:** Tùy chỉnh mức giải mã ảnh QR, tự lưu, âm báo, chuẩn hóa họ tên/địa chỉ, chống trùng lặp, định dạng xuất Excel CSV (UTF-8 BOM) / JSON và ẩn 4 số giữa CCCD khi chia sẻ báo cáo.

## Chạy nhanh trên máy cá nhân

```bash
bun install
bun run build
npm start
```

Mở trình duyệt tại `http://localhost:8080`.
