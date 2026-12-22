# Tài liệu kỹ thuật: Cấu trúc CCCD Việt Nam, QR, MRZ & Thẻ NFC

Tài liệu tổng hợp các chuẩn dữ liệu được sử dụng trong mã nguồn `src/lib/cccdParser.ts`, `src/lib/processingPipeline.ts` và `src/lib/nfcHelper.ts`.

---

## 1. Cấu trúc 12 chữ số Căn cước công dân (CCCD) Việt Nam

Số định danh cá nhân gồm đúng **12 chữ số**: `PPP G YY NNNNNN`

| Vị trí | Số lượng chữ số | Ý nghĩa |
| :--- | :---: | :--- |
| **1 – 3** (`PPP`) | 3 | Mã tỉnh/thành phố trực thuộc Trung ương (hoặc mã quốc gia) nơi đăng ký khai sinh (ví dụ `001`: Hà Nội, `048`: Đà Nẵng, `079`: TP. Hồ Chí Minh) |
| **4** (`G`) | 1 | Mã **Thế kỷ sinh + Giới tính** (xem bảng bên dưới) |
| **5 – 6** (`YY`) | 2 | 2 chữ số cuối của năm sinh (ví dụ `95` = 1995 nếu thế kỷ 20, hoặc 2095 nếu thế kỷ 21) |
| **7 – 12** (`NNNNNN`) | 6 | 6 chữ số ngẫu nhiên phân biệt từng cá nhân |

### Bảng mã Thế kỷ & Giới tính (chữ số thứ 4)
| Thế kỷ | Nam | Nữ |
| :--- | :---: | :---: |
| Thế kỷ 20 (1900 – 1999) | `0` | `1` |
| Thế kỷ 21 (2000 – 2099) | `2` | `3` |
| Thế kỷ 22 (2100 – 2199) | `4` | `5` |
| Thế kỷ 23 (2200 – 2299) | `6` | `7` |
| Thế kỷ 24 (2300 – 2399) | `8` | `9` |

Trong công cụ này, hàm `analyzeCccdStructure()` tự động kiểm tra chéo 3 yếu tố (Mã tỉnh, Giới tính, Năm sinh) với thông tin đọc ra từ QR/MRZ và cảnh báo ngay nếu có sai lệch.

---

## 2. Định dạng mã QR ở góc phải mặt trước CCCD

Mã QR trên mặt trước CCCD Việt Nam là chuỗi văn bản UTF-8 phân tách bằng ký tự gạch đứng (`|`), chuẩn gồm **7 trường**:

```text
<Số_CCCD>|<Số_CMND_cũ>|<Họ_và_tên>|<Ngày_sinh_DDMMYYYY>|<Giới_tính>|<Nơi_thường_trú>|<Ngày_cấp_DDMMYYYY>
```

**Ví dụ minh họa (dữ liệu mẫu):**
```text
079095001234|025123456|NGUYỄN VĂN AN|15081995|Nam|123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh|10052021
```

- Trường `Số_CMND_cũ` có thể để trống nếu công dân chưa từng cấp CMND 9 số (ví dụ `079205001234||NGUYỄN VĂN B|...`).
- Ngày sinh và Ngày cấp được lưu dạng 8 chữ số `DDMMYYYY` và được công cụ tự chuyển thành `DD/MM/YYYY`.

---

## 3. Cấu trúc 3 dòng MRZ mặt sau CCCD (Chuẩn ICAO 9303 TD1)

Mặt sau thẻ CCCD có 3 dòng ký tự in chữ hoa (mỗi dòng 30 ký tự, dấu `<` là ký tự lấp chỗ trống):

```text
IDVNM0950012342079095001234<<<
9508153M3508154VNM<<<<<<<<<<<8
NGUYEN<<VAN<AN<<<<<<<<<<<<<<<<
```

### Ý nghĩa từng dòng
- **Dòng 1 (30 ký tự):**
  - `1–2`: Loại giấy tờ (`ID`)
  - `3–5`: Mã quốc gia cấp (`VNM`)
  - `6–14`: 9 chữ số cuối của số CCCD (Document Number)
  - `15`: Chữ số kiểm tra (Check Digit) cho vị trí `6–14`
  - `16–30`: Dữ liệu bổ sung chứa trọn vẹn **12 số CCCD** (`079095001234<<<`)
- **Dòng 2 (30 ký tự):**
  - `1–6`: Ngày sinh dạng `YYMMDD`
  - `7`: Check Digit cho Ngày sinh
  - `8`: Giới tính (`M` = Nam, `F` = Nữ, `<` = Không xác định)
  - `9–14`: Ngày hết hạn dạng `YYMMDD`
  - `15`: Check Digit cho Ngày hết hạn
  - `16–18`: Quốc tịch (`VNM`)
  - `30`: Check Digit tổng hợp
- **Dòng 3 (30 ký tự):**
  - Họ và tên không dấu: `HỌ<<TÊN_ĐỆM<TÊN<<<<` (`<<` ngăn cách Họ và Tên).

### Thuật toán chữ số kiểm tra ICAO (Check Digit)
1. Quy đổi từng ký tự sang giá trị số: `<` = `0`, `0–9` = `0–9`, `A–Z` = `10–35`.
2. Nhân lần lượt từng vị trí với trọng số lặp lại `[7, 3, 1, 7, 3, 1, ...]`.
3. Cộng tất cả các tích rồi lấy số dư khi chia cho `10` (`sum % 10`).

---

## 4. Phân biệt thẻ NFC thông thường (NDEF) và Chip CCCD (ICAO eMRTD)

| Tiêu chí | Thẻ NFC thông thường (NDEF) | Chip trên CCCD gắn chip |
| :--- | :--- | :--- |
| **Chuẩn giao tiếp** | NDEF (NTAG213/215/216, Mifare Ultralight...) | ISO 14443-4 (`IsoDep` / APDU), chuẩn ICAO 9303 |
| **Khả năng đọc trên trình duyệt** | Có — qua **Web NFC API** trên Chrome Android | Không — trình duyệt không mở cấp lệnh APDU trực tiếp |
| **Khả năng ghi lại dữ liệu** | Có — ghi Text, URL, JSON, Wi-Fi, vCard | Không — chỉ đọc (Read-only), bảo vệ bằng BAC/PACE |
| **Chống sao chép / giả lập** | Thấp (UID hoặc NDEF dễ sao chép) | Rất cao — ký số `SOD` bằng khóa riêng của cơ quan cấp phát + khóa cứng trong chip (Passive & Active Authentication) |
| **Khoảng cách hoạt động** | Chạm trực tiếp (2–4 cm) | Chạm trực tiếp (2–4 cm) |

> **Lưu ý quan trọng:** Không thể chuyển đổi hình ảnh CCCD thành chip CCCD để xác thực NFC, và không thể chuyển tiếp tín hiệu chip CCCD từ xa qua mạng để qua mặt xác thực sinh trắc học/ngân hàng/VNeID. Khi cần lấy thông tin hồ sơ từ xa một cách hợp lệ, hãy sử dụng luồng **Quét QR / Ảnh / MRZ qua liên kết từ xa**.
