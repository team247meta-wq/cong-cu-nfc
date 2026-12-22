import type {
  CccdStructureCheck,
  ParsedCccdData,
  ProcessingConfig,
  ScanRecord,
} from '../types';
import { lookupProvinceFromCccd } from './cccdParser';

/**
 * Decode and cross-validate the official 12-digit Vietnamese CCCD structure:
 * - Digits 1-3: Province / Country registration code
 * - Digit 4: Century + Gender (0/1: 20th c. M/F, 2/3: 21st c. M/F, 4/5: 22nd c. M/F...)
 * - Digits 5-6: Last 2 digits of birth year
 * - Digits 7-12: Random sequence
 */
export function analyzeCccdStructure(
  cccdNumber: string,
  dateOfBirth?: string,
  gender?: string
): CccdStructureCheck {
  const clean = cccdNumber.replace(/\D/g, '');
  const warnings: string[] = [];

  if (clean.length !== 12) {
    return {
      isValidFormat: false,
      warnings: clean.length > 0 ? [`Số CCCD cần đủ 12 chữ số (hiện có ${clean.length} số).`] : [],
    };
  }

  const provinceCode = clean.slice(0, 3);
  const provinceName = lookupProvinceFromCccd(clean);
  if (!provinceName) {
    warnings.push(`Mã tỉnh/quốc gia "${provinceCode}" không nằm trong danh sách 63 tỉnh thành VN.`);
  }

  const sexCenturyDigit = Number(clean[3]);
  const centuryBase = 1900 + Math.floor(sexCenturyDigit / 2) * 100;
  const expectedGender: 'Nam' | 'Nữ' = sexCenturyDigit % 2 === 0 ? 'Nam' : 'Nữ';
  const yy = Number(clean.slice(4, 6));
  const expectedBirthYear = centuryBase + yy;

  if (gender) {
    const normGender = gender.trim().toLowerCase();
    const isMale = normGender === 'nam' || normGender === 'm' || normGender === 'male';
    const isFemale = normGender === 'nữ' || normGender === 'nu' || normGender === 'f' || normGender === 'female';
    if ((isMale && expectedGender !== 'Nam') || (isFemale && expectedGender !== 'Nữ')) {
      warnings.push(
        `Giới tính "${gender}" không khớp với mã thế kỷ/giới tính trên số CCCD (dự kiến: ${expectedGender}).`
      );
    }
  }

  if (dateOfBirth) {
    const yearMatch = dateOfBirth.match(/(\d{4})/);
    if (yearMatch) {
      const parsedYear = Number(yearMatch[1]);
      if (parsedYear !== expectedBirthYear) {
        warnings.push(
          `Năm sinh ${parsedYear} không khớp với 2 số năm sinh trong CCCD (dự kiến: ${expectedBirthYear}).`
        );
      }
    }
  }

  return {
    isValidFormat: warnings.length === 0,
    provinceName,
    century: Math.floor(centuryBase / 100) + 1,
    expectedGender,
    expectedBirthYear,
    warnings,
  };
}

export function normalizeAddressText(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,+/g, ',')
    .replace(/^,\s*|\s*,$/g, '');
}

export function processCccdWithConfig(
  data: ParsedCccdData,
  config: ProcessingConfig
): ParsedCccdData {
  const fullName = config.uppercaseName
    ? data.fullName.trim().replace(/\s+/g, ' ').toLocaleUpperCase('vi-VN')
    : data.fullName.trim().replace(/\s+/g, ' ');

  const address = config.normalizeAddress
    ? normalizeAddressText(data.address)
    : data.address.trim();

  const structure = config.validateCccdStructure
    ? analyzeCccdStructure(data.cccdNumber, data.dateOfBirth, data.gender)
    : null;

  return {
    ...data,
    cccdNumber: data.cccdNumber.replace(/\s+/g, ''),
    oldIdNumber: data.oldIdNumber.replace(/\s+/g, ''),
    fullName,
    address,
    provinceHint: data.provinceHint || structure?.provinceName,
    structureWarnings: structure?.warnings || [],
  };
}

