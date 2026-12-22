import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initAdminApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  getFirestore as getAdminFirestore,
  FieldValue,
  Timestamp,
} from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initAdminApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const ALLOWED_REMOTE_MODES = new Set(['all', 'cccd_qr', 'cccd_full', 'nfc_remote']);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

const rateBuckets = new Map();
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const entries = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (entries.length >= maxRequests) {
    rateBuckets.set(key, entries);
    return false;
  }
  entries.push(now);
  rateBuckets.set(key, entries);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((t) => now - t >= windowMs)) rateBuckets.delete(k);
    }
  }
  return true;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function cleanStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeAddress(input) {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,+/g, ',')
    .replace(/^,\s*|\s*,$/g, '');
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Thiếu token xác thực người dùng.' });
  }
  const idToken = header.slice(7).trim();
  if (!idToken) {
    return res.status(401).json({ error: 'Token xác thực không hợp lệ.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.user = decoded;
    return next();
  } catch (err) {
    console.error('Auth verification error:', err?.message || err);
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Create a new remote collection session (authenticated owner)
app.post('/api/sessions', requireAuth, async (req, res) => {
  try {
    const title = cleanStr(req.body?.title || 'Thu thập thông tin CCCD', 120) || 'Thu thập thông tin CCCD';
    const rawMax = Number(req.body?.maxSubmissions ?? 1);
    const maxSubmissions = Number.isInteger(rawMax) ? Math.min(Math.max(rawMax, 1), 20) : 1;
    const rawHours = Number(req.body?.expiresInHours ?? 24);
    const expiresInHours = Number.isFinite(rawHours) ? Math.min(Math.max(rawHours, 1), 168) : 24;
    const rawMode = cleanStr(req.body?.allowedMode || 'all', 32);
    const allowedMode = ALLOWED_REMOTE_MODES.has(rawMode) ? rawMode : 'all';
    const requireNote = Boolean(req.body?.requireNote);

    const sessionId = crypto.randomBytes(12).toString('hex');
    const submitToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = sha256Hex(submitToken);
    const expiresAtDate = new Date(Date.now() + expiresInHours * 3600 * 1000);

    await adminDb.collection('remoteSessions').doc(sessionId).set({
      ownerId: req.user.uid,
      title,
      status: 'open',
      allowedMode,
      requireNote,
      tokenHash,
      submissionCount: 0,
      maxSubmissions,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAtDate),
    });

    return res.status(201).json({
      sessionId,
      submitToken,
      title,
      status: 'open',
      allowedMode,
      requireNote,
      submissionCount: 0,
      maxSubmissions,
      expiresAt: expiresAtDate.toISOString(),
    });
  } catch (err) {
    console.error('Create session error:', err);
    return res.status(500).json({ error: 'Không thể tạo phiên thu thập từ xa.' });
  }
});

// Close / revoke a remote session (authenticated owner only)
app.patch('/api/sessions/:sessionId/close', requireAuth, async (req, res) => {
  try {
    const sessionId = cleanStr(req.params.sessionId, 64);
    if (!/^[a-f0-9]{16,64}$/.test(sessionId)) {
      return res.status(400).json({ error: 'Mã phiên không hợp lệ.' });
    }
    const ref = adminDb.collection('remoteSessions').doc(sessionId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Không tìm thấy phiên.' });
    }
    const data = snap.data();
    if (data.ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Bạn không có quyền đóng phiên này.' });
    }
    await ref.update({ status: 'closed' });
    return res.json({ ok: true, status: 'closed' });
  } catch (err) {
    console.error('Close session error:', err);
    return res.status(500).json({ error: 'Không thể đóng phiên.' });
  }
});

// Public check for remote person opening a shared link (returns zero PII)
app.get('/api/sessions/:sessionId/public', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`pub:${ip}`, 50, 60_000)) {
    return res.status(429).json({ error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }
  try {
    const sessionId = cleanStr(req.params.sessionId, 64);
    const token = cleanStr(req.query?.token, 128);
    if (!/^[a-f0-9]{16,64}$/.test(sessionId) || !token) {
      return res.status(404).json({ error: 'Liên kết không hợp lệ.' });
    }
    const snap = await adminDb.collection('remoteSessions').doc(sessionId).get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Liên kết không tồn tại hoặc đã bị hủy.' });
    }
    const session = snap.data();
    if (!safeHexEqual(sha256Hex(token), session.tokenHash)) {
      return res.status(403).json({ error: 'Mã bảo mật liên kết không hợp lệ.' });
    }

    const nowMs = Date.now();
    const expiresMs = session.expiresAt?.toMillis ? session.expiresAt.toMillis() : 0;
    const isExpired = expiresMs > 0 && nowMs > expiresMs;
    const remaining = Math.max(0, (session.maxSubmissions || 1) - (session.submissionCount || 0));
    const effectiveStatus = isExpired ? 'expired' : remaining <= 0 ? 'completed' : session.status;

    return res.json({
      valid: effectiveStatus === 'open',
      title: session.title,
      status: effectiveStatus,
      allowedMode: ALLOWED_REMOTE_MODES.has(session.allowedMode) ? session.allowedMode : 'all',
      requireNote: Boolean(session.requireNote),
      remaining,
      expiresAt: expiresMs ? new Date(expiresMs).toISOString() : null,
    });
  } catch (err) {
    console.error('Public session check error:', err);
    return res.status(500).json({ error: 'Không thể kiểm tra liên kết.' });
  }
});

