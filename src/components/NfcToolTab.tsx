import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Nfc,
  Radio,
  Save,
  Sparkles,
  Square,
  PenLine,
} from 'lucide-react';
import type { NfcScanResult } from '../types';
import {
  createSimulatedNfcReading,
  isWebNfcSupported,
  startWebNfcScan,
  writeWebNfcTag,
  type NfcWriteFormat,
} from '../lib/nfcHelper';

interface NfcToolTabProps {
  onSaveNfc: (
    result: NfcScanResult,
    sourceType: 'NFC_READ' | 'NFC_WRITE',
    note: string
  ) => Promise<boolean>;
  saving: boolean;
}

export const NfcToolTab: React.FC<NfcToolTabProps> = ({ onSaveNfc, saving }) => {
  const supported = isWebNfcSupported();
  const [subMode, setSubMode] = useState<'read' | 'write'>('read');
  const [scanning, setScanning] = useState(false);
  const [nfcResult, setNfcResult] = useState<NfcScanResult | null>(null);
  const [note, setNote] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'info' | 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const [writeFormat, setWriteFormat] = useState<NfcWriteFormat>('text');
  const [writeContent, setWriteContent] = useState('');
  const [writing, setWriting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const stopScan = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setScanning(false);
  };

  useEffect(() => {
    return () => stopScan();
  }, []);

  const handleStartScan = async () => {
    setStatusMsg(null);
    stopScan();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setScanning(true);

    try {
      await startWebNfcScan(
        ctrl.signal,
        (result) => {
          setNfcResult(result);
          setStatusMsg({
            type: 'success',
            text: `Đã đọc thành công thẻ NFC (UID: ${result.uid}).`,
          });
        },
        (errText) => {
          setStatusMsg({ type: 'danger', text: errText });
        }
      );
      setStatusMsg({
        type: 'info',
        text: 'Đang chờ chạm thẻ... Hãy áp mặt lưng điện thoại sát vào thẻ NFC.',
      });
    } catch (err) {
      setScanning(false);
      setStatusMsg({
        type: 'danger',
        text:
          err instanceof Error
            ? `Không thể bật NFC: ${err.message}`
            : 'Không thể bật bộ đọc NFC. Hãy kiểm tra quyền NFC trong cài đặt thiết bị.',
      });
    }
  };

  const handleWriteTag = async () => {
    setStatusMsg(null);
    setWriting(true);
    try {
      await writeWebNfcTag(writeFormat, writeContent);
      const writtenResult: NfcScanResult = {
        uid: 'Đã ghi NDEF',
        recordCount: 1,
        typeSummary: writeFormat.toUpperCase(),
        payloadSummary: writeContent.trim(),
        records: [
          {
            recordType: writeFormat,
            decodedText: writeContent.trim(),
            hexPreview: '',
          },
        ],
        rawContent: writeContent.trim(),
      };
      setNfcResult(writtenResult);
      setStatusMsg({
        type: 'success',
        text: 'Đã ghi dữ liệu lên thẻ NFC thành công!',
      });
    } catch (err) {
      setStatusMsg({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Ghi thẻ NFC thất bại.',
      });
    } finally {
      setWriting(false);
    }
  };

  const fillTemplate = (fmt: NfcWriteFormat) => {
    setWriteFormat(fmt);
    if (fmt === 'text') setWriteContent('Thẻ nhân viên - Mã NV001 - Phòng Kỹ thuật');
    if (fmt === 'url') setWriteContent('https://example.com/ho-so/NV001');
    if (fmt === 'json') {
      setWriteContent(
        JSON.stringify({ id: 'TAG-001', owner: 'Nguyễn Văn A', role: 'Member' }, null, 2)
      );
    }
    if (fmt === 'vcard') {
      setWriteContent(
        'BEGIN:VCARD\nVERSION:3.0\nFN:Nguyen Van A\nTEL:+84901234567\nEMAIL:van.a@example.com\nEND:VCARD'
      );
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Nfc size={19} /> Công cụ Đọc & Ghi NFC
            </h2>
            <p className="card-desc">
              Đọc mã UID, giải mã NDEF (văn bản, URL, JSON, danh bạ) và ghi cấu hình lên thẻ NFC.
            </p>
          </div>
          <span className={`badge ${supported ? 'badge-green' : 'badge-amber'}`}>
            {supported ? 'Hỗ trợ NFC' : 'Cần Chrome Android'}
          </span>
        </div>

        {!supported && (
          <div className="alert alert-warning" role="status">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Thiết bị hiện tại chưa bật Web NFC.</strong> Chức năng chạm thẻ trực tiếp trên trình duyệt hoạt động trên <strong>Chrome Android (HTTPS)</strong>.
              Đối với thẻ CCCD ở xa hoặc máy tính/iPhone, hãy dùng tab <strong>Quét CCCD</strong> hoặc <strong>Link từ xa</strong> — hoặc bấm <em>Mô phỏng đọc thẻ</em> để thử giao diện NFC.
            </div>
          </div>
        )}

        <div className="pill-group">
          <button
            type="button"
            className={`pill-btn ${subMode === 'read' ? 'active' : ''}`}
            onClick={() => setSubMode('read')}
          >
            <Radio size={15} /> Đọc thẻ NFC
          </button>
          <button
            type="button"
            className={`pill-btn ${subMode === 'write' ? 'active' : ''}`}
            onClick={() => {
              stopScan();
              setSubMode('write');
            }}
          >
            <PenLine size={15} /> Ghi / Cấu hình thẻ
          </button>
        </div>

        {statusMsg && (
          <div className={`alert alert-${statusMsg.type}`} role="alert">
            {statusMsg.type === 'success' ? (
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {subMode === 'read' ? (
          <div>
            <div className="dropzone" style={{ cursor: 'default', marginBottom: 14 }}>
              <Nfc
                size={40}
                color={scanning ? '#047857' : '#1d4ed8'}
                style={{ marginBottom: 8 }}
              />
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {scanning ? 'Đang lắng nghe tín hiệu NFC...' : 'Sẵn sàng đọc thẻ NFC'}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                Hỗ trợ đọc UID thẻ và các bản ghi NDEF (NTAG213/215/216, Mifare Ultralight, thẻ danh thiếp thông minh).
              </p>
            </div>

            <div className="btn-row">
              {!scanning ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!supported}
                  onClick={handleStartScan}
                >
                  <Radio size={16} /> Bắt đầu quét NFC
                </button>
              ) : (
                <button type="button" className="btn btn-danger-soft" onClick={stopScan}>
                  <Square size={15} /> Dừng quét
                </button>
              )}

              <button
                type="button"
                className="btn btn-soft"
                onClick={() => {
                  const sim = createSimulatedNfcReading();
                  setNfcResult(sim);
                  setStatusMsg({
                    type: 'info',
                    text: 'Đã tải dữ liệu mô phỏng thẻ NFC (chế độ kiểm thử).',
                  });
                }}
              >
                <Sparkles size={15} /> Mô phỏng đọc thẻ mẫu
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="field">
              <label htmlFor="nfc-format">Định dạng bản ghi cần ghi</label>
              <select
                id="nfc-format"
                className="select"
                value={writeFormat}
                onChange={(e) => setWriteFormat(e.target.value as NfcWriteFormat)}
              >
                <option value="text">Văn bản thuần (Text)</option>
                <option value="url">Đường dẫn liên kết (URL)</option>
                <option value="json">Dữ liệu cấu hình (JSON)</option>
                <option value="vcard">Danh thiếp liên hệ (vCard)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="nfc-write-content">Nội dung ghi lên thẻ</label>
              <textarea
                id="nfc-write-content"
                className="textarea mono"
                rows={5}
                value={writeContent}
                onChange={(e) => setWriteContent(e.target.value)}
                placeholder="Nhập văn bản, đường dẫn https://..., hoặc JSON cấu hình thẻ..."
              />
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!supported || writing}
                onClick={handleWriteTag}
              >
                <PenLine size={16} /> {writing ? 'Chạm thẻ để ghi...' : 'Ghi lên thẻ NFC'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fillTemplate(writeFormat)}
              >
                Điền mẫu nhanh
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right column: NFC Result */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Dữ liệu thẻ NFC</h2>
            <p className="card-desc">Chi tiết mã UID và các bản ghi giải mã được từ thẻ.</p>
          </div>
          {nfcResult && (
            <span className={`badge ${nfcResult.simulated ? 'badge-amber' : 'badge-green'}`}>
              {nfcResult.simulated ? 'Dữ liệu mẫu' : `${nfcResult.recordCount} bản ghi`}
            </span>
          )}
        </div>

        {!nfcResult ? (
          <div className="empty-state">
            <Nfc size={40} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có thẻ NFC nào được đọc</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Bấm &ldquo;Bắt đầu quét NFC&rdquo; trên điện thoại Android hoặc bấm &ldquo;Mô phỏng đọc thẻ mẫu&rdquo; để xem trước.
            </p>
          </div>
        ) : (
          <div>
            <div className="cccd-card">
              <div className="kv-grid">
                <div className="kv-item full">
                  <div className="kv-label">Mã định danh thẻ (UID / Serial)</div>
                  <div className="kv-value mono" style={{ fontSize: 17 }}>
                    {nfcResult.uid}
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Loại dữ liệu</div>
                  <div className="kv-value">{nfcResult.typeSummary}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Số bản ghi NDEF</div>
                  <div className="kv-value">{nfcResult.recordCount}</div>
                </div>
              </div>
              <pre className="code-block mono">{nfcResult.payloadSummary}</pre>
            </div>

            <div className="field">
              <label htmlFor="nfc-note">Ghi chú cho thẻ NFC (tùy chọn)</label>
              <input
                id="nfc-note"
                type="text"
                className="input"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Thẻ cửa tầng 3, thẻ tài sản thiết bị #12..."
              />
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={async () => {
                  const ok = await onSaveNfc(
                    nfcResult,
                    subMode === 'write' ? 'NFC_WRITE' : 'NFC_READ',
                    note
                  );
                  if (ok) setNote('');
                }}
              >
                <Save size={16} /> {saving ? 'Đang lưu...' : 'Lưu vào hồ sơ'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigator.clipboard.writeText(nfcResult.rawContent)}
              >
                <ClipboardCopy size={16} /> Sao chép JSON
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
