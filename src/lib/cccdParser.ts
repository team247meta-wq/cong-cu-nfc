import jsQR from 'jsqr';
import type {
  ParsedCccdData,
  ProcessingConfig,
  QrDecodeProfile,
  ScanRecord,
} from '../types';
import { formatExportDate, maskCccdNumber } from './processingPipeline';

const PROVINCE_CODES: Record<string, string> = {
  '001': 'Hà Nội',
  '002': 'Hà Giang',
  '004': 'Cao Bằng',
  '006': 'Bắc Kạn',
  '008': 'Tuyên Quang',
  '010': 'Lào Cai',
  '011': 'Điện Biên',
  '012': 'Lai Châu',
  '014': 'Sơn La',
  '015': 'Yên Bái',
  '017': 'Hòa Bình',
  '019': 'Thái Nguyên',
  '020': 'Lạng Sơn',
  '022': 'Quảng Ninh',
  '024': 'Bắc Giang',
  '025': 'Phú Thọ',
  '026': 'Vĩnh Phúc',
  '027': 'Bắc Ninh',
  '030': 'Hải Dương',
  '031': 'Hải Phòng',
  '033': 'Hưng Yên',
  '034': 'Thái Bình',
  '035': 'Hà Nam',
  '036': 'Nam Định',
  '037': 'Ninh Bình',
  '038': 'Thanh Hóa',
  '040': 'Nghệ An',
  '042': 'Hà Tĩnh',
  '044': 'Quảng Bình',
  '045': 'Quảng Trị',
  '046': 'Thừa Thiên Huế',
  '048': 'Đà Nẵng',
  '049': 'Quảng Nam',
  '051': 'Quảng Ngãi',
  '052': 'Bình Định',
  '054': 'Phú Yên',
  '056': 'Khánh Hòa',
  '058': 'Ninh Thuận',
  '060': 'Bình Thuận',
  '062': 'Kon Tum',
  '064': 'Gia Lai',
  '066': 'Đắk Lắk',
  '067': 'Đắk Nông',
  '068': 'Lâm Đồng',
  '070': 'Bình Phước',
  '072': 'Tây Ninh',
  '074': 'Bình Dương',
  '075': 'Đồng Nai',
  '077': 'Bà Rịa - Vũng Tàu',
  '079': 'TP. Hồ Chí Minh',
  '080': 'Long An',
  '082': 'Tiền Giang',
  '083': 'Bến Tre',
  '084': 'Trà Vinh',
  '086': 'Vĩnh Long',
  '087': 'Đồng Tháp',
  '089': 'An Giang',
  '091': 'Kiên Giang',
  '092': 'Cần Thơ',
  '093': 'Hậu Giang',
  '094': 'Sóc Trăng',
  '095': 'Bạc Liêu',
  '096': 'Cà Mau',
};

export function formatDdMmYyyy(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
  }
  return raw.trim();
}

export function lookupProvinceFromCccd(cccdNumber: string): string | undefined {
  const clean = cccdNumber.replace(/\D/g, '');
  if (clean.length === 12) {
    return PROVINCE_CODES[clean.slice(0, 3)];
  }
  return undefined;
}

export function parseCccdQr(rawInput: string): ParsedCccdData | null {
  const raw = rawInput.trim();
  if (!raw || !raw.includes('|')) return null;

  const parts = raw.split('|').map((s) => s.trim());
  if (parts.length < 5) return null;

  const cccdNumber = parts[0].replace(/\s+/g, '');
  if (!/^\d{9,12}$/.test(cccdNumber)) return null;

  let oldIdNumber = '';
  let fullName = '';
  let dobRaw = '';
  let gender = '';
  let address = '';
  let issueDateRaw = '';

  if (parts.length >= 7) {
    oldIdNumber = parts[1];
    fullName = parts[2];
    dobRaw = parts[3];
    gender = parts[4];
    address = parts[5];
    issueDateRaw = parts[6];
  } else {
    if (/^\d{8,12}$/.test(parts[1]) || parts[1] === '') {
      oldIdNumber = parts[1];
      fullName = parts[2] || '';
      dobRaw = parts[3] || '';
      gender = parts[4] || '';
      address = parts[5] || '';
    } else {
      fullName = parts[1] || '';
      dobRaw = parts[2] || '';
      gender = parts[3] || '';
      address = parts[4] || '';
      issueDateRaw = parts[5] || '';
    }
  }

  return {
    sourceType: 'CCCD_QR',
    cccdNumber,
    oldIdNumber,
    fullName,
    dateOfBirth: formatDdMmYyyy(dobRaw),
    gender,
    address,
    issueDate: formatDdMmYyyy(issueDateRaw),
    expiryDate: '',
    nationality: 'Việt Nam',
    provinceHint: lookupProvinceFromCccd(cccdNumber),
    rawContent: raw,
  };
}

function icaoCharValue(ch: string): number {
  if (ch === '<') return 0;
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55;
  return 0;
}

function icaoCheckDigit(str: string): string {
  const weights = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < str.length; i++) {
    sum += icaoCharValue(str[i]) * weights[i % 3];
  }
  return String(sum % 10);
}