// Remote person or remote device submits CCCD/NFC info into the owner's scanRecords
// Automatically applies the owner's server-side processing settings (normalization, prefix, dedup).
app.post('/api/sessions/:sessionId/submit', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`sub:${ip}`, 20, 60_000)) {
    return res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
  }
  try {
    const sessionId = cleanStr(req.params.sessionId, 64);
    const token = cleanStr(req.body?.token, 128);
    const payload = req.body?.data || {};
    if (!/^[a-f0-9]{16,64}$/.test(sessionId) || !token) {
      return res.status(400).json({ error: 'Liên kết hoặc mã xác thực không hợp lệ.' });
    }

    let cccdNumber = cleanStr(payload.cccdNumber, 32).replace(/\s+/g, '');
    let fullName = cleanStr(payload.fullName, 160);
    let address = cleanStr(payload.address, 350);
    const nfcUid = cleanStr(payload.nfcUid, 128);
    const rawContent = cleanStr(payload.rawContent, 4000);
    let note = cleanStr(payload.note, 500);

    if (!cccdNumber && !fullName && !nfcUid && !rawContent) {
      return res.status(400).json({ error: 'Vui lòng quét mã QR, tải ảnh CCCD, chạm NFC hoặc nhập thông tin trước khi gửi.' });
    }

    const sessionRef = adminDb.collection('remoteSessions').doc(sessionId);
    const preSnap = await sessionRef.get();
    if (!preSnap.exists) {
      return res.status(404).json({ error: 'Liên kết không tồn tại.' });
    }
    const preSession = preSnap.data();
    if (!safeHexEqual(sha256Hex(token), preSession.tokenHash)) {
      return res.status(403).json({ error: 'Mã bảo mật liên kết không hợp lệ.' });
    }
    if (preSession.requireNote && !note) {
      return res.status(400).json({ error: 'Phiên này yêu cầu nhập ghi chú hoặc số điện thoại trước khi gửi.' });
    }

    // Load owner's processing settings if configured
    let ownerSettings = null;
    try {
      const settingsSnap = await adminDb.collection('userSettings').doc(preSession.ownerId).get();
      if (settingsSnap.exists) ownerSettings = settingsSnap.data();
    } catch {
      // fall back to default processing
    }

    const uppercaseName = ownerSettings ? Boolean(ownerSettings.uppercaseName) : true;
    const shouldNormalizeAddress = ownerSettings ? Boolean(ownerSettings.normalizeAddress) : true;
    const defaultNotePrefix = ownerSettings ? cleanStr(ownerSettings.defaultNotePrefix, 80) : '';
    const deduplicateMode = ownerSettings?.deduplicateMode || 'warn';

    if (fullName) {
      fullName = fullName.replace(/\s+/g, ' ');
      if (uppercaseName) fullName = fullName.toLocaleUpperCase('vi-VN');
    }
    if (address && shouldNormalizeAddress) {
      address = normalizeAddress(address);
    }
    if (defaultNotePrefix && !note.startsWith(defaultNotePrefix)) {
      note = note ? `${defaultNotePrefix} ${note}`.slice(0, 500) : defaultNotePrefix;
    }

    // Optional server-side deduplication if owner enabled 'skip'
    if (deduplicateMode === 'skip' && (cccdNumber || nfcUid)) {
      const ownerRecordsSnap = await adminDb
        .collection('scanRecords')
        .where('ownerId', '==', preSession.ownerId)
        .limit(200)
        .get();
      const duplicate = ownerRecordsSnap.docs.some((d) => {
        const rd = d.data();
        if (cccdNumber && rd.cccdNumber === cccdNumber) return true;
        if (nfcUid && rd.nfcUid && rd.nfcUid.toLowerCase() === nfcUid.toLowerCase()) return true;
        return false;
      });
      if (duplicate) {
        return res.status(200).json({
          ok: true,
          skippedDuplicate: true,
          message: 'Thông tin CCCD/NFC này đã tồn tại trong hồ sơ của người nhận (đã bỏ qua trùng lặp).',
        });
      }
    }

    const recordRef = adminDb.collection('scanRecords').doc();

    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(sessionRef);
      if (!snap.exists) {
        return { code: 404, error: 'Liên kết không tồn tại.' };
      }
      const session = snap.data();
      if (!safeHexEqual(sha256Hex(token), session.tokenHash)) {
        return { code: 403, error: 'Mã bảo mật liên kết không hợp lệ.' };
      }
      if (session.status !== 'open') {
        return { code: 409, error: 'Liên kết này đã đóng hoặc đã hoàn tất.' };
      }
      const expiresMs = session.expiresAt?.toMillis ? session.expiresAt.toMillis() : 0;
      if (expiresMs > 0 && Date.now() > expiresMs) {
        return { code: 410, error: 'Liên kết này đã hết hạn.' };
      }
      const currentCount = Number(session.submissionCount || 0);
      const maxSub = Number(session.maxSubmissions || 1);
      if (currentCount >= maxSub) {
        return { code: 409, error: 'Liên kết đã đạt giới hạn lượt gửi.' };
      }

      const record = {
        ownerId: session.ownerId,
        sourceType: 'REMOTE_SESSION',
        cccdNumber,
        oldIdNumber: cleanStr(payload.oldIdNumber, 32).replace(/\s+/g, ''),
        fullName,
        dateOfBirth: cleanStr(payload.dateOfBirth, 32),
        gender: cleanStr(payload.gender, 32),
        address,
        issueDate: cleanStr(payload.issueDate, 32),
        expiryDate: cleanStr(payload.expiryDate, 32),
        nationality: cleanStr(payload.nationality, 64),
        nfcUid,
        nfcType: cleanStr(payload.nfcType, 64),
        nfcPayload: cleanStr(payload.nfcPayload, 3000),
        rawContent,
        note,
        sessionLabel: cleanStr(session.title, 120),
        createdAt: FieldValue.serverTimestamp(),
      };

      const nextCount = currentCount + 1;
      tx.set(recordRef, record);
      tx.update(sessionRef, {
        submissionCount: nextCount,
        status: nextCount >= maxSub ? 'completed' : 'open',
      });

      return {
        code: 201,
        recordId: recordRef.id,
        remaining: Math.max(0, maxSub - nextCount),
      };
    });

    if (result.error) {
      return res.status(result.code).json({ error: result.error });
    }
    return res.status(201).json({
      ok: true,
      recordId: result.recordId,
      remaining: result.remaining,
    });
  } catch (err) {
    console.error('Remote submit error:', err);
    return res.status(500).json({ error: 'Không thể gửi thông tin, vui lòng thử lại.' });
  }
});

// Serve built SPA static assets
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(503).send('Ứng dụng đang được xây dựng. Vui lòng thử lại sau giây lát.');
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
