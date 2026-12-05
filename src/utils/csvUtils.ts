import type { ClientRecord, MeasurementType, WorkRecord } from '../types';
import {
  calcNextDate,
  formatDateForDisplay,
  normalizeDateStr,
  resolveIntervalMonths,
  sanitizeIntervalMonths,
} from './dateUtils';
import { sanitizeAmount } from './storage';

export const CLIENT_CSV_HEADERS = [
  '種別',
  '依頼者NO.',
  '顧客名',
  '測定場所',
  '測定周期(ヶ月)',
  '前回測定日',
  '開始時間',
  '次回測定日',
  '予定時間',
  '担当者名',
  '電話番号',
  '測定項目',
  '基本金額',
  'メモ',
] as const;

export interface ParsedCsvClientRow {
  rowNumber: number;
  type: MeasurementType;
  clientId: string;
  clientName: string;
  location: string;
  intervalMonths?: number;
  lastDate: string;
  lastTime: string;
  nextDate: string;
  nextTime: string;
  contact: string;
  phone: string;
  item: string;
  amount: string;
  memo: string;
}

export interface CsvParseResult {
  rows: ParsedCsvClientRow[];
  skippedRows: Array<{ rowNumber: number; reason: string }>;
  detectedEncoding: 'UTF-8' | 'Shift_JIS';
  error?: string;
}

/** Escapes a cell for RFC 4180 CSV export. */
function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Triggers a UTF-8 BOM CSV file download (opens cleanly in Japanese Excel). */
export function downloadCsvFile(
  filename: string,
  headers: readonly string[],
  rows: Array<Array<string | number | undefined | null>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Decodes an ArrayBuffer as UTF-8, falling back to Shift_JIS (Excel Windows CSV). */
export function decodeCsvBuffer(buffer: ArrayBuffer): {
  text: string;
  encoding: 'UTF-8' | 'Shift_JIS';
} {
  const bytes = new Uint8Array(buffer);
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

  if (hasUtf8Bom) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'UTF-8',
    };
  }

  try {
    const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: utf8Text, encoding: 'UTF-8' };
  } catch {
    const sjisText = new TextDecoder('shift-jis').decode(bytes);
    return { text: sjisText, encoding: 'Shift_JIS' };
  }
}

/** RFC 4180 compliant CSV parser supporting quoted fields and embedded newlines. */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];

    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
      if (clean[i + 1] === '\n') {
        i += 1;
      }
    } else if (ch === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  return matrix.filter((r) => r.some((v) => v.trim() !== ''));
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\s　]/g, '')
    .replace(/[()（）]/g, '')
    .toLowerCase();
}

type FieldKey = keyof Omit<ParsedCsvClientRow, 'rowNumber'>;

const HEADER_ALIASES: Record<FieldKey, string[]> = {
  type: ['種別', '測定種別', '区分', 'type'],
  clientId: ['依頼者no.', '依頼者no', '依頼者番号', 'no.', 'no', '顧客番号', 'id', 'clientid'],
  clientName: ['顧客名', '依頼者名', '施設名', '会社名', '名称', 'clientname'],
  location: ['測定場所', '場所', '実施場所', '室名', 'location'],
  intervalMonths: ['測定周期ヶ月', '測定周期', '周期ヶ月', '周期', '期間ヶ月', '期間', 'intervalmonths'],
  lastDate: ['前回測定日', '前回測定', '前回実施日', '前回日', 'lastdate'],
  lastTime: ['開始時間', '前回時間', '前回開始時間', 'lasttime'],
  nextDate: ['次回測定日', '次回予定日', '次回測定', '次回予定', 'nextdate'],
  nextTime: ['予定時間', '次回時間', '次回予定時間', 'nexttime'],
  contact: ['担当者名', '担当者', '連絡先担当者', 'contact'],
  phone: ['電話番号', '電話', 'tel', '連絡先', 'phone'],
  item: ['測定項目', '項目', '対象物質', 'item'],
  amount: ['基本金額', '基本金額円', '金額', '金額円', '単価', 'amount'],
  memo: ['メモ', '交渉履歴/メモ', '交渉履歴', '備考', '特記事項', 'memo'],
};

