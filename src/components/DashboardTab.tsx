import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  FolderOpen,
  LogIn,
  Search,
  Trash2,
} from 'lucide-react';
import type { ProcessingConfig, ScanRecord, ScanSourceType } from '../types';
import {
  exportRecordsToCsv,
  exportRecordsToJson,
  formatRecordAsText,
} from '../lib/cccdParser';

interface DashboardTabProps {
  user: User | null;
  records: ScanRecord[];
  config: ProcessingConfig;
  onDeleteRecord: (id: string) => Promise<void>;
  onUpdateNote: (id: string, note: string) => Promise<void>;
  onSignIn: () => Promise<User | null>;
}

const SOURCE_LABELS: Record<ScanSourceType, { label: string; cls: string }> = {
  CCCD_QR: { label: 'CCCD QR', cls: 'badge-blue' },
  CCCD_MRZ: { label: 'CCCD MRZ', cls: 'badge-blue' },
  CCCD_COMBINED: { label: 'CCCD 2 mặt', cls: 'badge-blue' },
  CCCD_MANUAL: { label: 'Nhập tay', cls: 'badge-slate' },
  REMOTE_SESSION: { label: 'Từ link từ xa', cls: 'badge-green' },
  NFC_READ: { label: 'Đọc NFC', cls: 'badge-amber' },
  NFC_WRITE: { label: 'Ghi NFC', cls: 'badge-slate' },
};

