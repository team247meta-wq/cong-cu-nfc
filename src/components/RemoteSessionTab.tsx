import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Link2,
  Lock,
  Plus,
  QrCode,
  Send,
  XCircle,
} from 'lucide-react';
import type { RemoteSession } from '../types';

interface RemoteSessionTabProps {
  user: User | null;
  sessions: RemoteSession[];
  onRequireSignIn: () => Promise<User | null>;
}

interface NewlyCreatedLink {
  sessionId: string;
  title: string;
  url: string;
  qrDataUrl: string;
  expiresAt: string;
}

export const RemoteSessionTab: React.FC<RemoteSessionTabProps> = ({
  user,
  sessions,
  onRequireSignIn,
}) => {
  const [title, setTitle] = useState('');
  const [maxSubmissions, setMaxSubmissions] = useState(1);
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [creating, setCreating] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [createdLink, setCreatedLink] = useState<NewlyCreatedLink | null>(null);
  const [copied, setCopied] = useState(false);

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
          maxSubmissions,
          expiresInHours,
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
        title: data.title,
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

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Send size={19} /> Gửi link đọc CCCD từ xa
            </h2>
            <p className="card-desc">
              Tạo liên kết bảo mật có thời hạn để gửi cho người ở xa tự quét QR / chụp ảnh CCCD. Kết quả sẽ tự động đồng bộ về mục Hồ sơ của bạn.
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
            <label htmlFor="session-title">Tên phiên / Tên người cần thu thập</label>
            <input
              id="session-title"
              type="text"
              className="input"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Hồ sơ anh Nguyễn Văn A - Hợp đồng thuê nhà"
            />
          </div>

          <div className="kv-grid" style={{ marginBottom: 14 }}>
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
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Plus size={16} /> {creating ? 'Đang tạo liên kết...' : 'Tạo liên kết thu thập từ xa'}
          </button>
        </form>

        {createdLink && (
          <div style={{ marginTop: 18 }}>
            <div className="alert alert-success">
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Đã tạo liên kết thành công!</strong> Hãy sao chép gửi qua Zalo / Messenger ngay — mã bảo mật chỉ hiển thị một lần tại đây.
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
                width={180}
                height={180}
              />
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                <QrCode size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Gửi ảnh QR này để người ở xa quét mở nhanh trên điện thoại
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Sessions List */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Lock size={18} /> Các liên kết đã tạo
            </h2>
            <p className="card-desc">Theo dõi trạng thái và chủ động khóa liên kết bất cứ lúc nào.</p>
          </div>
          <span className="badge badge-slate">{sessions.length} phiên</span>
        </div>

        {!user ? (
          <div className="empty-state">
            <Lock size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Đăng nhập để xem lịch sử liên kết</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Khi tạo liên kết mới hoặc đăng nhập Google, toàn bộ phiên thu thập từ xa của bạn sẽ hiển thị tại đây.
            </p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="empty-state">
            <Send size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có liên kết từ xa nào</div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Tạo liên kết đầu tiên ở khung bên trái để người ở xa có thể gửi thông tin CCCD về cho bạn.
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

              return (
                <div key={s.id} className="record-item">
                  <div className="record-head">
                    <div>
                      <h3 className="record-title">{s.title}</h3>
                      <div className="record-meta">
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