function formatMrzDate(yymmdd: string, isExpiry = false): string {
  if (!/^\d{6}$/.test(yymmdd)) return yymmdd;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const currentYY = new Date().getFullYear() % 100;
  const year = isExpiry ? 2000 + yy : yy <= currentYY ? 2000 + yy : 1900 + yy;
  return `${dd}/${mm}/${year}`;
}

export function parseCccdMrz(rawInput: string): ParsedCccdData | null {
  const lines = rawInput
    .toUpperCase()
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ''))
    .filter((l) => l.length >= 24);

  if (lines.length < 3) return null;

  const l1 = lines[0].padEnd(30, '<').slice(0, 30);
  const l2 = lines[1].padEnd(30, '<').slice(0, 30);
  const l3 = lines[2].padEnd(30, '<').slice(0, 30);

  if (!l1.startsWith('ID') && !l1.startsWith('I<')) return null;

  const docNum = l1.slice(5, 14);
  const docCheck = l1[14];
  const optional1 = l1.slice(15, 30).replace(/</g, '');
  const cccdNumber = /^\d{12}$/.test(optional1)
    ? optional1
    : docNum.replace(/</g, '');

  const dobRaw = l2.slice(0, 6);
  const dobCheck = l2[6];
  const sexRaw = l2[7];
  const expRaw = l2.slice(8, 14);
  const expCheck = l2[14];
  const nationalityCode = l2.slice(15, 18).replace(/</g, '');

  const checksValid =
    icaoCheckDigit(docNum) === docCheck &&
    icaoCheckDigit(dobRaw) === dobCheck &&
    icaoCheckDigit(expRaw) === expCheck;

  const nameSegments = l3.split('<<');
  const surname = (nameSegments[0] || '').replace(/<+/g, ' ').trim();
  const givenNames = (nameSegments.slice(1).join(' ') || '')
    .replace(/<+/g, ' ')
    .trim();
  const fullName = [surname, givenNames].filter(Boolean).join(' ').trim();

  const gender =
    sexRaw === 'M' ? 'Nam' : sexRaw === 'F' ? 'Nữ' : 'Không xác định';

  return {
    sourceType: 'CCCD_MRZ',
    cccdNumber,
    oldIdNumber: '',
    fullName,
    dateOfBirth: formatMrzDate(dobRaw, false),
    gender,
    address: '',
    issueDate: '',
    expiryDate: formatMrzDate(expRaw, true),
    nationality: nationalityCode === 'VNM' ? 'Việt Nam' : nationalityCode || 'Việt Nam',
    provinceHint: lookupProvinceFromCccd(cccdNumber),
    mrzCheckValid: checksValid,
    rawContent: [l1, l2, l3].join('\n'),
  };
}

function tryJsQrOnRegion(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetMaxDim: number,
  contrastFactor: number | null = null
): string | null {
  const scale = Math.min(1, targetMaxDim / Math.max(sw, sh));
  const cw = Math.max(1, Math.round(sw * scale));
  const ch = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

  const imageData = ctx.getImageData(0, 0, cw, ch);
  if (contrastFactor !== null) {
    const d = imageData.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const mean = sum / (d.length / 4);
    const threshold = mean * contrastFactor;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = gray > threshold ? 255 : 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
  }

  const found = jsQR(imageData.data, cw, ch, {
    inversionAttempts: 'attemptBoth',
  });
  return found?.data || null;
}

/**
 * Configurable multi-pass QR decoder for Vietnamese CCCD photos.
 * - fast: Full image + top-right corner
 * - balanced: Full image multi-res + 4 corners + 1 contrast pass
 * - deep: Full multi-res + tight/wide 4 corners + center + multi-threshold binarization
 */
