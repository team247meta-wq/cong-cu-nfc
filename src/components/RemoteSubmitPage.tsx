import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { ParsedCccdData } from '../types';
import { CccdScannerTab } from './CccdScannerTab';

interface RemoteSubmitPageProps {
  sessionId: string;
  token: string;
}

interface SessionPublicInfo {
  valid: boolean;
  title: string;
  status: string;
  remaining: number;
  expiresAt: string | null;
}

export const RemoteSubmitPage: React.FC<RemoteSubmitPageProps> = ({
  sessionId,
  token,
}) => {
  const [loading, setLoading] = useState(true);
  const [sessionInfo, setSessionInfo] = useState<SessionPublicInfo | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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

  const handleRemoteSubmit = async (data: ParsedCccdData, note: string): Promise<boolean> => {
    setSubmitting(true);
    setError('');
    try {
      const resp = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          data: {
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
          },
        }),
      });
      const resData = await resp.json();
      if (!resp.ok) {
        setError(resData.error || 'Không thể gửi thông tin.');
        return false;
      }
      setSubmitted(true);
      return true;
    } catch {
      setError('Lỗi kết nối khi gửi thông tin. Vui lòng thử lại.');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="remote-shell">
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="brand">
          <div className="brand-icon">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="brand-title">Gửi thông tin CCCD từ xa</h1>
            <p className="brand-sub">
              {sessionInfo?.title || 'Quét mã QR hoặc tải ảnh mặt trước CCCD để gửi thông tin chính xác'}
            </p>
          </div>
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
      ) : submitted ? (
        <div className="card empty-state">
          <CheckCircle2 size={48} color="#047857" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 8px', color: '#0f172a' }}>Đã gửi thông tin thành công!</h2>
          <p style={{ maxWidth: 420, margin: '0 auto', fontSize: 14 }}>
            Thông tin CCCD của bạn đã được chuyển an toàn tới người tạo liên kết. Bạn có thể đóng trang này ngay bây giờ.
          </p>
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
        <CccdScannerTab
          onSaveRecord={handleRemoteSubmit}
          saving={submitting}
          isRemoteMode
          submitLabel="Xác nhận & Gửi thông tin CCCD"
        />
      )}
    </div>
  );
};