export const DashboardTab: React.FC<DashboardTabProps> = ({
  user,
  records,
  config,
  onDeleteRecord,
  onUpdateNote,
  onSignIn,
}) => {
  const [queryText, setQueryText] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | ScanSourceType>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteValue, setEditingNoteValue] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return records.filter((r) => {
      if (filterType !== 'ALL' && r.sourceType !== filterType) return false;
      if (!q) return true;
      const haystack = [
        r.fullName,
        r.cccdNumber,
        r.oldIdNumber,
        r.address,
        r.nfcUid,
        r.nfcPayload,
        r.sessionLabel,
        r.note,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, queryText, filterType]);

  const counts = useMemo(() => {
    return {
      total: records.length,
      cccd: records.filter((r) => r.sourceType.startsWith('CCCD_')).length,
      remote: records.filter((r) => r.sourceType === 'REMOTE_SESSION').length,
      nfc: records.filter((r) => r.sourceType === 'NFC_READ' || r.sourceType === 'NFC_WRITE').length,
    };
  }, [records]);

  if (!user) {
    return (
      <div className="card">
        <div className="empty-state">
          <FolderOpen size={44} style={{ opacity: 0.3, marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 8px', color: '#0f172a' }}>Đăng nhập để quản lý hồ sơ đã lưu</h3>
          <p style={{ maxWidth: 460, margin: '0 auto 18px', fontSize: 14 }}>
            Toàn bộ dữ liệu CCCD quét trực tiếp, nhận từ link từ xa và lịch sử thẻ NFC của bạn được lưu riêng tư theo tài khoản Google và xuất ra Excel/JSON bất cứ lúc nào.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onSignIn()}>
            <LogIn size={16} /> Đăng nhập bằng Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Tổng hồ sơ</div>
          <div className="stat-value">{counts.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Quét CCCD trực tiếp</div>
          <div className="stat-value" style={{ color: '#1d4ed8' }}>{counts.cccd}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Nhận từ link từ xa</div>
          <div className="stat-value" style={{ color: '#047857' }}>{counts.remote}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Thẻ NFC</div>
          <div className="stat-value" style={{ color: '#b45309' }}>{counts.nfc}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2 className="card-title">Danh sách hồ sơ đã lưu</h2>
            <p className="card-desc">
              Xuất file theo cấu hình: ngày {config.exportDateFormat}, cột &ldquo;{config.csvDelimiter}&rdquo;
              {config.maskSensitiveOnExport ? ' • Đang bật che 4 số giữa CCCD' : ''}
            </p>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={filtered.length === 0}
              onClick={() => exportRecordsToCsv(filtered, config)}
            >
              <FileSpreadsheet size={15} /> Xuất Excel (CSV)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={filtered.length === 0}
              onClick={() => exportRecordsToJson(filtered, config)}
            >
              <Download size={15} /> Xuất JSON
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={16}
              color="#64748b"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 36 }}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Tìm theo tên, số CCCD, địa chỉ, mã UID hoặc ghi chú..."
            />
          </div>

          <select
            className="select"
            style={{ width: 'auto', minWidth: 190 }}
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'ALL' | ScanSourceType)}
          >
            <option value="ALL">Tất cả nguồn dữ liệu</option>
            <option value="REMOTE_SESSION">Nhận từ link từ xa</option>
            <option value="CCCD_COMBINED">CCCD gộp 2 mặt</option>
            <option value="CCCD_QR">CCCD QR</option>
            <option value="CCCD_MRZ">CCCD MRZ</option>
            <option value="CCCD_MANUAL">Nhập &amp; xác thực tay</option>
            <option value="NFC_READ">Đọc NFC</option>
            <option value="NFC_WRITE">Ghi NFC</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <FolderOpen size={38} style={{ opacity: 0.3, marginBottom: 8 }} />
            <div style={{ fontWeight: 600, color: '#334155' }}>Chưa có hồ sơ phù hợp</div>
            <p style={{ fontSize: 13, marginTop: 4 }}>
              Quét CCCD, đọc thẻ NFC hoặc tạo link thu thập từ xa để dữ liệu xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <div className="record-list">
            {filtered.map((rec) => {
              const meta = SOURCE_LABELS[rec.sourceType] || { label: rec.sourceType, cls: 'badge-slate' };
              const titleText =
                rec.fullName ||
                (rec.cccdNumber ? `CCCD ${rec.cccdNumber}` : '') ||
                (rec.nfcUid ? `Thẻ NFC ${rec.nfcUid}` : 'Bản ghi dữ liệu');

              return (
                <div key={rec.id} className="record-item">
                  <div className="record-head">
                    <div>
                      <h3 className="record-title">{titleText}</h3>
                      <div className="record-meta">
                        {rec.cccdNumber && <span className="mono">CCCD: {rec.cccdNumber}</span>}
                        {rec.dateOfBirth && <span>NS: {rec.dateOfBirth}</span>}
                        {rec.gender && <span>{rec.gender}</span>}
                        {rec.nfcUid && <span className="mono">UID: {rec.nfcUid}</span>}
                        {rec.sessionLabel && <span>Phiên: {rec.sessionLabel}</span>}
                        {rec.createdAt?.toDate && (
                          <span>{rec.createdAt.toDate().toLocaleString('vi-VN')}</span>
                        )}
                      </div>
                    </div>
                    <span className={`badge ${meta.cls}`}>{meta.label}</span>
                  </div>

                  {(rec.address || rec.issueDate || rec.expiryDate || rec.oldIdNumber) && (
                    <div className="kv-grid" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                      {rec.address && (
                        <div className="kv-item full">
                          <div className="kv-label">Nơi thường trú</div>
                          <div className="kv-value">{rec.address}</div>
                        </div>
                      )}
                      {rec.oldIdNumber && (
                        <div className="kv-item">
                          <div className="kv-label">CMND cũ</div>
                          <div className="kv-value mono">{rec.oldIdNumber}</div>
                        </div>
                      )}
                      {rec.issueDate && (
                        <div className="kv-item">
                          <div className="kv-label">Ngày cấp</div>
                          <div className="kv-value">{rec.issueDate}</div>
                        </div>
                      )}
                      {rec.expiryDate && (
                        <div className="kv-item">
                          <div className="kv-label">Có giá trị đến</div>
                          <div className="kv-value">{rec.expiryDate}</div>
                        </div>
                      )}
                    </div>
                  )}

                  {rec.nfcPayload && <pre className="code-block mono">{rec.nfcPayload}</pre>}

                  {editingNoteId === rec.id ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <input
                        type="text"
                        className="input"
                        maxLength={500}
                        value={editingNoteValue}
                        onChange={(e) => setEditingNoteValue(e.target.value)}
                        placeholder="Nhập ghi chú..."
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={async () => {
                          await onUpdateNote(rec.id, editingNoteValue.trim());
                          setEditingNoteId(null);
                        }}
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingNoteId(null)}
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    rec.note && (
                      <div style={{ marginTop: 8, fontSize: 13, color: '#475569' }}>
                        <strong>Ghi chú:</strong> {rec.note}
                      </div>
                    )
                  )}

                  <div className="btn-row" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(formatRecordAsText(rec));
                        setCopiedId(rec.id);
                        setTimeout(() => setCopiedId(null), 1800);
                      }}
                    >
                      <ClipboardCopy size={14} /> {copiedId === rec.id ? 'Đã copy' : 'Sao chép'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setEditingNoteId(rec.id);
                        setEditingNoteValue(rec.note || '');
                      }}
                    >
                      Sửa ghi chú
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-soft btn-sm"
                      onClick={() => onDeleteRecord(rec.id)}
                    >
                      <Trash2 size={14} /> Xóa
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
