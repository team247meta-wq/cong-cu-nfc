# Kiến trúc hệ thống, Bảo mật & Hướng dẫn triển khai

Tài liệu mô tả cấu trúc mã nguồn, luồng dữ liệu, cơ chế bảo mật Firestore và cách tự build / triển khai lại dự án `cong-cu-nfc`.

---

## 1. Sơ đồ kiến trúc tổng quan

```mermaid
flowchart LR
    U1["Chủ tài khoản (Web / Mobile)"] -->|Google Sign-In + Firestore SDK| FA["Firebase Auth & Firestore"]
    U1 -->|POST /api/sessions (Bearer ID Token)| SRV["Express Server (Cloud Run)"]
    U2["Người ở xa / Thiết bị ngoài"] -->|Mở link ?session=...&token=...| SRV
    U2 -->|Quét QR / Ảnh / MRZ / NFC trên trình duyệt| U2
    U2 -->|POST /api/sessions/:id/submit| SRV
    SRV -->|Firebase Admin SDK + Transaction| FA
    FA -->|Đồng bộ thời gian thực onSnapshot| U1
```

---

## 2. Cấu trúc thư mục mã nguồn

```text
cong-cu-nfc/
├── server.js                      # Máy chủ Express: phục vụ SPA + API phiên từ xa + xử lý phía server
├── index.html                     # Trang HTML gốc (font Be Vietnam Pro & JetBrains Mono)
├── package.json                   # Khai báo thư viện & scripts (dev, build, start, typecheck, lint:rules)
├── firebase-blueprint.json        # Lược đồ dữ liệu chuẩn cho 3 collection Firestore
├── firestore.rules                # Quy tắc bảo mật Firestore (đạt kiểm toán 5/5)
├── firebase-applet-config.json    # Cấu hình kết nối Firebase Web SDK & database ID
├── .firebaserc                    # Liên kết dự án Google Cloud / Firebase
├── docs/                          # Bộ tài liệu hướng dẫn & tham khảo
└── src/
    ├── App.tsx                    # Điều hướng 5 tab, quản lý đăng nhập & đồng bộ thời gian thực
    ├── types.ts                   # Kiểu dữ liệu TypeScript cho CCCD, NFC, Hồ sơ & Cấu hình
    ├── styles.css                 # Giao diện responsive cho điện thoại & máy tính
    ├── lib/
    │   ├── firebase.ts            # Khởi tạo Firebase Auth/Firestore & xử lý lỗi có cấu trúc
    │   ├── cccdParser.ts          # Giải mã QR CCCD, MRZ ICAO TD1, quét QR ảnh đa vùng, xuất CSV/JSON
    │   ├── processingPipeline.ts  # Kiểm tra 12 số CCCD, gộp 2 mặt, chuẩn hóa, chống trùng, âm báo
    │   └── nfcHelper.ts           # Wrapper Web NFC (đọc/ghi NDEF, Wi-Fi, vCard, Hex, mô phỏng)
    └── components/
        ├── RemoteSessionTab.tsx   # Tạo & quản lý link xử lý từ xa + mã QR + snippet API
        ├── RemoteSubmitPage.tsx   # Trang dành riêng cho người ở xa khi mở link chia sẻ
        ├── CccdScannerTab.tsx     # 7 chế độ quét & xác thực CCCD
        ├── NfcToolTab.tsx         # 4 chế độ đọc/ghi/phân tích thẻ NFC
        ├── DashboardTab.tsx       # Danh sách hồ sơ, thống kê, tìm kiếm & xuất Excel/JSON
        └── SettingsTab.tsx        # Tab Cấu hình xử lý lưu theo tài khoản
```

---

## 3. Mô hình dữ liệu & Ma trận bảo mật (`firestore.rules`)

Dự án sử dụng 3 collection phẳng (flat collections) trên cơ sở dữ liệu Firestore `cong-cu-nfc-db`:

| Collection | Đọc (`get` / `list`) | Tạo (`create`) | Sửa (`update`) | Xóa (`delete`) |
| :--- | :--- | :--- | :--- | :--- |
| `scanRecords/{recordId}` | Chỉ chủ sở hữu (`ownerId == uid`) | Chỉ chủ sở hữu (kiểm tra đủ schema, không cho giả lập `REMOTE_SESSION`) | Chỉ chủ sở hữu, **chỉ được sửa `note` và `updatedAt`** | Chỉ chủ sở hữu |
| `remoteSessions/{sessionId}` | Chỉ chủ sở hữu (`ownerId == uid`) | **Cấm ghi trực tiếp từ client** (`allow write: if false`) — chỉ `server.js` ghi qua Admin SDK | Cấm client | Cấm client |
| `userSettings/{userId}` | `get`: chỉ chủ sở hữu (`userId == uid`); `list`: **Cấm** | Chỉ chủ sở hữu (ràng buộc kiểu, enum & giới hạn số) | Chỉ chủ sở hữu (`ownerId` bất biến) | Chỉ chủ sở hữu |

> Mọi thao tác tạo/đóng phiên từ xa đều được xác thực bằng `adminAuth.verifyIdToken()` trên `server.js`. Token gửi từ xa chỉ lưu dưới dạng mã băm SHA-256 (`tokenHash`), không lưu token gốc trong cơ sở dữ liệu.

---

## 4. Chạy cục bộ & Kiểm tra mã nguồn

```bash
# 1. Cài đặt thư viện
bun install

# 2. Kiểm tra TypeScript
bun run typecheck

# 3. Build giao diện frontend vào thư mục dist/
bun run build

# 4. Kiểm tra cú pháp server & quy tắc bảo mật Firestore
node --check server.js
npx eslint firestore.rules

# 5. Chạy ứng dụng tại http://localhost:8080
npm start
```

---

## 5. Triển khai cập nhật lên Google Cloud Run

Khi bạn chỉnh sửa mã nguồn và muốn phát hành bản mới (trên dự án Starter Tier `youthful-amulet-m3x0l`, khu vực `asia-south1`):

```bash
# Build frontend và thu gọn gói production
bun install
bun run build
bun install --production

# (Nếu có sửa firestore.rules) Phát hành quy tắc bảo mật trước
gcloud alpha firebase security-rules release "cloud.firestore/cong-cu-nfc-db" \
  --source=firestore.rules \
  --project="youthful-amulet-m3x0l" \
  --quiet

# Triển khai lên Cloud Run
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy cong-cu-nfc \
  --project="youthful-amulet-m3x0l" \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region=asia-south1 --allow-unauthenticated \
  --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet
```

Tên miền tùy chỉnh `https://cong-cu-nfc.cloud.run` tự động trỏ về phiên bản mới nhất của dịch vụ `cong-cu-nfc`.
