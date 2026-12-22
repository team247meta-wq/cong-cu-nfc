import type { Timestamp } from 'firebase/firestore';

export type ScanSourceType =
  | 'CCCD_QR'
  | 'CCCD_MRZ'
  | 'CCCD_COMBINED'
  | 'CCCD_MANUAL'
  | 'NFC_READ'
  | 'NFC_WRITE'
  | 'REMOTE_SESSION';

export type QrDecodeProfile = 'fast' | 'balanced' | 'deep';
export type DeduplicateMode = 'allow' | 'warn' | 'skip';
export type ExportDateFormat = 'DD/MM/YYYY' | 'YYYY-MM-DD';
export type CsvDelimiter = ',' | ';';

export interface ProcessingConfig {
  qrDecodeProfile: QrDecodeProfile;
  autoSaveOnScan: boolean;
  beepOnScan: boolean;
  uppercaseName: boolean;
  normalizeAddress: boolean;
  validateCccdStructure: boolean;
  deduplicateMode: DeduplicateMode;
  nfcContinuousMode: boolean;
  defaultSessionMaxSub: number;
  defaultSessionHours: number;
  defaultNotePrefix: string;
  exportDateFormat: ExportDateFormat;
  maskSensitiveOnExport: boolean;
  csvDelimiter: CsvDelimiter;
}

export const DEFAULT_PROCESSING_CONFIG: ProcessingConfig = {
  qrDecodeProfile: 'balanced',
  autoSaveOnScan: false,
  beepOnScan: true,
  uppercaseName: true,
  normalizeAddress: true,
  validateCccdStructure: true,
  deduplicateMode: 'warn',
  nfcContinuousMode: false,
  defaultSessionMaxSub: 1,
  defaultSessionHours: 24,
  defaultNotePrefix: '',
  exportDateFormat: 'DD/MM/YYYY',
  maskSensitiveOnExport: false,
  csvDelimiter: ',',
};

export interface CccdStructureCheck {
  isValidFormat: boolean;
  provinceName?: string;
  century?: number;
  expectedGender?: 'Nam' | 'Nữ';
  expectedBirthYear?: number;
  warnings: string[];
}

export interface ParsedCccdData {
  sourceType: 'CCCD_QR' | 'CCCD_MRZ' | 'CCCD_COMBINED' | 'CCCD_MANUAL';
  cccdNumber: string;
  oldIdNumber: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  issueDate: string;
  expiryDate: string;
  nationality: string;
  provinceHint?: string;
  mrzCheckValid?: boolean;
  structureWarnings?: string[];
  rawContent: string;
}

export interface DecodedNdefRecord {
  recordType: string;
  mediaType?: string;
  encoding?: string;
  lang?: string;
  decodedText: string;
  hexPreview: string;
}

export interface NfcScanResult {
  uid: string;
  recordCount: number;
  typeSummary: string;
  payloadSummary: string;
  records: DecodedNdefRecord[];
  rawContent: string;
  simulated?: boolean;
}

export interface ScanRecord {
  id: string;
  ownerId: string;
  sourceType: ScanSourceType;
  cccdNumber?: string;
  oldIdNumber?: string;
  fullName?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  issueDate?: string;
  expiryDate?: string;
  nationality?: string;
  nfcUid?: string;
  nfcType?: string;
  nfcPayload?: string;
  rawContent?: string;
  note?: string;
  sessionLabel?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RemoteCaptureMode = 'all' | 'cccd_qr' | 'cccd_full' | 'nfc_remote';

export interface RemoteSession {
  id: string;
  ownerId: string;
  title: string;
  status: 'open' | 'completed' | 'closed';
  allowedMode?: RemoteCaptureMode;
  requireNote?: boolean;
  submissionCount: number;
  maxSubmissions: number;
  createdAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}
