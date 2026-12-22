# Tài liệu tích hợp API Xử lý Từ xa

Tài liệu này dành cho trường hợp bạn có **ứng dụng Android**, **phần mềm nội bộ** hoặc **máy tính gắn đầu đọc NFC/QR USB tại quầy** muốn tự động đẩy dữ liệu CCCD/NFC về tài khoản **CCCD & NFC Hub** theo thời gian thực.

**Base URL:** `https://cong-cu-nfc.cloud.run`

---

## 1. Danh sách Endpoint

| Phương thức | Đường dẫn | Xác thực | Mục đích |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health` | Công khai | Kiểm tra trạng thái hoạt động của máy chủ |
| `POST` | `/api/sessions` | `Bearer <Firebase ID Token>` | Tạo phiên thu thập từ xa mới (trả về `sessionId` + `submitToken`) |
| `PATCH` | `/api/sessions/:sessionId/close` | `Bearer <Firebase ID Token>` | Khóa / thu hồi một phiên đang mở (chỉ chủ phiên) |
| `GET` | `/api/sessions/:sessionId/public?token=...` | `token` phiên | Kiểm tra trạng thái phiên (không trả về dữ liệu cá nhân) |
| `POST` | `/api/sessions/:sessionId/submit` | `token` phiên | Đẩy dữ liệu CCCD hoặc NFC vào hồ sơ của chủ phiên |

---

## 2. Cách đẩy dữ liệu từ thiết bị ngoài vào phiên từ xa

1. Trên giao diện Web (**https://cong-cu-nfc.cloud.run**), vào tab **Xử lý từ xa**.
2. Tạo một phiên mới (nên chọn `20 lượt` và thời hạn `7 ngày` nếu dùng cho quầy làm việc).
3. Bấm nút **Hiện cấu hình đẩy API (App Android / PC USB)** để lấy sẵn `sessionId` và `submitToken`.
4. Gửi yêu cầu `POST` tới `/api/sessions/<sessionId>/submit`.

### Cấu trúc JSON gửi lên (`POST /api/sessions/:sessionId/submit`)

```json
{
  "token": "<submitToken_cua_phien>",
  "data": {
    "cccdNumber": "079095001234",
    "oldIdNumber": "025123456",
    "fullName": "Nguyễn Văn An",
    "dateOfBirth": "15/08/1995",
    "gender": "Nam",
    "address": "123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
    "issueDate": "10/05/2021",
    "expiryDate": "15/08/2035",
    "nationality": "Việt Nam",
    "nfcUid": "04:A2:7F:9C:12:4E:80",
    "nfcType": "application/json",
    "nfcPayload": "{\"maThe\":\"NV-001\"}",
    "rawContent": "079095001234|025123456|...",
    "note": "Đẩy tự động từ máy quầy 1"
  }
}
```

### Quy tắc xử lý tự động trên máy chủ
Ngay khi nhận request hợp lệ, máy chủ (`server.js`) sẽ:
1. Kiểm tra `token` bằng so sánh an toàn thời gian (`crypto.timingSafeEqual` với mã băm SHA-256).
2. Kiểm tra phiên còn mở (`status == 'open'`), chưa hết hạn và còn lượt gửi.
3. Đọc cấu hình từ `userSettings/{ownerId}` của chủ phiên để:
   - Tự động viết HOA `fullName` (nếu bật `uppercaseName`).
   - Tự động chuẩn hóa khoảng trắng/dấu phẩy trong `address` (nếu bật `normalizeAddress`).
   - Tự động ghép `defaultNotePrefix` vào đầu `note`.
   - Bỏ qua nếu trùng `cccdNumber` hoặc `nfcUid` (nếu chủ phiên đặt `deduplicateMode = 'skip'`).
4. Ghi bản ghi vào `scanRecords` và tăng `submissionCount` trong cùng một transaction Firestore.

---

## 3. Ví dụ gọi API

### Ví dụ 1: cURL
```bash
curl -X POST "https://cong-cu-nfc.cloud.run/api/sessions/<SESSION_ID>/submit" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "<SUBMIT_TOKEN>",
    "data": {
      "cccdNumber": "079095001234",
      "fullName": "NGUYỄN VĂN AN",
      "dateOfBirth": "15/08/1995",
      "gender": "Nam",
      "address": "123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
      "note": "Quầy tiếp nhận số 1"
    }
  }'
```

### Ví dụ 2: Python (dùng cho PC + đầu đọc QR / NFC USB)
```python
import requests

SESSION_ID = "<SESSION_ID>"
SUBMIT_TOKEN = "<SUBMIT_TOKEN>"
URL = f"https://cong-cu-nfc.cloud.run/api/sessions/{SESSION_ID}/submit"

payload = {
    "token": SUBMIT_TOKEN,
    "data": {
        "cccdNumber": "079095001234",
        "fullName": "Nguyễn Văn An",
        "dateOfBirth": "15/08/1995",
        "gender": "Nam",
        "address": "123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
        "nfcUid": "04:A2:7F:9C:12:4E:80",
        "note": "Quét từ máy tính quầy lễ tân",
    },
}

resp = requests.post(URL, json=payload, timeout=15)
print(resp.status_code, resp.json())
```

### Ví dụ 3: JavaScript / Node.js
```javascript
const res = await fetch(
  `https://cong-cu-nfc.cloud.run/api/sessions/${SESSION_ID}/submit`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: SUBMIT_TOKEN,
      data: {
        cccdNumber: '079095001234',
        fullName: 'NGUYỄN VĂN AN',
        dateOfBirth: '15/08/1995',
        gender: 'Nam',
        note: 'Gửi từ script nội bộ',
      },
    }),
  }
);
console.log(await res.json());
```

---

## 4. Mã trạng thái phản hồi (HTTP Status)

| Mã HTTP | Ý nghĩa |
| :---: | :--- |
| `201` | Ghi nhận thành công (`{ ok: true, recordId, remaining }`) |
| `200` | Bỏ qua bản ghi trùng lặp theo cấu hình (`{ ok: true, skippedDuplicate: true }`) |
| `400` | Thiếu dữ liệu bắt buộc hoặc thiếu ghi chú khi phiên bật `requireNote` |
| `403` | Mã `token` bảo mật không đúng |
| `404` | Không tìm thấy `sessionId` |
| `409` | Phiên đã đóng hoặc đã đạt giới hạn lượt gửi |
| `410` | Phiên đã hết hạn |
| `429` | Gửi quá nhanh (giới hạn tốc độ chống spam: tối đa 20 lượt/phút/IP) |
