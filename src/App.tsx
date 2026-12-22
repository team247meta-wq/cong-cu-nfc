import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  LogIn,
  LogOut,
  Nfc,
  QrCode,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import type { NfcScanResult, ParsedCccdData, RemoteSession, ScanRecord } from './types';
import { CccdScannerTab } from './components/CccdScannerTab';
import { NfcToolTab } from './components/NfcToolTab';
import { RemoteSessionTab } from './components/RemoteSessionTab';
import { DashboardTab } from './components/DashboardTab';
import { RemoteSubmitPage } from './components/RemoteSubmitPage';

type MainTab = 'cccd' | 'nfc' | 'remote' | 'dashboard';

export default function App() {
  const remoteParams = useMemo(() => {
    const sp = new URLSearchParams(window.location.search);
    const session = sp.get('session');
    const token = sp.get('token');
    if (session && token) return { session, token };
    return null;
  }, []);

  if (remoteParams) {
    return <RemoteSubmitPage sessionId={remoteParams.session} token={remoteParams.token} />;
  }

  return <MainApp />;
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<MainTab>('cccd');
  const [user, setUser] = useState<User | null>(null);
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [sessions, setSessions] = useState<RemoteSession[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'danger' | 'warning';
    text: string;
    showOpenBrowser?: boolean;
  } | null>(null);

  const embedded = useMemo(() => isEmbeddedPreview(), []);
  const standaloneUrl = useMemo(() => getStandaloneUrl(), []);

  useEffect(() => {
    let unsubRecords: Unsubscribe | null = null;
    let unsubSessions: Unsubscribe | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      unsubRecords?.();
      unsubSessions?.();
      unsubRecords = null;
      unsubSessions = null;

      if (!currentUser) {
        setRecords([]);
        setSessions([]);
        return;
      }

      const recordsQuery = query(
        collection(db, 'scanRecords'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubRecords = onSnapshot(
        recordsQuery,
        (snap) => {
          const items: ScanRecord[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ScanRecord, 'id'>),
          }));
          items.sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
          setRecords(items);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'scanRecords');
        }
      );

      const sessionsQuery = query(
        collection(db, 'remoteSessions'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubSessions = onSnapshot(
        sessionsQuery,
        (snap) => {
          const items: RemoteSession[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RemoteSession, 'id'>),
          }));
          items.sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
          setSessions(items);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'remoteSessions');
        }
      );
    });

    return () => {
      unsubAuth();
      unsubRecords?.();
      unsubSessions?.();
    };
  }, []);

  const ensureSignedIn = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogle();
    if (!res.ok) {
      setToast({
        type: 'warning',
        text: res.message || 'Vui lòng đăng nhập bằng Google để lưu dữ liệu.',
        showOpenBrowser: res.needsStandaloneBrowser || embedded,
      });
      return null;
    }
    setToast({ type: 'success', text: 'Đăng nhập Google thành công!' });
    return auth.currentUser;
  };

  const handleSaveCccd = async (data: ParsedCccdData, note: string): Promise<boolean> => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;

    setSaving(true);
    try {
      await addDoc(collection(db, 'scanRecords'), {
        ownerId: activeUser.uid,
        sourceType: data.sourceType,
        cccdNumber: data.cccdNumber.slice(0, 32),
        oldIdNumber: data.oldIdNumber.slice(0, 32),
        fullName: data.fullName.slice(0, 160),
        dateOfBirth: data.dateOfBirth.slice(0, 32),
        gender: data.gender.slice(0, 32),
        address: data.address.slice(0, 350),
        issueDate: data.issueDate.slice(0, 32),
        expiryDate: data.expiryDate.slice(0, 32),
        nationality: data.nationality.slice(0, 64),
        rawContent: data.rawContent.slice(0, 4000),
        note: note.trim().slice(0, 500),
        createdAt: serverTimestamp(),
      });
      setToast({ type: 'success', text: 'Đã lưu hồ sơ CCCD vào danh sách của bạn.' });
      return true;
    } catch (err) {
      setToast({ type: 'danger', text: 'Không thể lưu hồ sơ CCCD. Vui lòng thử lại.' });
      handleFirestoreError(err, OperationType.CREATE, 'scanRecords');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNfc = async (
    result: NfcScanResult,
    sourceType: 'NFC_READ' | 'NFC_WRITE',
    note: string
  ): Promise<boolean> => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;

    setSaving(true);
    try {
      await addDoc(collection(db, 'scanRecords'), {
        ownerId: activeUser.uid,
        sourceType,
        nfcUid: result.uid.slice(0, 128),
        nfcType: result.typeSummary.slice(0, 64),
        nfcPayload: result.payloadSummary.slice(0, 3000),
        rawContent: result.rawContent.slice(0, 4000),
        note: note.trim().slice(0, 500),
        createdAt: serverTimestamp(),
      });
      setToast({ type: 'success', text: 'Đã lưu thông tin thẻ NFC vào hồ sơ.' });
      return true;
    } catch (err) {
      setToast({ type: 'danger', text: 'Không thể lưu dữ liệu NFC. Vui lòng thử lại.' });
      handleFirestoreError(err, OperationType.CREATE, 'scanRecords');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'scanRecords', id));
      setToast({ type: 'success', text: 'Đã xóa hồ sơ.' });
    } catch (err) {
      setToast({ type: 'danger', text: 'Không thể xóa hồ sơ.' });
      handleFirestoreError(err, OperationType.DELETE, `scanRecords/${id}`);
    }
  };

  const handleUpdateNote = async (id: string, note: string) => {
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'scanRecords', id), {
        note: note.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      setToast({ type: 'success', text: 'Đã cập nhật ghi chú.' });
    } catch (err) {
      setToast({ type: 'danger', text: 'Không thể cập nhật ghi chú.' });
      handleFirestoreError(err, OperationType.UPDATE, `scanRecords/${id}`);
    }
  };

  return (
    <div>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-icon">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="brand-title">CCCD &amp; NFC Hub</h1>
              <p className="brand-sub">Đọc CCCD (QR / Ảnh / MRZ), Thu thập từ xa &amp; Thẻ NFC</p>
            </div>
          </div>

          <div className="user-area">
            {user ? (
              <>
                <div className="user-pill">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="user-avatar" />
                  ) : (
                    <span className="user-avatar">
                      {(user.displayName || user.email || 'U')[0].toUpperCase()}
                    </span>
                  )}
                  <span style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {user.displayName || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => signOutUser()}
                  title="Đăng xuất"
                >
                  <LogOut size={15} /> Thoát
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => ensureSignedIn()}
              >
                <LogIn size={15} /> Đăng nhập Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="container">
        {toast && (
          <div className={`alert alert-${toast.type}`} role="alert">
            {toast.type === 'success' ? (
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div style={{ flex: 1 }}>
              <div>{toast.text}</div>
              {toast.showOpenBrowser && (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-soft btn-sm"
                  style={{ marginTop: 8 }}
                >
                  <ExternalLink size={14} /> Open in Browser to Sign In
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                fontWeight: 700,
              }}
              aria-label="Đóng thông báo"
            >
              ×
            </button>
          </div>
        )}

        <nav className="nav-tabs" aria-label="Điều hướng chính">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'cccd' ? 'active' : ''}`}
            onClick={() => setActiveTab('cccd')}
          >
            <QrCode size={17} /> Quét CCCD
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'remote' ? 'active' : ''}`}
            onClick={() => setActiveTab('remote')}
          >
            <Send size={17} /> Link từ xa
            {sessions.length > 0 && <span className="tab-badge">{sessions.length}</span>}
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'nfc' ? 'active' : ''}`}
            onClick={() => setActiveTab('nfc')}
          >
            <Nfc size={17} /> Công cụ NFC
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <FolderOpen size={17} /> Hồ sơ đã lưu
            {records.length > 0 && <span className="tab-badge">{records.length}</span>}
          </button>
        </nav>

        {activeTab === 'cccd' && (
          <CccdScannerTab onSaveRecord={handleSaveCccd} saving={saving} />
        )}

        {activeTab === 'remote' && (
          <RemoteSessionTab
            user={user}
            sessions={sessions}
            onRequireSignIn={ensureSignedIn}
          />
        )}

        {activeTab === 'nfc' && (
          <NfcToolTab onSaveNfc={handleSaveNfc} saving={saving} />
        )}

        {activeTab === 'dashboard' && (
          <DashboardTab
            user={user}
            records={records}
            onDeleteRecord={handleDeleteRecord}
            onUpdateNote={handleUpdateNote}
            onSignIn={ensureSignedIn}
          />
        )}
      </main>
    </div>
  );
}
