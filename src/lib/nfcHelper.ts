import type { DecodedNdefRecord, NfcScanResult } from '../types';

interface WebNdefRecord {
  recordType: string;
  mediaType?: string;
  encoding?: string;
  lang?: string;
  data?: DataView;
}

interface WebNdefReadingEvent extends Event {
  serialNumber: string;
  message: {
    records: WebNdefRecord[];
  };
}

interface WebNdefReader {
  onreading: ((event: WebNdefReadingEvent) => void) | null;
  onreadingerror: ((event: Event) => void) | null;
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(
    message:
      | string
      | {
          records: Array<{
            recordType: string;
            mediaType?: string;
            data: string | BufferSource;
          }>;
        },
    options?: { signal?: AbortSignal }
  ): Promise<void>;
}

declare global {
  interface Window {
    NDEFReader?: new () => WebNdefReader;
  }
}

export function isWebNfcSupported(): boolean {
  return typeof window !== 'undefined' && 'NDEFReader' in window;
}

function bytesToHex(bytes: Uint8Array, limit = 64): string {
  const slice = bytes.slice(0, limit);
  const hex = Array.from(slice)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  return bytes.length > limit ? `${hex} ... (+${bytes.length - limit}B)` : hex;
}

function decodeSingleRecord(rec: WebNdefRecord): DecodedNdefRecord {
  const bytes = rec.data
    ? new Uint8Array(rec.data.buffer, rec.data.byteOffset, rec.data.byteLength)
    : new Uint8Array();
  const hexPreview = bytesToHex(bytes);

  let decodedText = '';
  try {
    const decoder = new TextDecoder(rec.encoding || 'utf-8');
    decodedText = decoder.decode(bytes);
  } catch {
    decodedText = hexPreview;
  }

  return {
    recordType: rec.recordType || 'unknown',
    mediaType: rec.mediaType,
    encoding: rec.encoding,
    lang: rec.lang,
    decodedText,
    hexPreview,
  };
}

export async function startWebNfcScan(
  signal: AbortSignal,
  onResult: (result: NfcScanResult) => void,
  onError: (msg: string) => void
): Promise<void> {
  if (!window.NDEFReader) {
    onError('Trình duyệt hiện tại không hỗ trợ Web NFC (chỉ hỗ trợ trên Chrome Android).');
    return;
  }

  const reader = new window.NDEFReader();
  reader.onreading = (event: WebNdefReadingEvent) => {
    const records = (event.message?.records || []).map(decodeSingleRecord);
    const typeSummary =
      records.length > 0
        ? Array.from(new Set(records.map((r) => r.mediaType || r.recordType))).join(', ')
        : 'UID / Trống';
    const payloadSummary =
      records.length > 0
        ? records.map((r) => r.decodedText || r.hexPreview).join('\n---\n')
        : '(Thẻ không chứa bản ghi NDEF)';

    onResult({
      uid: event.serialNumber || 'Không rõ UID',
      recordCount: records.length,
      typeSummary,
      payloadSummary,
      records,
      rawContent: JSON.stringify(
        {
          uid: event.serialNumber,
          records: records.map((r) => ({
            type: r.recordType,
            mediaType: r.mediaType,
            text: r.decodedText,
            hex: r.hexPreview,
          })),
        },
        null,
        2
      ),
    });
  };

  reader.onreadingerror = () => {
    onError('Không đọc được dữ liệu từ thẻ NFC. Giữ thẻ áp sát mặt lưng máy thêm 1–2 giây rồi thử lại.');
  };

  await reader.scan({ signal });
}

export type NfcWriteFormat = 'text' | 'url' | 'json' | 'wifi' | 'vcard';

export async function writeWebNfcTag(
  format: NfcWriteFormat,
  content: string
): Promise<void> {
  if (!window.NDEFReader) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ ghi thẻ Web NFC (cần Chrome trên Android).');
  }
  const reader = new window.NDEFReader();
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập nội dung cần ghi lên thẻ NFC.');
  }

  if (format === 'text' || format === 'wifi') {
    await reader.write({
      records: [{ recordType: 'text', data: trimmed }],
    });
    return;
  }

  if (format === 'url') {
    if (!/^https?:\/\//i.test(trimmed)) {
      throw new Error('Đường dẫn URL cần bắt đầu bằng http:// hoặc https://');
    }
    await reader.write({
      records: [{ recordType: 'url', data: trimmed }],
    });
    return;
  }

  if (format === 'json') {
    JSON.parse(trimmed);
    const encoder = new TextEncoder();
    await reader.write({
      records: [
        {
          recordType: 'mime',
          mediaType: 'application/json',
          data: encoder.encode(trimmed),
        },
      ],
    });
    return;
  }

  const encoder = new TextEncoder();
  await reader.write({
    records: [
      {
        recordType: 'mime',
        mediaType: 'text/vcard',
        data: encoder.encode(trimmed),
      },
    ],
  });
}

export function createSimulatedNfcReading(index = 1): NfcScanResult {
  const samplePayload = JSON.stringify(
    {
      maThe: `NV-2026-0${80 + index}`,
      hoTen: index % 2 === 1 ? 'TRẦN MINH KHÔI' : 'LÊ THỊ MAI ANH',
      phongBan: index % 2 === 1 ? 'Kỹ thuật & Vận hành' : 'Chăm sóc khách hàng',
      trangThai: 'Hoạt động',
    },
    null,
    2
  );
  const hexSample = Array.from(new TextEncoder().encode(samplePayload).slice(0, 48))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  const record: DecodedNdefRecord = {
    recordType: 'mime',
    mediaType: 'application/json',
    decodedText: samplePayload,
    hexPreview: `${hexSample} ...`,
  };
  const suffix = (0x80 + index).toString(16).toUpperCase().padStart(2, '0');

  return {
    uid: `04:A2:7F:9C:12:4E:${suffix}`,
    recordCount: 1,
    typeSummary: 'application/json',
    payloadSummary: samplePayload,
    records: [record],
    rawContent: samplePayload,
    simulated: true,
  };
}