function normalizeTimeStr(raw: string | undefined): string {
  if (!raw) return '';
  const cleaned = raw.normalize('NFKC').trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeCsvType(raw: string | undefined): MeasurementType {
  const val = (raw ?? '').normalize('NFKC').trim();
  if (val.includes('マスク') || val.toLowerCase().includes('mask')) {
    return 'マスク';
  }
  return '環境測定';
}

function cleanAmountString(raw: string | undefined): string {
  if (!raw) return '';
  const stripped = raw.normalize('NFKC').replace(/[¥￥,円\s]/g, '');
  return sanitizeAmount(stripped);
}

/** Parses a CSV string directly into validated client/schedule import rows. */
export function parseClientsCsvText(
  text: string,
  encoding: 'UTF-8' | 'Shift_JIS' = 'UTF-8'
): CsvParseResult {
  const matrix = parseCsvMatrix(text);

  if (matrix.length < 2) {
    return {
      rows: [],
      skippedRows: [],
      detectedEncoding: encoding,
      error: 'CSVファイルにデータ行が見つかりませんでした（1行目にヘッダー、2行目以降にデータが必要です）。',
    };
  }

  const headerRow = matrix[0];
  const colIndex: Partial<Record<FieldKey, number>> = {};

  headerRow.forEach((rawHeader, idx) => {
    const key = normalizeHeaderKey(rawHeader);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<[FieldKey, string[]]>) {
      if (colIndex[field] === undefined && aliases.includes(key)) {
        colIndex[field] = idx;
      }
    }
  });

  if (colIndex.clientName === undefined) {
    return {
      rows: [],
      skippedRows: [],
      detectedEncoding: encoding,
      error: '「顧客名」列が見つかりませんでした。ヘッダー行に「顧客名」が含まれているか確認してください。',
    };
  }

  const rows: ParsedCsvClientRow[] = [];
  const skippedRows: Array<{ rowNumber: number; reason: string }> = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    const rowNumber = i + 1;
    const getCell = (field: FieldKey): string => {
      const idx = colIndex[field];
      return idx !== undefined ? (cells[idx] ?? '').trim() : '';
    };

    const clientName = getCell('clientName');
    if (!clientName) {
      skippedRows.push({ rowNumber, reason: '顧客名が空欄のためスキップ' });
      continue;
    }

    const type = normalizeCsvType(getCell('type'));
    const rawInterval = getCell('intervalMonths').normalize('NFKC');
    let intervalMonths: number | undefined;
    if (rawInterval.includes('年') && !rawInterval.includes('ヶ月') && !rawInterval.includes('か月')) {
      const years = sanitizeIntervalMonths(rawInterval);
      if (years !== undefined && years <= 10) {
        intervalMonths = years * 12;
      }
    } else {
      intervalMonths = sanitizeIntervalMonths(rawInterval);
    }
    const lastDate = normalizeDateStr(getCell('lastDate'));
    const explicitNextDate = normalizeDateStr(getCell('nextDate'));
    const nextDate =
      explicitNextDate || (lastDate ? calcNextDate(lastDate, type, intervalMonths) : '');
    const lastTime = normalizeTimeStr(getCell('lastTime'));
    const nextTime = normalizeTimeStr(getCell('nextTime')) || lastTime;
    const rawItem = getCell('item');
    const item = rawItem || (type === 'マスク' ? 'マスクフィットテスト' : '');

    rows.push({
      rowNumber,
      type,
      clientId: getCell('clientId').replace(/^-$/, ''),
      clientName,
      location: getCell('location').replace(/^-$/, ''),
      intervalMonths,
      lastDate,
      lastTime,
      nextDate,
      nextTime,
      contact: getCell('contact').replace(/^-$/, ''),
      phone: getCell('phone').replace(/^-$/, ''),
      item,
      amount: cleanAmountString(getCell('amount')),
      memo: getCell('memo'),
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      skippedRows,
      detectedEncoding: encoding,
      error: '取り込み可能な顧客データ行がありませんでした。',
    };
  }

  return { rows, skippedRows, detectedEncoding: encoding };
}

/** Parses an uploaded CSV ArrayBuffer into validated client/schedule import rows. */
export function parseClientsCsvBuffer(buffer: ArrayBuffer): CsvParseResult {
  const { text, encoding } = decodeCsvBuffer(buffer);
  return parseClientsCsvText(text, encoding);
}

/** Downloads an empty template CSV with sample row so users can prepare data in Excel. */
export function downloadClientCsvTemplate(): void {
  downloadCsvFile('顧客データ_テンプレート.csv', CLIENT_CSV_HEADERS, [
    [
      '環境測定',
      '12345',
      'サンプル病院',
      '中央材料室',
      '6',
      '2026/05/12',
      '09:00',
      '2026/11/12',
      '09:00',
      '山田 様',
      '096-000-0000',
      'エチレンオキシド',
      '35000',
      '次回は1ヶ月前に連絡',
    ],
  ]);
}

/** Builds full lossless CSV rows for ClientRecord + latest schedule info. */
export function buildClientExportRows(
  clients: Array<
    ClientRecord & {
      latestLastDate?: string;
      latestLastTime?: string;
      latestNextDate?: string;
      latestNextTime?: string;
      latestMemo?: string;
    }
  >
): Array<Array<string>> {
  return clients.map((c) => [
    c.type,
    c.clientId,
    c.clientName,
    c.location,
    String(resolveIntervalMonths(c.intervalMonths, c.type)),
    formatDateForDisplay(c.latestLastDate ?? c.lastDate ?? ''),
    c.latestLastTime ?? c.lastTime ?? '',
    formatDateForDisplay(c.latestNextDate ?? c.nextDate ?? ''),
    c.latestNextTime ?? c.nextTime ?? '',
    c.contact,
    c.phone,
    c.item,
    c.amount,
    c.latestMemo ?? c.memo ?? '',
  ]);
}

