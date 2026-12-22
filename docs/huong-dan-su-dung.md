# Hướng dẫn sử dụng CCCD & NFC Hub

Đường dẫn truy cập trực tiếp: **https://cong-cu-nfc.cloud.run**

---

## 1. Đăng nhập & Phân quyền dữ liệu

- Bạn có thể mở và **quét thử ngay** các tab *Quét CCCD* và *Công cụ NFC* mà không cần đăng nhập trước.
- Khi cần **lưu hồ sơ**, **tạo link xử lý từ xa**, **xem lịch sử** hoặc **lưu cấu hình xử lý**, bấm nút **Đăng nhập Google** ở góc trên bên phải.
- Toàn bộ hồ sơ, phiên từ xa và cấu hình được lưu **riêng tư theo từng tài khoản Google** — người khác không xem được dữ liệu của bạn.

---

## 2. Tab "Xử lý từ xa" (Thu thập thông tin CCCD / NFC qua mạng)

Phù hợp khi người giữ thẻ ở xa và bạn muốn nhận thông tin chính xác về bảng quản lý của mình theo thời gian thực.

### Bước tạo liên kết gửi đi
1. Nhập **Tên phiên / Đối tượng thu thập** (ví dụ: *Hồ sơ anh Nguyễn Văn A — Hợp đồng thuê nhà*).
2. Chọn **Chế độ xử lý cho người ở xa**:
   - **Đa chế độ (CCCD + NFC):** Người ở xa tự chọn quét ảnh CCCD, camera QR, gộp 2 mặt, MRZ hoặc chạm thẻ NFC.
   - **CCCD nhanh:** Tập trung vào tải ảnh hoặc quét mã QR mặt trước CCCD (nhanh nhất, chạy được cả iPhone & Android).
   - **Gộp 2 mặt CCCD:** Hướng dẫn người ở xa nạp cả mặt trước (QR) và mặt sau (MRZ) để lấy đủ **Địa chỉ thường trú** lẫn **Ngày hết hạn**.
   - **Chạm thẻ NFC từ xa:** Dành cho nhân viên/người cầm thẻ NDEF dùng Chrome Android chạm thẻ gửi UID & nội dung về máy chủ.
3. Chọn **Số lượt gửi tối đa** (`1` đến `20` lượt) và **Thời hạn liên kết** (`2 giờ` đến `7 ngày`).
4. (Tùy chọn) Bật **Bắt buộc nhập ghi chú / số điện thoại** để dễ đối chiếu khi 1 link cho nhiều người gửi.
5. Bấm **Tạo liên kết xử lý từ xa** → bấm **Sao chép** link hoặc lưu **ảnh QR** gửi qua Zalo / Messenger.

### Phía người ở xa thao tác
- Bấm vào đường link (không cần cài ứng dụng, không cần đăng nhập Google).
- Tải ảnh chụp mặt trước CCCD (hoặc bật Camera quét QR góc phải trên thẻ).
- Kiểm tra lại thông tin đã giải mã → nhập ghi chú/SĐT (nếu được yêu cầu) → bấm **Xác nhận & Gửi thông tin**.
- Thông tin lập tức xuất hiện trong tab **Hồ sơ** của bạn.

### Quản lý & Khóa liên kết
- Ở cột **Các phiên từ xa đang quản lý**, bạn theo dõi được số lượt đã nhận (ví dụ `1/3`), trạng thái (*Đang mở*, *Đã đủ lượt*, *Hết hạn*, *Đã khóa*).
- Có thể bấm **Khóa liên kết** bất cứ lúc nào để ngừng nhận dữ liệu ngay lập tức.

---

## 3. Tab "Quét CCCD" (7 chế độ đọc trực tiếp)

| Chế độ | Khi nào nên dùng | Thông tin đọc được |
| :--- | :--- | :--- |
| **Tải ảnh** | Có sẵn ảnh chụp mặt trước CCCD (từ máy hoặc Zalo) | Số CCCD, CMND cũ, Họ tên, Ngày sinh, Giới tính, Địa chỉ, Ngày cấp |
| **Gộp 2 mặt** | Cần đầy đủ cả Địa chỉ (mặt trước) và Ngày hết hạn (mặt sau) | Đầy đủ tất cả trường + tự kiểm tra chéo khớp 2 mặt |
| **Quét hàng loạt** | Cần xử lý 5–20 ảnh CCCD cùng lúc | Tự giải mã toàn bộ ảnh và lưu tất cả bằng 1 nút bấm |
| **Camera** | Cầm trực tiếp thẻ CCCD trước camera điện thoại/laptop | Giải mã QR trực tiếp không cần chụp ảnh lưu máy |
| **MRZ** | Chỉ có mặt sau CCCD (3 dòng ký tự `IDVNM...`) | Số CCCD, Họ tên không dấu, Ngày sinh, Giới tính, Ngày hết hạn, Quốc tịch |
| **Dán QR** | Đã dùng máy quét QR khác lấy ra chuỗi có dấu `\|` | Tách thành từng trường dữ liệu chuẩn |
| **Nhập & Kiểm tra** | Nhập tay hồ sơ hoặc kiểm tra tính hợp lệ của 12 số CCCD | Tự giải mã Tỉnh thành, Giới tính/Thế kỷ, Năm sinh từ 12 chữ số |

