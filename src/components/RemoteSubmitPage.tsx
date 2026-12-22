import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Nfc, QrCode, RotateCw, ShieldCheck } from 'lucide-react';
import type { NfcScanResult, ParsedCccdData, RemoteCaptureMode } from '../types';
import { CccdScannerTab } from './CccdScannerTab';
import { NfcToolTab } from './NfcToolTab';

interface RemoteSubmitPageProps {
  sessionId: string;
  token: string;
}

interface SessionPublicInfo {
  valid: boolean;
  title: string;
  status: string;
  allowedMode: RemoteCaptureMode;
  requireNote: boolean;
  remaining: number;
  expiresAt: string | null;
}

export const RemoteSubmitPage: React.FC<RemoteSubmitPageProps> = ({
  sessionId,
  token,
}) => {
  const [loading, setLoading] = useState(true);
  const [sessionInfo, setSessionInfo] = useState<SessionPublicInfo | null>(null);
  const [remoteTab, setRemoteTab] = useState<'cccd' | 'nfc'>('cccd');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [remainingAfterSubmit, setRemainingAfterSubmit] = useState<number>(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const resp = await fetch(
          `/api/sessions/${encodeURIComponent(sessionId)}/public?token=${encodeURIComponent(token)}`
        );
        const data = await resp.json();
        if (!active) return;
        if (!resp.ok) {
          setError(data.error || 'Liên kết không hợp lệ hoặc đã hết hạn.');
        } else {
          setSessionInfo(data);
          setRemainingAfterSubmit(data.remaining ?? 0);
          if (data.allowedMode === 'nfc_remote') {
            setRemoteTab('nfc');
          }
        }
      } catch {
        if (active) setError('Không thể kết nối đến máy chủ. Vui lòng thử lại.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sessionId, token]);

  const sendPayload = async (dataPayload: Record<string, string>): Promise<boolean> => {
    setSubmitting(true);
    setError('');
    try {
      const resp = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          data: dataPayload,
        }),
      });
      const resData = await resp.json();
      if (!resp.ok) {
        setError(resData.error || 'Không thể gửi thông tin.');
        return false;
      }
      setRemainingAfterSubmit(typeof resData.remaining === 'number' ? resData.remaining : 0);
      setSubmittedMsg(
        resData.skippedDuplicate
          ? resData.message
          : 'Thông tin đã được chuẩn hóa và chuyển an toàn tới người quản lý phiên.'
      );
      return true;
    } catch {
      setError('Lỗi kết nối khi gửi thông tin. Vui lòng thử lại.');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoteCccdSubmit = async (data: ParsedCccdData, note: string): Promise<boolean> => {
    return sendPayload({
      cccdNumber: data.cccdNumber,
      oldIdNumber: data.oldIdNumber,
      fullName: data.fullName,
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
      address: data.address,
      issueDate: data.issueDate,
      expiryDate: data.expiryDate,
      nationality: data.nationality,
      rawContent: data.rawContent,
      note,
    });
  };

  const handleRemoteNfcSubmit = async (
    result: NfcScanResult,
    _sourceType: 'NFC_READ' | 'NFC_WRITE',
    note: string
  ): Promise<boolean> => {
    return sendPayload({
      nfcUid: result.uid,
      nfcType: result.typeSummary,
      nfcPayload: result.payloadSummary,
      rawContent: result.rawContent,
      note,
    });
  };

  const allowedMode = sessionInfo?.allowedMode || 'all';

  return (
    <div className="remote-shell">
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div className="brand">
            <div className="brand-icon">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="brand-title">Gửi thông tin từ xa</h1>
              <p className="brand-sub">
                {sessionInfo?.title || 'Quét CCCD hoặc chạm thẻ NFC để gửi thông tin an toàn'}
              </p>
            </div>
          </div>
          {sessionInfo?.valid && (
            <span className="badge badge-green">Còn {remainingAfterSubmit} lượt</span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card empty-state">Đang kiểm tra liên kết...</div>
      ) : error ? (
        <div className="card">
          <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        </div>
      ) : submittedMsg ? (
        <div className="card empty-state">
          <CheckCircle2 size={48} color="#047857" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 8px', color: '#0f172a' }}>Đã gửi thông tin thành công!</h2>
          <p style={{ maxWidth: 440, margin: '0 auto 16px', fontSize: 14 }}>{submittedMsg}</p>
          {remainingAfterSubmit > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSubmittedMsg(null)}
            >
              <RotateCw size={15} /> Gửi thêm hồ sơ tiếp theo (còn {remainingAfterSubmit} lượt)
            </button>
          )}
        </div>
      ) : !sessionInfo?.valid ? (
        <div className="card">
          <div className="alert alert-warning" role="alert" style={{ marginBottom: 0 }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>
              Liên kết này hiện không còn mở (trạng thái:{' '}
              {sessionInfo?.status === 'expired'
                ? 'đã hết hạn'
                : sessionInfo?.status === 'completed'
                  ? 'đã đủ lượt gửi'
                  : 'đã khóa'}
              ). Vui lòng liên hệ người gửi để nhận liên kết mới.
            </span>
          </div>
        </div>
      ) : (
        <div>
          {allowedMode === 'all' && (
            <div className="pill-group" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className={`pill-btn ${remoteTab === 'cccd' ? 'active' : ''}`}
                onClick={() => setRemoteTab('cccd')}
              >
                <QrCode size={15} /> Quét CCCD (Ảnh / Camera / 2 mặt)
              </button>
              <button
                type="button"
                className={`pill-btn ${remoteTab === 'nfc' ? 'active' : ''}`}
                onClick={() => setRemoteTab('nfc')}
              >
                <Nfc size={15} /> Chạm thẻ NFC
              </button>
            </div>
          )}

          {allowedMode === 'nfc_remote' || (allowedMode === 'all' && remoteTab === 'nfc') ? (
            <NfcToolTab
              onSaveNfc={handleRemoteNfcSubmit}
              saving={submitting}
              isRemoteMode
              requireNote={sessionInfo.requireNote}
            />
          ) : (
            <CccdScannerTab
              onSaveRecord={handleRemoteCccdSubmit}
              saving={submitting}
              isRemoteMode
              requireNote={sessionInfo.requireNote}
              initialMode={allowedMode === 'cccd_full' ? 'dual' : 'upload'}
              submitLabel="Xác nhận & Gửi thông tin CCCD"
            />
          )}
        </div>
      )}
    </div>
  );
};