export async function decodeQrFromImageFile(
  file: File,
  profile: QrDecodeProfile = 'balanced'
): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
      el.src = url;
    });

    const w = img.naturalWidth;
    const h = img.naturalHeight;

    const fullDims =
      profile === 'fast' ? [1200] : profile === 'balanced' ? [1200, 1800] : [1000, 1600, 2400];
    for (const dim of fullDims) {
      const hit = tryJsQrOnRegion(img, 0, 0, w, h, dim, null);
      if (hit) return hit;
    }

    const baseCrops: Array<[number, number, number, number]> = [
      [w * 0.52, 0, w * 0.48, h * 0.55],
      [w * 0.4, 0, w * 0.6, h * 0.65],
    ];

    const extraCrops: Array<[number, number, number, number]> = [
      [0, 0, w * 0.5, h * 0.55],
      [w * 0.5, h * 0.45, w * 0.5, h * 0.55],
      [0, h * 0.45, w * 0.5, h * 0.55],
    ];

    const deepCrops: Array<[number, number, number, number]> = [
      [w * 0.62, 0, w * 0.38, h * 0.45],
      [w * 0.25, h * 0.15, w * 0.5, h * 0.5],
      [w * 0.5, h * 0.1, w * 0.5, h * 0.6],
    ];

    const crops =
      profile === 'fast'
        ? baseCrops
        : profile === 'balanced'
          ? [...baseCrops, ...extraCrops]
          : [...baseCrops, ...extraCrops, ...deepCrops];

    const thresholds =
      profile === 'fast' ? [null] : profile === 'balanced' ? [null, 0.92] : [null, 0.85, 0.95, 1.05];

    for (const [sx, sy, sw, sh] of crops) {
      for (const th of thresholds) {
        const hit = tryJsQrOnRegion(img, sx, sy, sw, sh, 1200, th);
        if (hit) return hit;
      }
    }

    if (profile !== 'fast') {
      return tryJsQrOnRegion(img, 0, 0, w, h, 1600, 0.92);
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const SAMPLE_CCCD_QR =
  '079095001234|025123456|NGUYỄN VĂN AN|15081995|Nam|123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh|10052021';

export const SAMPLE_CCCD_MRZ = [
  'IDVNM0950012342079095001234<<<',
  '9508153M3508154VNM<<<<<<<<<<<8',
  'NGUYEN<<VAN<AN<<<<<<<<<<<<<<<<',
].join('\n');

export function formatRecordAsText(r: Partial<ScanRecord>): string {
  const lines: string[] = [];
  if (r.cccdNumber) lines.push(`Số CCCD: ${r.cccdNumber}`);
  if (r.oldIdNumber) lines.push(`CMND cũ: ${r.oldIdNumber}`);
  if (r.fullName) lines.push(`Họ và tên: ${r.fullName}`);
  if (r.dateOfBirth) lines.push(`Ngày sinh: ${r.dateOfBirth}`);
  if (r.gender) lines.push(`Giới tính: ${r.gender}`);
  if (r.nationality) lines.push(`Quốc tịch: ${r.nationality}`);
  if (r.address) lines.push(`Nơi thường trú: ${r.address}`);
  if (r.issueDate) lines.push(`Ngày cấp: ${r.issueDate}`);
  if (r.expiryDate) lines.push(`Có giá trị đến: ${r.expiryDate}`);
  if (r.nfcUid) lines.push(`NFC UID: ${r.nfcUid}`);
  if (r.nfcType) lines.push(`Loại thẻ NFC: ${r.nfcType}`);
  if (r.nfcPayload) lines.push(`Nội dung NFC: ${r.nfcPayload}`);
  if (r.sessionLabel) lines.push(`Phiên từ xa: ${r.sessionLabel}`);
  if (r.note) lines.push(`Ghi chú: ${r.note}`);
  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportRecordsToCsv(
  records: ScanRecord[],
  config?: Pick<ProcessingConfig, 'exportDateFormat' | 'maskSensitiveOnExport' | 'csvDelimiter'>
): void {
  const dateFmt = config?.exportDateFormat || 'DD/MM/YYYY';
  const mask = Boolean(config?.maskSensitiveOnExport);
  const sep = config?.csvDelimiter || ',';

  const headers = [
    'Loại nguồn',
    'Số CCCD',
    'CMND cũ',
    'Họ và tên',
    'Ngày sinh',
    'Giới tính',
    'Địa chỉ thường trú',
    'Ngày cấp',
    'Ngày hết hạn',
    'NFC UID',
    'Loại NFC',
    'Nội dung NFC',
    'Phiên từ xa',
    'Ghi chú',
    'Thời gian lưu',
  ];

  const rows = records.map((r) => [
    r.sourceType || '',
    maskCccdNumber(r.cccdNumber, mask),
    r.oldIdNumber || '',
    r.fullName || '',
    formatExportDate(r.dateOfBirth, dateFmt),
    r.gender || '',
    r.address || '',
    formatExportDate(r.issueDate, dateFmt),
    formatExportDate(r.expiryDate, dateFmt),
    r.nfcUid || '',
    r.nfcType || '',
    r.nfcPayload || '',
    r.sessionLabel || '',
    r.note || '',
    r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString('vi-VN') : '',
  ]);

  const csvBody =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(sep))
      .join('\r\n');

  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `cccd-nfc-export-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportRecordsToJson(
  records: ScanRecord[],
  config?: Pick<ProcessingConfig, 'exportDateFormat' | 'maskSensitiveOnExport'>
): void {
  const dateFmt = config?.exportDateFormat || 'DD/MM/YYYY';
  const mask = Boolean(config?.maskSensitiveOnExport);

  const cleaned = records.map((r) => ({
    ...r,
    cccdNumber: maskCccdNumber(r.cccdNumber, mask),
    dateOfBirth: formatExportDate(r.dateOfBirth, dateFmt),
    issueDate: formatExportDate(r.issueDate, dateFmt),
    expiryDate: formatExportDate(r.expiryDate, dateFmt),
    createdAt: r.createdAt?.toDate ? r.createdAt.toDate().toISOString() : null,
    updatedAt: r.updatedAt?.toDate ? r.updatedAt.toDate().toISOString() : null,
  }));
  const blob = new Blob([JSON.stringify(cleaned, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, `cccd-nfc-export-${new Date().toISOString().slice(0, 10)}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
