import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCopy,
  FileImage,
  FileText,
  QrCode,
  Save,
  Send,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { ParsedCccdData } from '../types';
import {
  decodeQrFromImageFile,
  formatRecordAsText,
  parseCccdMrz,
  parseCccdQr,
  SAMPLE_CCCD_MRZ,
  SAMPLE_CCCD_QR,
} from '../lib/cccdParser';

type ScanMode = 'upload' | 'camera' | 'mrz' | 'paste';

interface CccdScannerTabProps {
  onSaveRecord: (data: ParsedCccdData, note: string) => Promise<boolean>;
  saving: boolean;
  submitLabel?: string;
  isRemoteMode?: boolean;
}

export const CccdScannerTab: React.FC<CccdScannerTabProps> = ({
  onSaveRecord,
  saving,
  submitLabel,
  isRemoteMode = false,
}) => {
  const [mode, setMode] = useState<ScanMode>('upload');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mrzInput, setMrzInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [parsed, setParsed] = useState<ParsedCccdData | null>(null);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'camera') {
      stopCamera();
    }
  }, [mode]);

  const applyQrString = (raw: string, originLabel: string) => {
    const result = parseCccdQr(raw);
    if (result) {
      setParsed(result);
      setFeedback({
        type: 'success',
        text: `Đã đọc thành công thông tin CCCD từ ${originLabel}.`,
      });
      return true;
    }
    setFeedback({
      type: 'warning',
      text: `Đã quét được mã QR nhưng không đúng định dạng CCCD chuẩn. Nội dung gốc: ${raw.slice(0, 120)}`,
    });
    return false;
  };

  const startCamera = async () => {
    setCameraError('');
    setFeedback(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ truy cập camera. Hãy dùng mục "Tải ảnh CCCD".');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code?.data) {
                stopCamera();
                applyQrString(code.data, 'camera trực tiếp');
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setCameraError(
        'Không thể mở camera (có thể do chưa cấp quyền camera). Bạn có thể chuyển sang mục "Tải ảnh CCCD" để chụp hoặc chọn ảnh có sẵn.'
      );
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setImageProcessing(true);

    if (imagePreview) URL.revokeObjectURL(imagePreview);
    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);

    try {
      const rawQr = await decodeQrFromImageFile(file);
      if (rawQr) {
        applyQrString(rawQr, 'ảnh chụp CCCD');
      } else {
        setFeedback({
          type: 'warning',
          text: 'Chưa nhận diện được mã QR trên ảnh. Mẹo: Chụp cận cảnh hơn vào góc trên bên phải mặt trước CCCD (đủ sáng, không bị lóa đèn) hoặc dùng chế độ "Giải mã MRZ mặt sau".',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Lỗi xử lý hình ảnh.',
      });
    } finally {
      setImageProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParseMrz = () => {
    setFeedback(null);
    const res = parseCccdMrz(mrzInput);
    if (!res) {
      setFeedback({
        type: 'danger',
        text: 'Dòng MRZ chưa đúng chuẩn 3 dòng (bắt đầu bằng IDVNM...). Vui lòng kiểm tra lại.',
      });
      return;
    }
    setParsed(res);
    setFeedback({
      type: res.mrzCheckValid ? 'success' : 'warning',
      text: res.mrzCheckValid
        ? 'Đã giải mã dòng MRZ mặt sau CCCD thành công (chữ số kiểm tra hợp lệ).'
        : 'Đã giải mã MRZ nhưng chữ số kiểm tra có sai lệch nhỏ — vui lòng đối chiếu lại ký tự nhập.',
    });
  };

  const handleParsePaste = () => {
    setFeedback(null);
    applyQrString(pasteInput, 'chuỗi QR đã dán');
  };

  const handleCopyText = async () => {
    if (!parsed) return;
    await navigator.clipboard.writeText(formatRecordAsText({ ...parsed, note }));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async () => {
    if (!parsed) return;
    const ok = await onSaveRecord(parsed, note);
    if (ok && !isRemoteMode) {
      setNote('');
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <QrCode size={19} /> Đọc thông tin CCCD
            </h2>
            <p className="card-desc">
              Chọn tải ảnh CCCD, quét camera trực tiếp hoặc giải mã dòng MRZ mặt sau.
            </p>
          </div>
          {!isRemoteMode && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => {
                setPasteInput(SAMPLE_CCCD_QR);
                applyQrString(SAMPLE_CCCD_QR, 'dữ liệu CCCD mẫu');
              }}
            >
              <Sparkles size={14} /> Dùng thử mẫu
            </button>
          )}
        </div>

        <div className="pill-group" role="tablist" aria-label="Phương thức đọc CCCD">
          <button
            type="button"
            className={`pill-btn ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => setMode('upload')}
          >
            <FileImage size={15} /> Tải ảnh CCCD
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'camera' ? 'active' : ''}`}
            onClick={() => setMode('camera')}
          >
            <Camera size={15} /> Quét Camera
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'mrz' ? 'active' : ''}`}
            onClick={() => setMode('mrz')}
          >
            <FileText size={15} /> MRZ mặt sau
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'paste' ? 'active' : ''}`}
            onClick={() => setMode('paste')}
          >
            <QrCode size={15} /> Dán chuỗi QR
          </button>
        </div>

        {feedback && (
          <div
            className={`alert alert-${feedback.type}`}
            role="alert"
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {mode === 'upload' && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              style={{ display: 'none' }}
              id="cccd-image-upload"
            />
            <label htmlFor="cccd-image-upload" className="dropzone" style={{ display: 'block' }}>
              <FileImage size={34} color="#1d4ed8" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {imageProcessing ? 'Đang quét & giải mã mã QR trên ảnh...' : 'Chọn hoặc chụp ảnh mặt trước CCCD'}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                Hệ thống tự động quét đa vùng (ưu tiên góc phải trên thẻ CCCD) và xử lý hoàn toàn trên thiết bị của bạn.
              </p>
            </label>
            {imagePreview && (
              <div style={{ marginTop: 14 }}>
                <img
                  src={imagePreview}
                  alt="Ảnh CCCD đã chọn"
                  style={{
                    width: '100%',
                    maxHeight: 220,
                    objectFit: 'contain',
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                  }}
                />
              </div>
            )}
          </div>
        )}

        {mode === 'camera' && (
          <div>
            {cameraError && (
              <div className="alert alert-danger" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{cameraError}</span>
              </div>
            )}
            <div className="camera-box">
              {cameraActive ? (
                <>
                  <video ref={videoRef} className="camera-video" playsInline muted />
                  <div className="camera-reticle" />
                </>
              ) : (
                <div className="camera-placeholder">
                  <Camera size={34} style={{ marginBottom: 8, opacity: 0.7 }} />
                  <div>Bấm nút bên dưới và đưa mã QR góc trên bên phải CCCD vào khung hình</div>
                </div>
              )}
              <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>
            <div className="btn-row">
              {!cameraActive ? (
                <button type="button" className="btn btn-primary" onClick={startCamera}>
                  <Camera size={16} /> Bắt đầu quét Camera
                </button>
              ) : (
                <button type="button" className="btn btn-danger-soft" onClick={stopCamera}>
                  <CameraOff size={16} /> Tắt Camera
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'mrz' && (
          <div>
            <div className="field">
              <label htmlFor="mrz-textarea">Nhập 3 dòng mã MRZ ở mặt sau CCCD</label>
              <textarea
                id="mrz-textarea"
                className="textarea mono"
                rows={4}
                value={mrzInput}
                onChange={(e) => setMrzInput(e.target.value)}
                placeholder={'IDVNM0950012342079095001234<<<\n9508153M3508154VNM<<<<<<<<<<<8\nNGUYEN<<VAN<AN<<<<<<<<<<<<<<<<'}
              />
            </div>
            <div className="btn-row">
              <button type="button" className="btn btn-primary" onClick={handleParseMrz}>
                Giải mã MRZ
              </button>
              {!isRemoteMode && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setMrzInput(SAMPLE_CCCD_MRZ);
                    const res = parseCccdMrz(SAMPLE_CCCD_MRZ);
                    if (res) {
                      setParsed(res);
                      setFeedback({ type: 'success', text: 'Đã nạp và giải mã MRZ mẫu.' });
                    }
                  }}
                >
                  Nạp MRZ mẫu
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'paste' && (
          <div>
            <div className="field">
              <label htmlFor="qr-paste">Dán chuỗi dữ liệu QR CCCD (phân tách bằng dấu |)</label>
              <textarea
                id="qr-paste"
                className="textarea mono"
                rows={3}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="079095001234|025123456|NGUYỄN VĂN AN|15081995|Nam|123 Nguyễn Huệ...|10052021"
              />
            </div>
            <button type="button" className="btn btn-primary" onClick={handleParsePaste}>
              Phân tích chuỗi QR
            </button>
          </div>
        )}
      </div>

      {/* Right column: Decoded Card & Save */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Kết quả trích xuất</h2>
            <p className="card-desc">Kiểm tra lại thông tin trước khi lưu hoặc gửi đi.</p>
          </div>
          {parsed && (
            <span className="badge badge-green">
              <CheckCircle2 size={13} /> {parsed.sourceType === 'CCCD_MRZ' ? 'MRZ' : 'QR CCCD'}
            </span>
          )}
        </div>

        {!parsed ? (
          <div className="empty-state">
            <QrCode size={40} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có dữ liệu CCCD</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Hãy chọn ảnh chụp mặt trước CCCD, bật camera quét mã QR, hoặc nhập 3 dòng MRZ ở khung bên trái.
            </p>
          </div>
        ) : (
          <div>
            <div className="cccd-card">
              <div className="cccd-card-top">
                <span className="cccd-country">Cộng hòa Xã hội Chủ nghĩa Việt Nam</span>
                {parsed.provinceHint && (
                  <span className="badge badge-blue">Mã tỉnh: {parsed.provinceHint}</span>
                )}
              </div>

              <div className="kv-label">Số CCCD / Định danh cá nhân</div>
              <div className="cccd-number mono">{parsed.cccdNumber || '—'}</div>

              <div className="kv-grid">
                <div className="kv-item full">
                  <div className="kv-label">Họ và tên</div>
                  <div className="kv-value">{parsed.fullName || '—'}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Ngày sinh</div>
                  <div className="kv-value">{parsed.dateOfBirth || '—'}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Giới tính</div>
                  <div className="kv-value">{parsed.gender || '—'}</div>
                </div>
                {parsed.oldIdNumber && (
                  <div className="kv-item">
                    <div className="kv-label">Số CMND cũ</div>
                    <div className="kv-value mono">{parsed.oldIdNumber}</div>
                  </div>
                )}
                {parsed.issueDate && (
                  <div className="kv-item">
                    <div className="kv-label">Ngày cấp</div>
                    <div className="kv-value">{parsed.issueDate}</div>
                  </div>
                )}
                {parsed.expiryDate && (
                  <div className="kv-item">
                    <div className="kv-label">Có giá trị đến</div>
                    <div className="kv-value">{parsed.expiryDate}</div>
                  </div>
                )}
                {parsed.address && (
                  <div className="kv-item full">
                    <div className="kv-label">Nơi thường trú</div>
                    <div className="kv-value">{parsed.address}</div>
                  </div>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="cccd-note">Ghi chú kèm theo (tùy chọn)</label>
              <input
                id="cccd-note"
                type="text"
                className="input"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Hồ sơ hợp đồng tháng 12, số điện thoại liên hệ..."
              />
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={handleSubmit}
              >
                {isRemoteMode ? <Send size={16} /> : <Save size={16} />}
                {saving
                  ? 'Đang xử lý...'
                  : submitLabel || (isRemoteMode ? 'Xác nhận & Gửi thông tin' : 'Lưu vào hồ sơ')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleCopyText}>
                <ClipboardCopy size={16} /> {copied ? 'Đã sao chép!' : 'Sao chép chữ'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
