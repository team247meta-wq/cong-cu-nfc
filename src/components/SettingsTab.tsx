import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  ShieldCheck,
  FileSpreadsheet,
  Radio,
} from 'lucide-react';
import {
  DEFAULT_PROCESSING_CONFIG,
  type CsvDelimiter,
  type DeduplicateMode,
  type ExportDateFormat,
  type ProcessingConfig,
  type QrDecodeProfile,
} from '../types';

interface SettingsTabProps {
  user: User | null;
  config: ProcessingConfig;
  saving: boolean;
  onSaveConfig: (next: ProcessingConfig) => Promise<boolean>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  user,
  config,
  saving,
  onSaveConfig,
}) => {
  const [draft, setDraft] = useState<ProcessingConfig>(config);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    const ok = await onSaveConfig(draft);
    if (ok) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    }
  };

  return (
    <form onSubmit={handleSave}>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2 className="card-title">
              <SlidersHorizontal size={19} /> Cấu hình xử lý dữ liệu &amp; Chế độ quét
            </h2>
            <p className="card-desc">
              Thiết lập bộ quy tắc xử lý tự động cho cả quét trực tiếp, xử lý hàng loạt lẫn dữ liệu nhận về từ link từ xa.
            </p>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDraft(DEFAULT_PROCESSING_CONFIG)}
            >
              <RotateCcw size={14} /> Khôi phục mặc định
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <Save size={15} /> {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
            </button>
          </div>
        </div>

        {savedNotice && (
          <div className="alert alert-success" role="status">
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>Đã lưu cấu hình xử lý vào tài khoản và áp dụng ngay cho các phiên quét &amp; link từ xa!</span>
          </div>
        )}

        {!user && (
          <div className="alert alert-info">
            <span>
              Bạn có thể điều chỉnh thử ngay bây giờ; bấm <strong>Lưu cấu hình</strong> để đăng nhập Google và đồng bộ bộ cấu hình này lên máy chủ cho cả luồng xử lý từ xa.
            </span>
          </div>
        )}
      </div>

      <div className="grid-2">
        {/* Group 1: Scanner & Image Processing */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Radio size={17} /> 1. Xử lý ảnh QR &amp; Phản hồi quét
              </h3>
              <p className="card-desc">Tối ưu tốc độ hoặc độ sâu khi đọc ảnh CCCD bị mờ, lóa hoặc xoay góc.</p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="cfg-qr-profile">Chế độ giải mã ảnh QR CCCD</label>
            <select
              id="cfg-qr-profile"
              className="select"
              value={draft.qrDecodeProfile}
              onChange={(e) =>
                setDraft({ ...draft, qrDecodeProfile: e.target.value as QrDecodeProfile })
              }
            >
              <option value="fast">Nhanh (Ảnh rõ nét, chụp thẳng)</option>
              <option value="balanced">Cân bằng (Đa vùng + chống lóa — Khuyên dùng)</option>
              <option value="deep">Chuyên sâu (Quét nhiều góc + nhiều mức tương phản cho ảnh mờ)</option>
            </select>
          </div>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Tự động lưu hồ sơ ngay khi quét xong</div>
              <div className="toggle-desc">
                Bỏ qua bước bấm nút &ldquo;Lưu vào hồ sơ&rdquo; khi đã đăng nhập (rất tiện khi quét liên tục).
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.autoSaveOnScan}
              onChange={(e) => setDraft({ ...draft, autoSaveOnScan: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Âm thanh bíp &amp; rung phản hồi</div>
              <div className="toggle-desc">Phát tiếng bíp ngắn khi nhận diện thành công QR hoặc thẻ NFC.</div>
            </div>
            <input
              type="checkbox"
              checked={draft.beepOnScan}
              onChange={(e) => setDraft({ ...draft, beepOnScan: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Mặc định bật chế độ quét NFC liên tục</div>
              <div className="toggle-desc">Giữ bộ đọc NFC luôn mở để chạm nhiều thẻ liên tiếp vào hàng đợi.</div>
            </div>
            <input
              type="checkbox"
              checked={draft.nfcContinuousMode}
              onChange={(e) => setDraft({ ...draft, nfcContinuousMode: e.target.checked })}
            />
          </label>
        </div>

        {/* Group 2: Data Normalization & Validation */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <ShieldCheck size={17} /> 2. Chuẩn hóa &amp; Kiểm tra chéo CCCD
              </h3>
              <p className="card-desc">Tự động áp dụng khi quét tại chỗ và khi người ở xa gửi dữ liệu về.</p>
            </div>
          </div>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Viết HOA họ và tên chuẩn hành chính</div>
              <div className="toggle-desc">Chuyển họ tên về dạng chữ in hoa chuẩn (VD: NGUYỄN VĂN AN).</div>
            </div>
            <input
              type="checkbox"
              checked={draft.uppercaseName}
              onChange={(e) => setDraft({ ...draft, uppercaseName: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Chuẩn hóa định dạng địa chỉ</div>
              <div className="toggle-desc">Tự động làm gọn khoảng trắng thừa và dấu phẩy trong địa chỉ thường trú.</div>
            </div>
            <input
              type="checkbox"
              checked={draft.normalizeAddress}
              onChange={(e) => setDraft({ ...draft, normalizeAddress: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <div className="toggle-title">Kiểm tra cấu trúc 12 số CCCD</div>
              <div className="toggle-desc">
                Đối chiếu mã tỉnh (3 số đầu), giới tính/thế kỷ (số thứ 4) và năm sinh (số 5–6) với thông tin đọc được.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.validateCccdStructure}
              onChange={(e) => setDraft({ ...draft, validateCccdStructure: e.target.checked })}
            />
          </label>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="cfg-dedup">Xử lý trùng lặp (cùng số CCCD hoặc NFC UID)</label>
            <select
              id="cfg-dedup"
              className="select"
              value={draft.deduplicateMode}
              onChange={(e) =>
                setDraft({ ...draft, deduplicateMode: e.target.value as DeduplicateMode })
              }
            >
              <option value="warn">Cảnh báo nhưng vẫn lưu (Khuyên dùng)</option>
              <option value="skip">Tự động bỏ qua bản ghi trùng lặp (áp dụng cả từ xa)</option>
              <option value="allow">Cho phép lưu tất cả không kiểm tra trùng</option>
            </select>
          </div>
        </div>

        {/* Group 3: Remote Sessions & Notes Defaults */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">3. Mặc định cho xử lý từ xa &amp; Ghi chú</h3>
              <p className="card-desc">Thiết lập sẵn thông số khi tạo link gửi người ở xa và gắn nhãn tự động.</p>
            </div>
          </div>

          <div className="kv-grid" style={{ marginBottom: 14 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cfg-max-sub">Số lượt gửi mặc định</label>
              <select
                id="cfg-max-sub"
                className="select"
                value={draft.defaultSessionMaxSub}
                onChange={(e) =>
                  setDraft({ ...draft, defaultSessionMaxSub: Number(e.target.value) })
                }
              >
                <option value={1}>1 lượt</option>
                <option value={3}>3 lượt</option>
                <option value={5}>5 lượt</option>
                <option value={10}>10 lượt</option>
              </select>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cfg-hours">Thời hạn link mặc định</label>
              <select
                id="cfg-hours"
                className="select"
                value={draft.defaultSessionHours}
                onChange={(e) =>
                  setDraft({ ...draft, defaultSessionHours: Number(e.target.value) })
                }
              >
                <option value={2}>2 giờ</option>
                <option value={12}>12 giờ</option>
                <option value={24}>24 giờ</option>
                <option value={72}>3 ngày</option>
              </select>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="cfg-prefix">Tiền tố ghi chú tự động (tùy chọn)</label>
            <input
              id="cfg-prefix"
              type="text"
              className="input"
              maxLength={80}
              value={draft.defaultNotePrefix}
              onChange={(e) => setDraft({ ...draft, defaultNotePrefix: e.target.value })}
              placeholder="Ví dụ: [Quầy 1] hoặc [Đợt T12]"
            />
          </div>
        </div>

        {/* Group 4: Export Processing */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <FileSpreadsheet size={17} /> 4. Cấu hình xuất file Excel / JSON
              </h3>
              <p className="card-desc">Tùy chỉnh định dạng ngày, dấu phân cách cột và che số bảo mật khi xuất.</p>
            </div>
          </div>

          <div className="kv-grid" style={{ marginBottom: 14 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cfg-date-fmt">Định dạng ngày khi xuất</label>
              <select
                id="cfg-date-fmt"
                className="select"
                value={draft.exportDateFormat}
                onChange={(e) =>
                  setDraft({ ...draft, exportDateFormat: e.target.value as ExportDateFormat })
                }
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY (Chuẩn Việt Nam)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (Chuẩn ISO / Phần mềm)</option>
              </select>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cfg-csv-sep">Dấu phân cách cột CSV</label>
              <select
                id="cfg-csv-sep"
                className="select"
                value={draft.csvDelimiter}
                onChange={(e) =>
                  setDraft({ ...draft, csvDelimiter: e.target.value as CsvDelimiter })
                }
              >
                <option value=",">Dấu phẩy ( , ) — Chuẩn quốc tế</option>
                <option value=";">Dấu chấm phẩy ( ; ) — Excel khu vực VN</option>
              </select>
            </div>
          </div>

          <label className="toggle-row" style={{ marginBottom: 0 }}>
            <div>
              <div className="toggle-title">Ẩn 4 số giữa của CCCD khi xuất báo cáo</div>
              <div className="toggle-desc">
                Hiển thị dạng <span className="mono">0790****1234</span> khi cần gửi file tổng hợp ra bên ngoài.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.maskSensitiveOnExport}
              onChange={(e) => setDraft({ ...draft, maskSensitiveOnExport: e.target.checked })}
            />
          </label>
        </div>
      </div>
    </form>
  );
};