export function combineFrontAndBackCccd(
  front: ParsedCccdData,
  back: ParsedCccdData,
  config: ProcessingConfig
): { combined: ParsedCccdData; crossWarnings: string[] } {
  const crossWarnings: string[] = [];

  if (front.cccdNumber && back.cccdNumber && front.cccdNumber !== back.cccdNumber) {
    crossWarnings.push(
      `Số CCCD mặt trước (${front.cccdNumber}) khác số trên MRZ mặt sau (${back.cccdNumber}).`
    );
  }
  if (front.dateOfBirth && back.dateOfBirth && front.dateOfBirth !== back.dateOfBirth) {
    crossWarnings.push(
      `Ngày sinh mặt trước (${front.dateOfBirth}) khác ngày sinh trên MRZ (${back.dateOfBirth}).`
    );
  }
  if (front.gender && back.gender && front.gender.toLowerCase() !== back.gender.toLowerCase()) {
    crossWarnings.push(
      `Giới tính mặt trước (${front.gender}) khác MRZ mặt sau (${back.gender}).`
    );
  }

  const merged: ParsedCccdData = {
    sourceType: 'CCCD_COMBINED',
    cccdNumber: front.cccdNumber || back.cccdNumber,
    oldIdNumber: front.oldIdNumber || back.oldIdNumber,
    fullName: front.fullName || back.fullName,
    dateOfBirth: front.dateOfBirth || back.dateOfBirth,
    gender: front.gender || back.gender,
    address: front.address || back.address,
    issueDate: front.issueDate || back.issueDate,
    expiryDate: back.expiryDate || front.expiryDate,
    nationality: back.nationality || front.nationality || 'Việt Nam',
    provinceHint: front.provinceHint || back.provinceHint,
    mrzCheckValid: back.mrzCheckValid,
    rawContent: `[QR]\n${front.rawContent}\n\n[MRZ]\n${back.rawContent}`,
  };

  const processed = processCccdWithConfig(merged, config);
  return {
    combined: {
      ...processed,
      structureWarnings: [...crossWarnings, ...(processed.structureWarnings || [])],
    },
    crossWarnings,
  };
}

export function applyNotePrefix(note: string, config: ProcessingConfig): string {
  const trimmedNote = note.trim();
  const prefix = config.defaultNotePrefix.trim();
  if (!prefix) return trimmedNote;
  if (!trimmedNote) return prefix;
  if (trimmedNote.startsWith(prefix)) return trimmedNote;
  return `${prefix} ${trimmedNote}`.slice(0, 500);
}

export function findDuplicateRecord(
  existing: ScanRecord[],
  candidate: { cccdNumber?: string; nfcUid?: string }
): ScanRecord | undefined {
  const cccd = (candidate.cccdNumber || '').trim();
  const uid = (candidate.nfcUid || '').trim().toLowerCase();
  return existing.find((r) => {
    if (cccd && r.cccdNumber && r.cccdNumber.trim() === cccd) return true;
    if (uid && uid !== 'đã ghi ndef' && r.nfcUid && r.nfcUid.trim().toLowerCase() === uid) {
      return true;
    }
    return false;
  });
}

export function triggerScanFeedback(enabled: boolean): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(60);
    }
  } catch {
    // ignore unsupported vibration
  }
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // ignore autoplay restriction
  }
}

export function formatExportDate(dateStr: string | undefined, format: 'DD/MM/YYYY' | 'YYYY-MM-DD'): string {
  if (!dateStr) return '';
  if (format === 'DD/MM/YYYY') return dateStr;
  const m = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return dateStr;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function maskCccdNumber(cccd: string | undefined, mask: boolean): string {
  if (!cccd) return '';
  if (!mask) return cccd;
  const clean = cccd.trim();
  if (clean.length < 8) return clean;
  return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}