> **Mẹo chụp ảnh QR CCCD đọc chuẩn 100%:**
> - Chụp đủ sáng, tránh ánh đèn phản chiếu (lóa trắng) đè lên ô mã QR góc trên bên phải.
> - Nếu ảnh hơi mờ hoặc chụp xa, vào tab **Cấu hình xử lý** đổi mức giải mã QR sang **Chuyên sâu**.

---

## 4. Tab "Công cụ NFC" (4 chế độ)

### Bảng tương thích trình duyệt Web NFC
| Thiết bị / Trình duyệt | Đọc / Ghi thẻ NFC trực tiếp | Chế độ mô phỏng & Phân tích Hex |
| :--- | :---: | :---: |
| **Android + Google Chrome (HTTPS)** | Hỗ trợ đầy đủ | Hỗ trợ |
| **iPhone / iPad (Safari, Chrome iOS)** | Không hỗ trợ Web NFC | Hỗ trợ |
| **Máy tính (Windows / macOS / Linux)** | Không hỗ trợ Web NFC | Hỗ trợ |

### 4 chế độ trong tab NFC
1. **Đọc đơn lẻ:** Bấm *Bắt đầu quét NFC* → áp thẻ vào mặt lưng điện thoại Android → xem mã UID và nội dung NDEF.
2. **Đọc liên tục:** Giữ bộ đọc luôn mở để chạm nhiều thẻ liên tiếp vào hàng đợi (tự lọc trùng UID), sau đó bấm *Lưu tất cả*.
3. **Ghi / Cấu hình:** Ghi các định dạng **Text**, **URL**, **JSON cấu hình**, **Wi-Fi (`WIFI:T:WPA;...`)**, hoặc **Danh bạ vCard** lên thẻ trắng NTAG213/215/216.
4. **Phân tích Hex:** Xem chi tiết mã byte dạng thập lục phân (Hex) và siêu dữ liệu từng bản ghi NDEF.

---

## 5. Tab "Hồ sơ" & Xuất dữ liệu

- **Thống kê nhanh:** Tổng hồ sơ, Quét CCCD trực tiếp, Nhận từ link từ xa, Thẻ NFC.
- **Tìm kiếm & Lọc:** Tìm theo tên, số CCCD, địa chỉ, UID thẻ, ghi chú hoặc lọc theo nguồn dữ liệu.
- **Thao tác từng bản ghi:** Sao chép dạng văn bản đẹp, sửa ghi chú, xóa bản ghi.
- **Xuất dữ liệu:**
  - **Xuất Excel (CSV):** Có sẵn mã UTF-8 BOM nên mở trực tiếp bằng Microsoft Excel không bị lỗi font tiếng Việt.
  - **Xuất JSON:** Phù hợp nhập vào phần mềm hoặc hệ thống khác.

---

## 6. Tab "Cấu hình xử lý"

Tất cả thiết lập sau khi bấm **Lưu cấu hình** sẽ đồng bộ theo tài khoản và áp dụng cho **cả quét trực tiếp lẫn dữ liệu gửi từ xa**:

- **Mức giải mã ảnh QR:** *Nhanh* / *Cân bằng* / *Chuyên sâu*.
- **Tự động lưu khi quét xong** và **Âm thanh bíp / rung phản hồi**.
- **Chuẩn hóa dữ liệu:** Tự động viết HOA họ tên, làm gọn dấu phẩy/khoảng trắng địa chỉ, kiểm tra chéo cấu trúc 12 số CCCD.
- **Chống trùng lặp:** *Cảnh báo nhưng vẫn lưu*, *Tự động bỏ qua bản ghi trùng*, hoặc *Cho phép lưu tất cả*.
- **Mặc định phiên từ xa & Tiền tố ghi chú** (ví dụ `[Quầy 1]`).
- **Định dạng xuất file:** Chọn ngày `DD/MM/YYYY` hoặc `YYYY-MM-DD`, dấu phân cách cột `,` hoặc `;`, và tùy chọn **ẩn 4 số giữa CCCD** (`0790****1234`) khi cần xuất báo cáo chia sẻ.
