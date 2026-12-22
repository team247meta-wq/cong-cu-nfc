import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Binary,
  CheckCircle2,
  ClipboardCopy,
  Nfc,
  PenLine,
  Radio,
  Repeat,
  Save,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  DEFAULT_PROCESSING_CONFIG,
  type NfcScanResult,
  type ProcessingConfig,
} from '../types';
import {
  createSimulatedNfcReading,
  isWebNfcSupported,
  startWebNfcScan,
  writeWebNfcTag,
  type NfcWriteFormat,
} from '../lib/nfcHelper';
import { triggerScanFeedback } from '../lib/processingPipeline';

type NfcSubMode = 'read' | 'continuous' | 'write' | 'inspect';

interface NfcToolTabProps {
  onSaveNfc: (
    result: NfcScanResult,
    sourceType: 'NFC_READ' | 'NFC_WRITE',
    note: string
  ) => Promise<boolean>;
  saving: boolean;
  config?: ProcessingConfig;
  isRemoteMode?: boolean;
  requireNote?: boolean;
}

export const NfcToolTab: React.FC<NfcToolTabProps> = ({
  onSaveNfc,
  saving,
  config = DEFAULT_PROCESSING_CONFIG,
  isRemoteMode = false,
  requireNote = false,
}) => {
  const supported = isWebNfcSupported();
  const [subMode, setSubMode] = useState<NfcSubMode>(
    config.nfcContinuousMode && !isRemoteMode ? 'continuous' : 'read'
  );
  const [scanning, setScanning] = useState(false);
  const [nfcResult, setNfcResult] = useState<NfcScanResult | null>(null);
  const [continuousQueue, setContinuousQueue] = useState<NfcScanResult[]>([]);
  const [simCounter, setSimCounter] = useState(1);
  const [note, setNote] = useState('');
  const [statusMsg, setStatusMsg] = useState<{
    type: 'info' | 'success' | 'warning' | 'danger';
    text: string;
  } | null>(null);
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

  const handleIncomingTag = async (result: NfcScanResult, isContinuous: boolean) => {
    setNfcResult(result);
    triggerScanFeedback(config.beepOnScan);

    if (isContinuous) {
      setContinuousQueue((prev) => {
        const exists = prev.some((item) => item.uid === result.uid);
        if (exists) {
          setStatusMsg({
            type: 'warning',
            text: `Thẻ UID ${result.uid} đã có trong danh sách quét liên tục.`,
          });
          return prev;
        }
        setStatusMsg({
          type: 'success',
          text: `Đã thêm thẻ UID ${result.uid} vào danh sách liên tục (${prev.length + 1} thẻ).`,
        });
        return [result, ...prev];
      });
    } else {
      setStatusMsg({
        type: 'success',
        text: `Đã đọc thành công thẻ NFC (UID: ${result.uid}).`,
      });
    }

    if (config.autoSaveOnScan && !isRemoteMode) {
      await onSaveNfc(result, 'NFC_READ', note);
    }
  };

  const handleStartScan = async (isContinuous: boolean) => {
    setStatusMsg(null);
    stopScan();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setScanning(true);

    try {
      await startWebNfcScan(
        ctrl.signal,
        (result) => {
          void handleIncomingTag(result, isContinuous);
        },
        (errText) => {
          setStatusMsg({ type: 'danger', text: errText });
        }
      );
      setStatusMsg({
        type: 'info',
        text: isContinuous
          ? 'Đang bật Quét liên tục... Chạm từng thẻ NFC vào mặt lưng máy để tự gom danh sách.'
          : 'Đang chờ chạm thẻ... Hãy áp mặt lưng điện thoại sát vào thẻ NFC.',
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
      triggerScanFeedback(config.beepOnScan);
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
    if (fmt === 'url') setWriteContent('https://cong-cu-nfc.cloud.run');
    if (fmt === 'json') {
      setWriteContent(
        JSON.stringify({ id: 'TAG-001', owner: 'Nguyễn Văn A', role: 'Member' }, null, 2)
      );
    }
    if (fmt === 'wifi') {
      setWriteContent('WIFI:T:WPA;S:TenWifiVanPhong;P:MatKhau12345;;');
    }
    if (fmt === 'vcard') {
      setWriteContent(
        'BEGIN:VCARD\nVERSION:3.0\nFN:Nguyen Van A\nTEL:+84901234567\nEMAIL:van.a@example.com\nEND:VCARD'
      );
    }
  };

  const handleSaveCurrent = async () => {
    if (!nfcResult) return;
    if (requireNote && !note.trim()) {
      setStatusMsg({
        type: 'danger',
        text: 'Phiên này yêu cầu nhập ghi chú hoặc số điện thoại trước khi gửi.',
      });
      return;
    }
    const ok = await onSaveNfc(
      nfcResult,
      subMode === 'write' ? 'NFC_WRITE' : 'NFC_READ',
      note
    );
    if (ok && !isRemoteMode) setNote('');
  };

  const handleSaveAllContinuous = async () => {
    let saved = 0;
    for (const item of continuousQueue) {
      const ok = await onSaveNfc(item, 'NFC_READ', note);
      if (ok) saved++;
    }
    if (saved > 0) {
      setStatusMsg({
        type: 'success',
        text: `Đã lưu ${saved}/${continuousQueue.length} thẻ NFC vào hồ sơ.`,
      });
      setContinuousQueue([]);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Nfc size={19} /> {isRemoteMode ? 'Chạm thẻ NFC & Gửi từ xa' : 'Công cụ Đọc & Ghi NFC'}
            </h2>
            <p className="card-desc">
              Đọc đơn lẻ, đọc liên tục nhiều thẻ, phân tích mã Hex/Raw và ghi cấu hình NDEF.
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
              <strong>Thiết bị hiện tại chưa bật Web NFC.</strong> Chạm thẻ trực tiếp trên trình duyệt hỗ trợ trên{' '}
              <strong>Chrome Android (HTTPS)</strong>. Bạn có thể bấm <em>Mô phỏng đọc thẻ</em> để kiểm thử luồng xử lý.
            </div>
          </div>
        )}

        <div className="pill-group">
          <button
            type="button"
            className={`pill-btn ${subMode === 'read' ? 'active' : ''}`}
            onClick={() => {
              stopScan();
              setSubMode('read');
            }}
          >
            <Radio size={14} /> Đọc đơn lẻ
          </button>
          {!isRemoteMode && (
            <>
              <button
                type="button"
                className={`pill-btn ${subMode === 'continuous' ? 'active' : ''}`}
                onClick={() => {
                  stopScan();
                  setSubMode('continuous');
                }}
              >
                <Repeat size={14} /> Đọc liên tục
              </button>
              <button
                type="button"
                className={`pill-btn ${subMode === 'write' ? 'active' : ''}`}
                onClick={() => {
                  stopScan();
                  setSubMode('write');
                }}
              >
                <PenLine size={14} /> Ghi / Cấu hình
              </button>
            </>
          )}
          <button
            type="button"
            className={`pill-btn ${subMode === 'inspect' ? 'active' : ''}`}
            onClick={() => {
              stopScan();
              setSubMode('inspect');
            }}
          >
            <Binary size={14} /> Phân tích Hex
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

        {(subMode === 'read' || subMode === 'continuous') && (
          <div>
            <div className="dropzone" style={{ cursor: 'default', marginBottom: 14 }}>
              <Nfc
                size={40}
                color={scanning ? '#047857' : '#1d4ed8'}
                style={{ marginBottom: 8 }}
              />
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {scanning
                  ? subMode === 'continuous'
                    ? 'Đang quét liên tục — chạm từng thẻ vào mặt lưng máy...'
                    : 'Đang lắng nghe tín hiệu NFC...'
                  : subMode === 'continuous'
                    ? 'Chế độ đọc liên tục nhiều thẻ NFC (tự lọc trùng UID)'
                    : 'Sẵn sàng đọc thẻ NFC'}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                Hỗ trợ đọc UID thẻ và các bản ghi NDEF (NTAG213/215/216, Mifare Ultralight, thẻ cấu hình).
              </p>
            </div>

            <div className="btn-row">
              {!scanning ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!supported}
                  onClick={() => handleStartScan(subMode === 'continuous')}
                >
                  <Radio size={16} />{' '}
                  {subMode === 'continuous' ? 'Bắt đầu quét liên tục' : 'Bắt đầu quét NFC'}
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
                  const sim = createSimulatedNfcReading(simCounter);
                  setSimCounter((c) => c + 1);
                  void handleIncomingTag(sim, subMode === 'continuous');
                }}
              >
                <Sparkles size={15} /> Mô phỏng đọc thẻ mẫu
              </button>
            </div>

            {subMode === 'continuous' && continuousQueue.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="batch-list">
                  {continuousQueue.map((item) => (
                    <div
                      key={item.uid}
                      className="batch-item"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setNfcResult(item)}
                    >
                      <div>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {item.uid}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{item.typeSummary}</div>
                      </div>
                      <span className="badge badge-blue">{item.recordCount} rec</span>
                    </div>
                  ))}
                </div>
                <div className="btn-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving}
                    onClick={handleSaveAllContinuous}
                  >
                    <Save size={14} /> Lưu tất cả {continuousQueue.length} thẻ
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setContinuousQueue([])}
                  >
                    Xóa hàng đợi
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {subMode === 'write' && (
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
                <option value="wifi">Cấu hình mạng Wi-Fi</option>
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
                placeholder="Nhập văn bản, đường dẫn https://..., JSON hoặc chuỗi Wi-Fi..."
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

        {subMode === 'inspect' && (
          <div>
            {!nfcResult ? (
              <div className="empty-state">
                <Binary size={34} style={{ opacity: 0.35, marginBottom: 8 }} />
                <div>Hãy đọc 1 thẻ NFC (hoặc bấm mô phỏng) để xem cấu trúc từng bản ghi NDEF &amp; mã Hex.</div>
              </div>
            ) : (
              <div className="record-list">
                {nfcResult.records.map((rec, i) => (
                  <div key={i} className="record-item">
                    <div className="record-head">
                      <strong>Bản ghi #{i + 1}: {rec.mediaType || rec.recordType}</strong>
                      <span className="badge badge-slate">{rec.encoding || 'utf-8'}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>Mã Hex:</div>
                    <pre className="code-block mono">{rec.hexPreview || '(trống)'}</pre>
                  </div>
                ))}
              </div>
            )}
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
              <label htmlFor="nfc-note">
                {requireNote ? 'Ghi chú / SĐT người gửi (bắt buộc)' : 'Ghi chú cho thẻ NFC (tùy chọn)'}
              </label>
              <input
                id="nfc-note"
                type="text"
                className="input"
                maxLength={500}
                required={requireNote}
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
                onClick={handleSaveCurrent}
              >
                {isRemoteMode ? <Send size={16} /> : <Save size={16} />}
                {saving
                  ? 'Đang xử lý...'
                  : isRemoteMode
                    ? 'Gửi dữ liệu NFC về máy chủ'
                    : 'Lưu vào hồ sơ'}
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
