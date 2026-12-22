import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCopy,
  FileImage,
  FileText,
  Images,
  Layers,
  PenSquare,
  QrCode,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_PROCESSING_CONFIG,
  type ParsedCccdData,
  type ProcessingConfig,
} from '../types';
import {
  decodeQrFromImageFile,
  formatRecordAsText,
  parseCccdMrz,
  parseCccdQr,
  SAMPLE_CCCD_MRZ,
  SAMPLE_CCCD_QR,
} from '../lib/cccdParser';
import {
  analyzeCccdStructure,
  combineFrontAndBackCccd,
  processCccdWithConfig,
  triggerScanFeedback,
} from '../lib/processingPipeline';

export type CccdScanMode =
  | 'upload'
  | 'batch'
  | 'dual'
  | 'camera'
  | 'mrz'
  | 'paste'
  | 'manual';

interface BatchItemResult {
  fileName: string;
  ok: boolean;
  data?: ParsedCccdData;
  error?: string;
}

interface CccdScannerTabProps {
  onSaveRecord: (data: ParsedCccdData, note: string) => Promise<boolean>;
  onSaveBatch?: (items: ParsedCccdData[], note: string) => Promise<number>;
  saving: boolean;
  config?: ProcessingConfig;
  submitLabel?: string;
  isRemoteMode?: boolean;
  initialMode?: CccdScanMode;
  requireNote?: boolean;
}