/**
 * Self-contained browser console snippet that users run while viewing their
 * original Ver.4 HTML file. It reads kankyo_clients & kankyo_records from
 * that page's localStorage and downloads a UTF-8 BOM CSV ready to import here.
 */
export const LEGACY_HTML_EXPORT_SNIPPET = `(() => {
  const clients = JSON.parse(localStorage.getItem('kankyo_clients') || '[]');
  const records = JSON.parse(localStorage.getItem('kankyo_records') || '[]');
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const headers = ['種別','依頼者NO.','顧客名','測定場所','前回測定日','開始時間','次回測定日','予定時間','担当者名','電話番号','測定項目','基本金額','メモ'];
  const map = new Map();
  clients.forEach((c) => {
    const key = (c.clientName || '') + '__' + (c.type || '環境測定') + '__' + (c.location || '');
    map.set(key, {
      type: c.type || '環境測定', clientId: c.clientId || '', clientName: c.clientName || '',
      location: c.location || '', lastDate: c.lastDate || '', lastTime: c.lastTime || '',
      nextDate: c.nextDate || '', nextTime: c.nextTime || '', contact: c.contact || '',
      phone: c.phone || '', item: c.item || '', amount: c.amount || '', memo: c.memo || ''
    });
  });
  records.forEach((r) => {
    const key = (r.clientName || '') + '__' + (r.type || '環境測定') + '__' + (r.location || '');
    const cur = map.get(key) || {
      type: r.type || '環境測定', clientId: r.clientId || '', clientName: r.clientName || '',
      location: r.location || '', lastDate: '', lastTime: '', nextDate: '', nextTime: '',
      contact: r.contact || '', phone: r.phone || '', item: r.item || '', amount: r.amount || '', memo: ''
    };
    if (!cur.lastDate || (r.lastDate && r.lastDate >= cur.lastDate)) {
      map.set(key, {
        ...cur,
        clientId: r.clientId || cur.clientId,
        contact: r.contact || cur.contact,
        phone: r.phone || cur.phone,
        item: r.item || cur.item,
        amount: r.amount !== '' && r.amount !== undefined ? r.amount : cur.amount,
        lastDate: r.lastDate || cur.lastDate,
        lastTime: r.lastTime || cur.lastTime,
        nextDate: r.nextDate || cur.nextDate,
        nextTime: r.nextTime || cur.nextTime,
        memo: r.memo !== undefined && r.memo !== '' ? r.memo : cur.memo
      });
    }
  });
  const rows = Array.from(map.values()).map((x) => [
    x.type, x.clientId, x.clientName, x.location, x.lastDate, x.lastTime,
    x.nextDate, x.nextTime, x.contact, x.phone, x.item, x.amount, x.memo
  ]);
  const csv = '\\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\\r\\n');
  const dl = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = '旧システム顧客データ.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };
  const oldBar = document.getElementById('csv-migrate-bar');
  if (oldBar) oldBar.remove();
  const bar = document.createElement('div');
  bar.id = 'csv-migrate-bar';
  bar.style.cssText = 'position:fixed;top:16px;right:16px;z-index:99999;background:#0f172a;color:#fff;padding:14px 18px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.3);display:flex;align-items:center;gap:10px;font-family:sans-serif;font-size:14px;';
  bar.innerHTML = '<span>データ抽出完了 (' + rows.length + '件)</span>';
  const btnDl = document.createElement('button');
  btnDl.textContent = 'CSVをダウンロード';
  btnDl.style.cssText = 'background:#16a34a;color:#fff;border:none;padding:8px 14px;border-radius:6px;cursor:pointer;font-weight:bold;';
  btnDl.onclick = dl;
  const btnCp = document.createElement('button');
  btnCp.textContent = 'CSVをコピー';
  btnCp.style.cssText = 'background:#2563eb;color:#fff;border:none;padding:8px 14px;border-radius:6px;cursor:pointer;font-weight:bold;';
  btnCp.onclick = () => { navigator.clipboard.writeText(csv).then(() => { btnCp.textContent = 'コピー済'; }); };
  const btnClose = document.createElement('button');
  btnClose.textContent = '×';
  btnClose.style.cssText = 'background:transparent;color:#94a3b8;border:none;font-size:18px;cursor:pointer;margin-left:4px;';
  btnClose.onclick = () => bar.remove();
  bar.append(btnDl, btnCp, btnClose);
  document.body.appendChild(bar);
  dl();
  console.log('抽出完了: ' + rows.length + '件（画面右上のボタンからも保存・コピーできます）');
})();`;

/** Helper to check if a record belongs to a specific client master. */
export function isRecordLinkedToClient(r: WorkRecord, c: ClientRecord): boolean {
  if (r.clientMasterId) return r.clientMasterId === c.id;
  return (
    r.clientName.trim() === c.clientName.trim() &&
    r.type === c.type &&
    r.location.trim() === c.location.trim()
  );
}
