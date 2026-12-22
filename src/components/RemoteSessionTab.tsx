import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Link2,
  Lock,
  Plus,
  QrCode,
  Send,
  XCircle,
} from 'lucide-react';
import type { ProcessingConfig, RemoteCaptureMode, RemoteSession } from '../types';

interface RemoteSessionTabProps {
  user: User | null;
  sessions: RemoteSession[];
  config: ProcessingConfig;
  onRequireSignIn: () => Promise<User | null>;
}

interface NewlyCreatedLink {
  sessionId: string;
  submitToken: string;
  title: string;
  allowedMode: RemoteCaptureMode;
  url: string;
  qrDataUrl: string;
  expiresAt: string;
}

const MODE_LABELS: Record<RemoteCaptureMode, string> = {
  all: 'Đa chế độ (CCCD + NFC)',
  cccd_qr: 'CCCD nhanh (Ảnh / QR)',
  cccd_full: 'Gộp 2 mặt (QR + MRZ)',
  nfc_remote: 'Chạm thẻ NFC từ xa',
};

export const RemoteSessionTab: React.FC<RemoteSessionTabProps> = ({
  user,
  sessions,
  config,
  onRequireSignIn,
}) => {
  const [title, setTitle] = useState('');
  const [allowedMode, setAllowedMode] = useState<RemoteCaptureMode>('all');
  const [maxSubmissions, setMaxSubmissions] = useState(config.defaultSessionMaxSub);
  const [expiresInHours, setExpiresInHours] = useState(config.defaultSessionHours);
  const [requireNote, setRequireNote] = useState(false);
  const [creating, setCreating] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [createdLink, setCreatedLink] = useState<NewlyCreatedLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [showApiSnippet, setShowApiSnippet] = useState(false);

  useEffect(() => {
    setMaxSubmissions(config.defaultSessionMaxSub);
    setExpiresInHours(config.defaultSessionHours);
  }, [config.defaultSessionMaxSub, config.defaultSessionHours]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    let activeUser = user;
    if (!activeUser) {
      activeUser = await onRequireSignIn();
      if (!activeUser) return;
    }

    setCreating(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title: title.trim() || 'Thu thập thông tin CCCD từ xa',
          allowedMode,
          maxSubmissions,
          expiresInHours,
          requireNote,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể tạo liên kết thu thập.');
      }

      const shareUrl = `${window.location.origin}/?session=${encodeURIComponent(
        data.sessionId
      )}&token=${encodeURIComponent(data.submitToken)}`;

      const qrDataUrl = await QRCode.toDataURL(shareUrl, {
        width: 220,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      });

      setCreatedLink({
        sessionId: data.sessionId,
        submitToken: data.submitToken,
        title: data.title,
        allowedMode: data.allowedMode || allowedMode,
        url: shareUrl,
        qrDataUrl,
        expiresAt: data.expiresAt,
      });
      setTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo liên kết.');
    } finally {
      setCreating(false);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    if (!user) return;
    setClosingId(sessionId);
    setError('');
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/close`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}));
        throw new Error(d.error || 'Không thể đóng liên kết.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đóng liên kết.');
    } finally {
      setClosingId(null);
    }
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const apiEndpoint = createdLink
    ? `${window.location.origin}/api/sessions/${createdLink.sessionId}/submit`
    : '';

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Send size={19} /> Trung tâm Xử lý &amp; Thu thập Từ xa
            </h2>
            <p className="card-desc">
              Chọn chế độ quét phù hợp cho đầu xa. Khi dữ liệu gửi về, máy chủ tự động chuẩn hóa &amp; áp dụng quy tắc từ tab Cấu hình xử lý.
            </p>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreateSession}>
          <div className="field">
            <label htmlFor="session-title">Tên phiên / Đối tượng thu thập</label>
            <input
              id="session-title"
              type="text"
              className="input"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Hồ sơ anh Nguyễn Văn A — Quầy giao dịch từ xa"
            />
          </div>

          <div className="field">
            <label htmlFor="session-mode">Chế độ xử lý cho người ở xa</label>
            <select
              id="session-mode"
              className="select"
              value={allowedMode}
              onChange={(e) => setAllowedMode(e.target.value as RemoteCaptureMode)}
            >
              <option value="all">Đa chế độ — Cho phép quét CCCD (Ảnh/QR/2 mặt/MRZ) &amp; chạm NFC</option>
              <option value="cccd_qr">CCCD nhanh — Chỉ tải ảnh hoặc quét QR mặt trước</option>
              <option value="cccd_full">Gộp 2 mặt CCCD — Mặt trước QR + Mặt sau MRZ (lấy đủ ngày hết hạn)</option>
              <option value="nfc_remote">Chạm thẻ NFC từ xa — Dành cho nhân viên/người cầm thẻ Android</option>
            </select>
          </div>

          <div className="kv-grid" style={{ marginBottom: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="session-max">Số lượt gửi tối đa</label>
              <select
                id="session-max"
                className="select"
                value={maxSubmissions}
                onChange={(e) => setMaxSubmissions(Number(e.target.value))}
              >
                <option value={1}>1 lượt (Tự đóng sau khi gửi)</option>
                <option value={3}>3 lượt</option>
                <option value={5}>5 lượt</option>
                <option value={10}>10 lượt</option>
                <option value={20}>20 lượt (Quầy xử lý từ xa)</option>
              </select>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="session-exp">Thời hạn liên kết</label>
              <select
                id="session-exp"
                className="select"
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
              >
                <option value={2}>2 giờ</option>
                <option value={12}>12 giờ</option>
                <option value={24}>24 giờ</option>
                <option value={72}>3 ngày</option>
                <option value={168}>7 ngày</option>
              </select>
            </div>
          </div>

          <label className="toggle-row" style={{ marginBottom: 12 }}>
            <div>
              <div className="toggle-title">Bắt buộc nhập ghi chú / số điện thoại khi gửi</div>
              <div className="toggle-desc">
                Giúp bạn đối chiếu người gửi khi một link cho phép nhiều lượt gửi.
              </div>
            </div>
            <input
              type="checkbox"
              checked={requireNote}
              onChange={(e) => setRequireNote(e.target.checked)}
            />
          </label>

          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Plus size={16} /> {creating ? 'Đang tạo liên kết...' : 'Tạo liên kết xử lý từ xa'}
          </button>
        </form>

        {createdLink && (
          <div style={{ marginTop: 18 }}>
            <div className="alert alert-success">
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Đã tạo liên kết ({MODE_LABELS[createdLink.allowedMode]})!</strong> Sao chép gửi ngay qua Zalo / Messenger — mã bảo mật chỉ hiển thị 1 lần tại đây.
              </div>
            </div>

            <div className="share-link-box">
              <Link2 size={16} color="#1d4ed8" style={{ flexShrink: 0 }} />
              <span className="share-link-text mono">{createdLink.url}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleCopy(createdLink.url)}
              >
                <ClipboardCopy size={14} /> {copied ? 'Đã copy' : 'Sao chép'}
              </button>
            </div>

            <div className="qr-preview">
              <img
                src={createdLink.qrDataUrl}
                alt="Mã QR liên kết thu thập CCCD"
                width={176}
                height={176}
              />
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                <QrCode size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Gửi ảnh QR này để đầu xa mở nhanh bằng điện thoại
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowApiSnippet((v) => !v)}
              >
                <Code2 size={14} />{' '}
                {showApiSnippet ? 'Ẩn cấu hình đẩy API từ thiết bị ngoài' : 'Hiện cấu hình đẩy API (App Android / PC USB)'}
              </button>

              {showApiSnippet && (
                <pre className="code-block mono">
{`POST ${apiEndpoint}
Content-Type: application/json

{
  "token": "${createdLink.submitToken}",
  "data": {
    "cccdNumber": "079095001234",
    "fullName": "NGUYỄN VĂN AN",
    "dateOfBirth": "15/08/1995",
    "gender": "Nam",
    "address": "123 Nguyễn Huệ, TP.HCM",
    "nfcUid": "04:A2:7F:9C:12:4E:80",
    "note": "Đẩy từ đầu đọc tại quầy"
  }
}`}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Active Sessions List */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Lock size={18} /> Các phiên từ xa đang quản lý
            </h2>
            <p className="card-desc">Theo dõi lượt nhận trực tiếp và chủ động khóa link ngay khi xong.</p>
          </div>
          <span className="badge badge-slate">{sessions.length} phiên</span>
        </div>

        {!user ? (
          <div className="empty-state">
            <Lock size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Đăng nhập để xem lịch sử liên kết</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Toàn bộ phiên thu thập từ xa của bạn sẽ hiển thị và tự cập nhật tại đây.
            </p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="empty-state">
            <Send size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có liên kết từ xa nào</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Tạo liên kết đầu tiên ở khung bên trái để người ở xa hoặc đầu đọc từ xa gửi dữ liệu về.
            </p>
          </div>
        ) : (
          <div className="record-list">
            {sessions.map((s) => {
              const expiresDate = s.expiresAt?.toDate ? s.expiresAt.toDate() : null;
              const isExpired = expiresDate ? expiresDate.getTime() < Date.now() : false;
              const statusLabel =
                s.status === 'closed'
                  ? 'Đã khóa'
                  : s.status === 'completed'
                    ? 'Đã đủ lượt'
                    : isExpired
                      ? 'Hết hạn'
                      : 'Đang mở';
              const badgeClass =
                statusLabel === 'Đang mở'
                  ? 'badge-green'
                  : statusLabel === 'Đã đủ lượt'
                    ? 'badge-blue'
                    : 'badge-slate';
              const modeLabel = MODE_LABELS[s.allowedMode || 'all'] || 'Đa chế độ';

              return (
                <div key={s.id} className="record-item">
                  <div className="record-head">
                    <div>
                      <h3 className="record-title">{s.title}</h3>
                      <div className="record-meta">
                        <span className="badge badge-blue" style={{ padding: '1px 7px', fontSize: 11 }}>
                          {modeLabel}
                        </span>
                        <span>
                          Đã nhận: <strong>{s.submissionCount}/{s.maxSubmissions}</strong>
                        </span>
                        {expiresDate && (
                          <span>Hết hạn: {expiresDate.toLocaleString('vi-VN')}</span>
                        )}
                      </div>
                    </div>
                    <span className={`badge ${badgeClass}`}>{statusLabel}</span>
                  </div>

                  {statusLabel === 'Đang mở' && (
                    <div style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-danger-soft btn-sm"
                        disabled={closingId === s.id}
                        onClick={() => handleCloseSession(s.id)}
                      >
                        <XCircle size={14} /> {closingId === s.id ? 'Đang khóa...' : 'Khóa liên kết'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