export const CccdScannerTab: React.FC<CccdScannerTabProps> = ({
  onSaveRecord,
  onSaveBatch,
  saving,
  config = DEFAULT_PROCESSING_CONFIG,
  submitLabel,
  isRemoteMode = false,
  initialMode = 'upload',
  requireNote = false,
}) => {
  const [mode, setMode] = useState<CccdScanMode>(initialMode);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mrzInput, setMrzInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [parsed, setParsed] = useState<ParsedCccdData | null>(null);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'danger' | 'info';
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Batch mode state
  const [batchResults, setBatchResults] = useState<BatchItemResult[]>([]);
  const [batchProgress, setBatchProgress] = useState<string>('');

  // Dual-side (QR + MRZ) mode state
  const [dualFront, setDualFront] = useState<ParsedCccdData | null>(null);
  const [dualMrzText, setDualMrzText] = useState('');

  // Manual verify mode state
  const [manualForm, setManualForm] = useState({
    cccdNumber: '',
    oldIdNumber: '',
    fullName: '',
    dateOfBirth: '',
    gender: 'Nam',
    address: '',
    issueDate: '',
    expiryDate: '',
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const dualFileInputRef = useRef<HTMLInputElement | null>(null);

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
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (mode !== 'camera') stopCamera();
  }, [mode]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const finalizeParsedResult = async (rawParsed: ParsedCccdData, originLabel: string) => {
    const processed = processCccdWithConfig(rawParsed, config);
    setParsed(processed);
    triggerScanFeedback(config.beepOnScan);

    const hasWarnings = (processed.structureWarnings?.length || 0) > 0;
    setFeedback({
      type: hasWarnings ? 'warning' : 'success',
      text: hasWarnings
        ? `Đã đọc từ ${originLabel}, nhưng phát hiện cảnh báo kiểm tra cấu trúc CCCD bên phải.`
        : `Đã đọc & chuẩn hóa thành công thông tin CCCD từ ${originLabel}.`,
    });

    if (config.autoSaveOnScan && !isRemoteMode) {
      await onSaveRecord(processed, note);
    }
  };

  const applyQrString = async (raw: string, originLabel: string) => {
    const result = parseCccdQr(raw);
    if (result) {
      await finalizeParsedResult(result, originLabel);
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
                void applyQrString(code.data, 'camera trực tiếp');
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
        'Không thể mở camera (có thể do chưa cấp quyền camera). Bạn có thể chuyển sang mục "Tải ảnh CCCD".'
      );
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setImageProcessing(true);

    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(URL.createObjectURL(file));

    try {
      const rawQr = await decodeQrFromImageFile(file, config.qrDecodeProfile);
      if (rawQr) {
        await applyQrString(rawQr, `ảnh CCCD (mức ${config.qrDecodeProfile})`);
      } else {
        setFeedback({
          type: 'warning',
          text: 'Chưa nhận diện được mã QR trên ảnh. Mẹo: Bật mức giải mã "Chuyên sâu" trong Cấu hình xử lý, chụp gần góc phải trên thẻ hơn, hoặc dùng mục "MRZ mặt sau".',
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

  const handleBatchImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setFeedback(null);
    setBatchResults([]);
    const results: BatchItemResult[] = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setBatchProgress(`Đang xử lý ảnh ${i + 1}/${files.length}: ${f.name}...`);
      try {
        const rawQr = await decodeQrFromImageFile(f, config.qrDecodeProfile);
        if (!rawQr) {
          results.push({ fileName: f.name, ok: false, error: 'Không tìm thấy mã QR' });
          continue;
        }
        const parsedQr = parseCccdQr(rawQr);
        if (!parsedQr) {
          results.push({ fileName: f.name, ok: false, error: 'QR không đúng định dạng CCCD' });
          continue;
        }
        results.push({
          fileName: f.name,
          ok: true,
          data: processCccdWithConfig(parsedQr, config),
        });
      } catch {
        results.push({ fileName: f.name, ok: false, error: 'Lỗi đọc tệp ảnh' });
      }
      setBatchResults([...results]);
    }

    setBatchProgress('');
    const successCount = results.filter((r) => r.ok).length;
    if (successCount > 0) {
      triggerScanFeedback(config.beepOnScan);
      const firstOk = results.find((r) => r.ok && r.data)?.data;
      if (firstOk) setParsed(firstOk);
    }
    setFeedback({
      type: successCount > 0 ? 'success' : 'warning',
      text: `Hoàn tất xử lý hàng loạt: đọc thành công ${successCount}/${files.length} ảnh CCCD.`,
    });
    if (batchInputRef.current) batchInputRef.current.value = '';
  };

  const handleDualFrontFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageProcessing(true);
    setFeedback(null);
    try {
      const rawQr = await decodeQrFromImageFile(file, config.qrDecodeProfile);
      const parsedFront = rawQr ? parseCccdQr(rawQr) : null;
      if (!parsedFront) {
        setFeedback({
          type: 'warning',
          text: 'Chưa đọc được QR mặt trước trên ảnh. Hãy thử chụp rõ góc phải trên thẻ.',
        });
      } else {
        const processed = processCccdWithConfig(parsedFront, config);
        setDualFront(processed);
        setFeedback({
          type: 'info',
          text: `Đã xong Mặt trước (${processed.fullName}). Tiếp tục nhập 3 dòng MRZ mặt sau rồi bấm Gộp 2 mặt.`,
        });
      }
    } finally {
      setImageProcessing(false);
      if (dualFileInputRef.current) dualFileInputRef.current.value = '';
    }
  };

  const handleCombineDual = async () => {
    setFeedback(null);
    const back = parseCccdMrz(dualMrzText);
    if (!dualFront && !back) {
      setFeedback({
        type: 'danger',
        text: 'Vui lòng nạp ít nhất ảnh QR mặt trước và 3 dòng MRZ mặt sau.',
      });
      return;
    }
    if (!dualFront && back) {
      await finalizeParsedResult(back, 'MRZ mặt sau');
      return;
    }
    if (dualFront && !back) {
      setFeedback({
        type: 'warning',
        text: 'Dòng MRZ mặt sau chưa hợp lệ. Kiểm tra lại 3 dòng bắt đầu bằng IDVNM...',
      });
      return;
    }
    const { combined, crossWarnings } = combineFrontAndBackCccd(dualFront!, back!, config);
    setParsed(combined);
    triggerScanFeedback(config.beepOnScan);
    setFeedback({
      type: crossWarnings.length > 0 ? 'warning' : 'success',
      text:
        crossWarnings.length > 0
          ? 'Đã gộp 2 mặt CCCD nhưng phát hiện thông tin không khớp giữa mặt trước & mặt sau!'
          : 'Đã gộp 2 mặt CCCD thành công — Số CCCD, Ngày sinh & Giới tính khớp hoàn toàn!',
    });
    if (config.autoSaveOnScan && !isRemoteMode) {
      await onSaveRecord(combined, note);
    }
  };

  const handleParseMrz = async () => {
    setFeedback(null);
    const res = parseCccdMrz(mrzInput);
    if (!res) {
      setFeedback({
        type: 'danger',
        text: 'Dòng MRZ chưa đúng chuẩn 3 dòng (bắt đầu bằng IDVNM...). Vui lòng kiểm tra lại.',
      });
      return;
    }
    await finalizeParsedResult(res, 'MRZ mặt sau');
  };

  const handleManualApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.cccdNumber.trim() && !manualForm.fullName.trim()) {
      setFeedback({ type: 'danger', text: 'Vui lòng nhập ít nhất Số CCCD hoặc Họ và tên.' });
      return;
    }
    const manualParsed: ParsedCccdData = {
      sourceType: 'CCCD_MANUAL',
      cccdNumber: manualForm.cccdNumber.trim(),
      oldIdNumber: manualForm.oldIdNumber.trim(),
      fullName: manualForm.fullName.trim(),
      dateOfBirth: manualForm.dateOfBirth.trim(),
      gender: manualForm.gender,
      address: manualForm.address.trim(),
      issueDate: manualForm.issueDate.trim(),
      expiryDate: manualForm.expiryDate.trim(),
      nationality: 'Việt Nam',
      rawContent: JSON.stringify(manualForm),
    };
    await finalizeParsedResult(manualParsed, 'nhập thủ công & xác thực');
  };

  const manualCheck = analyzeCccdStructure(
    manualForm.cccdNumber,
    manualForm.dateOfBirth,
    manualForm.gender
  );

  const handleCopyText = async () => {
    if (!parsed) return;
    await navigator.clipboard.writeText(formatRecordAsText({ ...parsed, note }));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async () => {
    if (!parsed) return;
    if (requireNote && !note.trim()) {
      setFeedback({
        type: 'danger',
        text: 'Phiên này yêu cầu nhập ghi chú hoặc số điện thoại liên hệ trước khi gửi.',
      });
      return;
    }
    const ok = await onSaveRecord(parsed, note);
    if (ok && !isRemoteMode) {
      setNote('');
    }
  };

  const successfulBatchItems = batchResults
    .filter((r): r is BatchItemResult & { data: ParsedCccdData } => r.ok && Boolean(r.data))
    .map((r) => r.data);

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <QrCode size={19} /> Đọc thông tin CCCD
            </h2>
            <p className="card-desc">
              Mức giải mã ảnh: <strong>{config.qrDecodeProfile}</strong>
              {config.autoSaveOnScan && !isRemoteMode ? ' • Tự động lưu: Bật' : ''}
            </p>
          </div>
          {!isRemoteMode && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => {
                setPasteInput(SAMPLE_CCCD_QR);
                void applyQrString(SAMPLE_CCCD_QR, 'dữ liệu CCCD mẫu');
              }}
            >
              <Sparkles size={14} /> Dùng thử mẫu
            </button>
          )}
        </div>

        <div className="pill-group" role="tablist" aria-label="Chế độ đọc CCCD">
          <button
            type="button"
            className={`pill-btn ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => setMode('upload')}
          >
            <FileImage size={14} /> Tải ảnh
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'dual' ? 'active' : ''}`}
            onClick={() => setMode('dual')}
          >
            <Layers size={14} /> Gộp 2 mặt
          </button>
          {!isRemoteMode && (
            <button
              type="button"
              className={`pill-btn ${mode === 'batch' ? 'active' : ''}`}
              onClick={() => setMode('batch')}
            >
              <Images size={14} /> Quét hàng loạt
            </button>
          )}
          <button
            type="button"
            className={`pill-btn ${mode === 'camera' ? 'active' : ''}`}
            onClick={() => setMode('camera')}
          >
            <Camera size={14} /> Camera
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'mrz' ? 'active' : ''}`}
            onClick={() => setMode('mrz')}
          >
            <FileText size={14} /> MRZ
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'paste' ? 'active' : ''}`}
            onClick={() => setMode('paste')}
          >
            <QrCode size={14} /> Dán QR
          </button>
          <button
            type="button"
            className={`pill-btn ${mode === 'manual' ? 'active' : ''}`}
            onClick={() => setMode('manual')}
          >
            <PenSquare size={14} /> Nhập &amp; Kiểm tra
          </button>
        </div>

        {feedback && (
          <div className={`alert alert-${feedback.type}`} role="alert">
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
                {imageProcessing
                  ? 'Đang quét & giải mã mã QR trên ảnh...'
                  : 'Chọn hoặc chụp ảnh mặt trước CCCD'}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                Tự động quét đa vùng theo hồ sơ xử lý &ldquo;{config.qrDecodeProfile}&rdquo; ngay trên thiết bị của bạn.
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

        {mode === 'batch' && (
          <div>
            <input
              ref={batchInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleBatchImages}
              style={{ display: 'none' }}
              id="cccd-batch-upload"
            />
            <label htmlFor="cccd-batch-upload" className="dropzone" style={{ display: 'block' }}>
              <Images size={34} color="#1d4ed8" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {batchProgress || 'Chọn nhiều ảnh mặt trước CCCD cùng lúc (hàng loạt)'}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                Hệ thống tự giải mã từng ảnh, chuẩn hóa tên/địa chỉ và cho phép lưu toàn bộ chỉ bằng 1 nút bấm.
              </p>
            </label>

            {batchResults.length > 0 && (
              <div>
                <div className="batch-list">
                  {batchResults.map((item, idx) => (
                    <div
                      key={`${item.fileName}-${idx}`}
                      className="batch-item"
                      style={{ cursor: item.data ? 'pointer' : 'default' }}
                      onClick={() => item.data && setParsed(item.data)}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>
                          {item.data ? `${item.data.fullName} (${item.data.cccdNumber})` : item.fileName}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {item.ok ? item.fileName : item.error}
                        </div>
                      </div>
                      <span className={`badge ${item.ok ? 'badge-green' : 'badge-amber'}`}>
                        {item.ok ? 'OK' : 'Lỗi'}
                      </span>
                    </div>
                  ))}
                </div>

                {onSaveBatch && successfulBatchItems.length > 0 && (
                  <div className="btn-row" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={saving}
                      onClick={async () => {
                        const savedCount = await onSaveBatch(successfulBatchItems, note);
                        if (savedCount > 0) {
                          setFeedback({
                            type: 'success',
                            text: `Đã lưu thành công ${savedCount}/${successfulBatchItems.length} hồ sơ CCCD vào danh sách.`,
                          });
                        }
                      }}
                    >
                      <Save size={16} /> Lưu tất cả {successfulBatchItems.length} hồ sơ hợp lệ
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {mode === 'dual' && (
          <div>
            <div className="step-box">
              <div className="step-box-title">
                <span>Bước 1: Mặt trước (QR lấy Địa chỉ &amp; Ngày cấp)</span>
                {dualFront && <span className="badge badge-green">Đã đọc</span>}
              </div>
              <input
                ref={dualFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleDualFrontFile}
                style={{ display: 'none' }}
                id="cccd-dual-front"
              />
              <div className="btn-row">
                <label htmlFor="cccd-dual-front" className="btn btn-secondary btn-sm">
                  <FileImage size={15} /> {imageProcessing ? 'Đang đọc...' : 'Tải ảnh mặt trước'}
                </label>
                {!isRemoteMode && (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => {
                      const f = parseCccdQr(SAMPLE_CCCD_QR);
                      if (f) setDualFront(processCccdWithConfig(f, config));
                      setDualMrzText(SAMPLE_CCCD_MRZ);
                    }}
                  >
                    Nạp mẫu 2 mặt
                  </button>
                )}
              </div>
              {dualFront && (
                <div style={{ fontSize: 12, color: '#334155', marginTop: 8 }}>
                  <strong>{dualFront.fullName}</strong> — CCCD <span className="mono">{dualFront.cccdNumber}</span>
                </div>
              )}
            </div>

            <div className="step-box">
              <div className="step-box-title">
                <span>Bước 2: Mặt sau (3 dòng MRZ lấy Ngày hết hạn &amp; Kiểm tra chéo)</span>
              </div>
              <textarea
                className="textarea mono"
                rows={3}
                value={dualMrzText}
                onChange={(e) => setDualMrzText(e.target.value)}
                placeholder={'IDVNM0950012342079095001234<<<\n9508153M3508154VNM<<<<<<<<<<<8\nNGUYEN<<VAN<AN<<<<<<<<<<<<<<<<'}
              />
            </div>

            <button type="button" className="btn btn-primary" onClick={handleCombineDual}>
              <Layers size={16} /> Gộp 2 mặt &amp; Kiểm tra chéo
            </button>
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
                    if (res) void finalizeParsedResult(res, 'MRZ mẫu');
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void applyQrString(pasteInput, 'chuỗi QR đã dán')}
            >
              Phân tích chuỗi QR
            </button>
          </div>
        )}

        {mode === 'manual' && (
          <form onSubmit={handleManualApply}>
            <div className="kv-grid" style={{ marginBottom: 12 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-cccd">Số CCCD (12 chữ số)</label>
                <input
                  id="m-cccd"
                  className="input mono"
                  maxLength={12}
                  value={manualForm.cccdNumber}
                  onChange={(e) => setManualForm({ ...manualForm, cccdNumber: e.target.value })}
                  placeholder="079095001234"
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-name">Họ và tên</label>
                <input
                  id="m-name"
                  className="input"
                  value={manualForm.fullName}
                  onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
                  placeholder="Nguyễn Văn An"
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-dob">Ngày sinh (DD/MM/YYYY)</label>
                <input
                  id="m-dob"
                  className="input"
                  value={manualForm.dateOfBirth}
                  onChange={(e) => setManualForm({ ...manualForm, dateOfBirth: e.target.value })}
                  placeholder="15/08/1995"
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-gender">Giới tính</label>
                <select
                  id="m-gender"
                  className="select"
                  value={manualForm.gender}
                  onChange={(e) => setManualForm({ ...manualForm, gender: e.target.value })}
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-issue">Ngày cấp</label>
                <input
                  id="m-issue"
                  className="input"
                  value={manualForm.issueDate}
                  onChange={(e) => setManualForm({ ...manualForm, issueDate: e.target.value })}
                  placeholder="10/05/2021"
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="m-exp">Có giá trị đến</label>
                <input
                  id="m-exp"
                  className="input"
                  value={manualForm.expiryDate}
                  onChange={(e) => setManualForm({ ...manualForm, expiryDate: e.target.value })}
                  placeholder="15/08/2035"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="m-addr">Nơi thường trú</label>
              <input
                id="m-addr"
                className="input"
                value={manualForm.address}
                onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })}
                placeholder="123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"
              />
            </div>

            {manualForm.cccdNumber.length === 12 && (
              <div className={`alert ${manualCheck.isValidFormat ? 'alert-success' : 'alert-warning'}`}>
                <div>
                  <strong>Giải mã cấu trúc 12 số:</strong>{' '}
                  {manualCheck.provinceName || 'Mã tỉnh khác'} • {manualCheck.expectedGender} • Năm sinh{' '}
                  {manualCheck.expectedBirthYear}
                  {manualCheck.warnings.length > 0 && (
                    <div style={{ marginTop: 4 }}>{manualCheck.warnings.join(' ')}</div>
                  )}
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-primary">
              Chuẩn hóa &amp; Đưa sang kết quả
            </button>
          </form>
        )}
      </div>

      {/* Right column: Decoded Card & Save */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Kết quả trích xuất</h2>
            <p className="card-desc">Đã áp dụng bộ chuẩn hóa &amp; kiểm tra chéo theo cấu hình xử lý.</p>
          </div>
          {parsed && (
            <span className="badge badge-green">
              <CheckCircle2 size={13} />{' '}
              {parsed.sourceType === 'CCCD_COMBINED'
                ? 'Gộp 2 mặt'
                : parsed.sourceType === 'CCCD_MRZ'
                  ? 'MRZ'
                  : parsed.sourceType === 'CCCD_MANUAL'
                    ? 'Xác thực tay'
                    : 'QR CCCD'}
            </span>
          )}
        </div>

        {!parsed ? (
          <div className="empty-state">
            <QrCode size={40} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có dữ liệu CCCD</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Chọn một chế độ ở khung bên trái (Tải ảnh, Gộp 2 mặt, Quét hàng loạt, Camera hoặc MRZ).
            </p>
          </div>
        ) : (
          <div>
            {parsed.structureWarnings && parsed.structureWarnings.length > 0 && (
              <div className="alert alert-warning" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>Cảnh báo kiểm tra chéo:</strong>
                  <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                    {parsed.structureWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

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
              <label htmlFor="cccd-note">
                {requireNote
                  ? 'Ghi chú / Số điện thoại liên hệ (bắt buộc)'
                  : 'Ghi chú kèm theo (tùy chọn)'}
              </label>
              <input
                id="cccd-note"
                type="text"
                className="input"
                maxLength={500}
                required={requireNote}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  requireNote
                    ? 'Nhập số điện thoại hoặc ghi chú theo yêu cầu phiên...'
                    : 'Ví dụ: Hồ sơ hợp đồng tháng 12, số điện thoại liên hệ...'
                }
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
