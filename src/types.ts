import type { Timestamp } from 'firebase/firestore';

export type ScanSourceType =
  | 'CCCD_QR'
  | 'CCCD_MRZ'
  | 'NFC_READ'
  | 'NFC_WRITE'
  | 'REMOTE_SESSION';

export interface ParsedCccdData {
  sourceType: 'CCCD_QR' | 'CCCD_MRZ';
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

export interface RemoteSession {
  id: string;
  ownerId: string;
  title: string;
  status: 'open' | 'completed' | 'closed';
  submissionCount: number;
  maxSubmissions: number;
  createdAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}
